-- Three fixes from the security check of 10 Dec 2026.

-- ---------------------------------------------------------------------------
-- 1. The email on a profile is a copy of the sign-in email, nothing else.
--
-- People may update their own profile row, and that included the email column.
-- Alert emails (new inquiries, plan notices) are addressed from this copy, so a
-- person could point the app's emails at a stranger, and show a false email on
-- the Team page and to the app admin. Now the copy always follows auth.users.
-- ---------------------------------------------------------------------------
create or replace function public.profiles_keep_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is distinct from old.email then
    select u.email into new.email from auth.users u where u.id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_keep_email on public.profiles;
create trigger profiles_keep_email
  before update on public.profiles
  for each row execute function public.profiles_keep_email();

-- When someone really changes their sign-in email, the copy follows.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set email = new.email where id = new.id and email is distinct from new.email;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row execute function public.handle_user_email_change();

-- Put right any copy that already differs (none did on 10 Dec 2026).
update public.profiles p set email = u.email
from auth.users u
where u.id = p.id and p.email is distinct from u.email;

-- ---------------------------------------------------------------------------
-- 2. The plan's team size is enforced here, not only in the app.
--
-- The app checked the limit before sending an invitation, but an owner could
-- write invitations straight through the API and grow the team past the plan.
-- Counted the way the app counts: a restricted business or one with no current
-- paid period is on Free (1 person); otherwise the plan's team_members limit,
-- and no limit when the plan has none.
-- ---------------------------------------------------------------------------
create or replace function public.team_seat_limit(b uuid)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select case
    when (select restricted_at from public.businesses where id = b) is not null then 1
    when s.business_id is null then 1
    else (select e."limit" from public.plan_entitlements e where e.plan_id = s.plan_id and e.feature_key = 'team_members')
  end
  from (select 1) one
  left join public.subscriptions s on s.business_id = b and s.current_period_end > now()
$$;

-- A new member, or a deactivated one switched back on, needs a free place.
create or replace function public.business_members_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lim integer;
begin
  -- The server's own work (the app admin's tools, account clean-up) is checked in the app.
  if auth.uid() is null or new.status <> 'active' then
    return new;
  end if;
  -- Someone already active in this same business keeps their place (a change of role, say).
  if tg_op = 'UPDATE' and old.status = 'active' and old.business_id = new.business_id and old.user_id = new.user_id then
    return new;
  end if;
  -- An invitation accepted by someone already on the team goes on to the update above.
  if tg_op = 'INSERT' and exists (select 1 from public.business_members where business_id = new.business_id and user_id = new.user_id) then
    return new;
  end if;
  -- One at a time for a business, so two people joining at the same moment can't both take the last place.
  perform 1 from public.businesses where id = new.business_id for update;
  lim := public.team_seat_limit(new.business_id);
  if lim is not null and (select count(*) from public.business_members where business_id = new.business_id and status = 'active') >= lim then
    raise exception 'this team is full for its plan';
  end if;
  return new;
end;
$$;

drop trigger if exists business_members_seat_limit on public.business_members;
create trigger business_members_seat_limit
  before insert or update on public.business_members
  for each row execute function public.business_members_seat_limit();

-- An invitation needs a free place too, counting people and open invitations.
create or replace function public.invitations_seat_limit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  lim integer;
begin
  if auth.uid() is null then
    return new;
  end if;
  perform 1 from public.businesses where id = new.business_id for update;
  lim := public.team_seat_limit(new.business_id);
  if lim is not null and
     (select count(*) from public.business_members where business_id = new.business_id and status = 'active')
     + (select count(*) from public.invitations where business_id = new.business_id and accepted_at is null and expires_at > now())
     >= lim then
    raise exception 'this team is full for its plan';
  end if;
  return new;
end;
$$;

drop trigger if exists invitations_seat_limit on public.invitations;
create trigger invitations_seat_limit
  before insert on public.invitations
  for each row execute function public.invitations_seat_limit();

-- ---------------------------------------------------------------------------
-- 3. Match-email sign-ups made in a chat remember which chat, so one chat
--    can't be used to send confirmation emails to address after address.
-- ---------------------------------------------------------------------------
alter table public.match_alerts
  add column if not exists source_conversation_id uuid references public.messenger_conversations (id) on delete set null;
create index if not exists match_alerts_conversation on public.match_alerts (source_conversation_id) where source_conversation_id is not null;

-- None of these is for people to call.
revoke execute on function public.profiles_keep_email() from public, authenticated;
revoke execute on function public.handle_user_email_change() from public, authenticated;
revoke execute on function public.team_seat_limit(uuid) from public, authenticated;
revoke execute on function public.business_members_seat_limit() from public, authenticated;
revoke execute on function public.invitations_seat_limit() from public, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.profiles_keep_email() from anon;
    revoke execute on function public.handle_user_email_change() from anon;
    revoke execute on function public.team_seat_limit(uuid) from anon;
    revoke execute on function public.business_members_seat_limit() from anon;
    revoke execute on function public.invitations_seat_limit() from anon;
  end if;
end $$;
