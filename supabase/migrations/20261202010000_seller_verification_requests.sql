-- Sellers ask to be verified by uploading their requirements; the app admin
-- reviews them and marks the seller verified, or says why not.
--
-- This changes the rule of 20261127000000 that proof never comes into the app.
-- The owner chose (2 Dec 2026): documents may come in for review only. They
-- sit in a private bucket that nobody reads with their own session, the admin
-- opens them through one-minute links, and the server deletes them as soon as
-- the admin decides, or after 30 days if nobody has. Only the decision, the
-- admin's note and the reason for a "no" are kept.
--
-- What each kind of seller uploads:
--   owner      gov_id (a government ID) and ownership (TCT, CCT or tax declaration)
--   broker     prc_id
--   agent      prc_id, and their broker's name
--   developer  license_to_sell (DHSUD) and registration (SEC or DTI)

-- ---------------------------------------------------------------------------
-- The bucket. No storage policies on purpose: only the server hands out links.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-docs', 'verification-docs', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- ---------------------------------------------------------------------------
-- The requests
-- ---------------------------------------------------------------------------
-- uploading: the files are on their way; the daily job clears one left a day.
-- pending:   sent, waiting for the admin.
-- approved / rejected: decided; the files are gone.
-- expired:   nobody decided in 30 days; the files are gone and the seller can send again.
-- withdrawn: the seller took it back; the files are gone.
create table if not exists public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  capacity text not null check (capacity in ('owner', 'broker', 'agent', 'developer')),
  broker_name text check (char_length(broker_name) between 2 and 120),
  -- [{kind, path, mime, size}], emptied once the files are deleted.
  files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array' and pg_column_size(files) <= 4000),
  status text not null default 'uploading' check (status in ('uploading', 'pending', 'approved', 'rejected', 'expired', 'withdrawn')),
  consent_at timestamptz,
  submitted_by uuid references auth.users (id) on delete set null,
  submitted_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  -- Shown to the seller.
  reject_reason text check (char_length(reject_reason) between 1 and 300),
  files_deleted_at timestamptz,
  created_at timestamptz not null default now(),
  check (capacity <> 'agent' or broker_name is not null),
  check (status = 'uploading' or consent_at is not null),
  check (status <> 'rejected' or reject_reason is not null),
  check (files_deleted_at is null or files = '[]'::jsonb)
);
create unique index if not exists verification_requests_one_open
  on public.verification_requests (business_id) where status in ('uploading', 'pending');
create index if not exists verification_requests_pending
  on public.verification_requests (submitted_at) where status = 'pending';
create index if not exists verification_requests_business
  on public.verification_requests (business_id, created_at desc);
alter table public.verification_requests enable row level security;

-- The business's owner and admins see their own requests (status and reason);
-- super admins see all. Nobody writes with their own session: the server does,
-- after checking who is asking.
drop policy if exists verification_requests_select on public.verification_requests;
create policy verification_requests_select on public.verification_requests for select to authenticated
  using (public.has_role(business_id, array['owner', 'admin']::public.business_role[]) or public.my_is_superadmin());

-- ---------------------------------------------------------------------------
-- The admin's decision (server only, super admin, audit logged)
-- ---------------------------------------------------------------------------
-- Approve: the business becomes a verified seller, with the admin's note of
-- what they checked. Reject: the reason is shown to the seller. Either way the
-- request is closed; the server deletes its files right after.
create or replace function public.admin_review_verification(p_request uuid, p_approve boolean, p_text text, p_by uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  req public.verification_requests;
  what text := nullif(btrim(coalesce(p_text, '')), '');
begin
  perform public.admin_check(p_by, 'admin_review_verification');
  select * into req from public.verification_requests where id = p_request for update;
  if not found or req.status <> 'pending' then
    raise exception 'this request is no longer waiting for a review';
  end if;
  if what is null and p_approve then
    raise exception 'note what you checked';
  elsif what is null then
    raise exception 'say why, for the seller';
  end if;

  if p_approve then
    insert into public.seller_verifications (business_id, verified_by, note)
    values (req.business_id, p_by, left(what, 500))
    on conflict (business_id) do update set verified_at = now(), verified_by = excluded.verified_by, note = excluded.note;
    update public.verification_requests
      set status = 'approved', reviewed_by = p_by, reviewed_at = now()
      where id = p_request;
  else
    update public.verification_requests
      set status = 'rejected', reviewed_by = p_by, reviewed_at = now(), reject_reason = left(what, 300)
      where id = p_request;
  end if;

  insert into public.audit_logs (actor_id, action, target_type, target_id, metadata)
  values (p_by, case when p_approve then 'admin.seller.verify' else 'admin.seller.reject' end, 'business', req.business_id::text,
          jsonb_build_object('request', p_request, 'capacity', req.capacity, 'note', left(what, 500)));
  return req.business_id;
end;
$$;

revoke execute on function public.admin_review_verification(uuid, boolean, text, uuid) from public, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.admin_review_verification(uuid, boolean, text, uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.admin_review_verification(uuid, boolean, text, uuid) to service_role;
  end if;
end;
$$;
