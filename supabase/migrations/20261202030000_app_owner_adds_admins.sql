-- The app owner can make another account an app admin, or take that back.
--
-- Until now there was one way to become a super admin: someone set
-- profiles.is_superadmin by hand in the database. Now the owner of the app
-- (profiles.is_app_owner, at most one person) does it from the Accounts
-- screen. The admins they add can do all the admin work, but can't add or
-- remove admins, and can't touch the owner.
--
-- Like the other admin functions, admin_set_admin runs only on the server and
-- writes an audit log line.

alter table public.profiles add column if not exists is_app_owner boolean not null default false;

-- The owner is always an admin, and there is at most one.
alter table public.profiles drop constraint if exists profiles_owner_is_admin;
alter table public.profiles add constraint profiles_owner_is_admin check (not is_app_owner or is_superadmin);
create unique index if not exists profiles_one_app_owner on public.profiles ((true)) where is_app_owner;

-- The one super admin there is today becomes the owner. With none, or with
-- more than one, nobody does: set it by hand in the database.
update public.profiles
set is_app_owner = true
where is_superadmin
  and (select count(*) from public.profiles where is_superadmin) = 1
  and not exists (select 1 from public.profiles where is_app_owner);

-- ---------------------------------------------------------------------------
-- Nobody can make themselves the owner
-- ---------------------------------------------------------------------------
create or replace function public.my_is_app_owner()
returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_app_owner from public.profiles where id = auth.uid()), false)
$$;
revoke all on function public.my_is_app_owner() from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.my_is_app_owner() from anon';
  end if;
end $$;
grant execute on function public.my_is_app_owner() to authenticated;

drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and is_superadmin = public.my_is_superadmin()
    and is_app_owner = public.my_is_app_owner()
    and account_type = public.my_account_type()
    and account_type_chosen = public.my_account_type_chosen()
    and status = public.my_account_status()
  );

-- ---------------------------------------------------------------------------
-- Add or remove an app admin (server only, the owner only, audit logged)
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_admin(p_user uuid, p_admin boolean, p_by uuid)
returns void
language plpgsql security definer set search_path = public as $$
declare
  target public.profiles;
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function admin_set_admin';
  end if;
  if not coalesce((select is_app_owner and is_superadmin and status = 'active' from public.profiles where id = p_by), false) then
    raise exception 'only the app owner can add or remove admins';
  end if;
  if p_user = p_by then
    raise exception 'you cannot change your own admin access';
  end if;
  select * into target from public.profiles where id = p_user for update;
  if not found then
    raise exception 'account not found';
  end if;
  if target.is_app_owner then
    raise exception 'the app owner stays an admin';
  end if;
  if p_admin and target.status <> 'active' then
    raise exception 'lift the restriction on this account first';
  end if;
  if target.is_superadmin = p_admin then
    return;
  end if;

  update public.profiles set is_superadmin = p_admin, updated_at = now() where id = p_user;
  insert into public.audit_logs (actor_id, action, target_type, target_id)
  values (p_by, case when p_admin then 'admin.admin.add' else 'admin.admin.remove' end, 'user', p_user::text);
end;
$$;

revoke execute on function public.admin_set_admin(uuid, boolean, uuid) from public, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.admin_set_admin(uuid, boolean, uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.admin_set_admin(uuid, boolean, uuid) to service_role;
  end if;
end;
$$;
