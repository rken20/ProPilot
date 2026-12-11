-- Terms of use, support and error tracking, and the API usage counter
-- (owner's decisions, 11 Dec 2026).

-- ---------------------------------------------------------------------------
-- 1. Agreeing to the Terms of Use and Privacy Policy
-- ---------------------------------------------------------------------------
-- Which version of the terms the person agreed to (its date), and when.
alter table public.profiles
  add column if not exists terms_version text check (terms_version ~ '^\d{4}-\d{2}-\d{2}$'),
  add column if not exists terms_accepted_at timestamptz;

-- The signed-in person agrees to a version. The time is the database's, not the browser's.
create or replace function public.accept_terms(p_version text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if p_version is null or p_version !~ '^\d{4}-\d{2}-\d{2}$' then
    raise exception 'not a version of the terms';
  end if;
  update public.profiles set terms_version = p_version, terms_accepted_at = now()
  where id = auth.uid() and terms_version is distinct from p_version;
end;
$$;
revoke all on function public.accept_terms(text) from public;
grant execute on function public.accept_terms(text) to authenticated;

-- Signing up with the "I agree" box ticked records it with the new account.
-- The same function as before (20261110040000), with the two terms columns.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public as $$
declare
  chosen text := new.raw_user_meta_data ->> 'account_type';
  terms text := new.raw_user_meta_data ->> 'terms_version';
begin
  if terms is null or terms !~ '^\d{4}-\d{2}-\d{2}$' then
    terms := null;
  end if;
  insert into public.profiles (id, full_name, email, account_type, account_type_chosen, terms_version, terms_accepted_at)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    new.email,
    case when chosen = 'buyer' then 'buyer'::public.account_type else 'agent'::public.account_type end,
    coalesce(chosen in ('buyer', 'agent'), false),
    terms,
    case when terms is null then null else now() end
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. The error log: what broke, for whom, where and when
-- ---------------------------------------------------------------------------
-- Written by the server only and read in Admin. No passwords, message contents
-- or form values: the error's own text, the page and the account. Kept 90 days.
create table if not exists public.app_errors (
  id uuid primary key default gen_random_uuid(),
  -- What the person is shown and can quote to support, e.g. MH-7A2F9C.
  ref text not null unique,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  -- How many times the same error came up within the hour.
  times int not null default 1,
  source text not null check (source in ('server', 'client', 'ai', 'email')),
  -- Next.js's id for a server error: joins the server's record to the screen the person saw.
  digest text check (char_length(digest) <= 80),
  message text not null check (char_length(message) <= 1000),
  path text check (char_length(path) <= 300),
  route text check (char_length(route) <= 200),
  user_id uuid references auth.users (id) on delete set null,
  business_id uuid references public.businesses (id) on delete set null,
  resolved_at timestamptz
);
create index if not exists app_errors_recent on public.app_errors (created_at desc);
create index if not exists app_errors_digest on public.app_errors (digest, created_at desc) where digest is not null;
create index if not exists app_errors_business on public.app_errors (business_id, created_at desc) where business_id is not null;
alter table public.app_errors enable row level security;
-- No policies: nobody reads or writes this through the API. Admin reads it on the server.
revoke all on public.app_errors from authenticated;

-- Server only. Records an error and returns its reference. The same error (same
-- digest, or the same text on the same page) within the hour is counted on the
-- first record, so one broken page can't fill the log.
create or replace function public.log_app_error(p_source text, p_digest text, p_message text, p_path text, p_route text, p_user uuid, p_business uuid)
returns text
language plpgsql security definer set search_path = public as $$
declare
  found_id uuid;
  r text;
  msg text := left(coalesce(nullif(btrim(p_message), ''), 'Unknown error'), 1000);
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function log_app_error';
  end if;
  delete from public.app_errors where created_at < now() - interval '90 days';

  select id, ref into found_id, r from public.app_errors
  where created_at > now() - interval '1 hour'
    and ((p_digest is not null and digest = p_digest)
      or (p_digest is null and digest is null and source = p_source and message = msg and path is not distinct from left(p_path, 300)))
  order by created_at desc limit 1;
  if found_id is not null then
    update public.app_errors set
      times = times + 1,
      last_seen_at = now(),
      user_id = coalesce(user_id, (select id from auth.users where id = p_user)),
      business_id = coalesce(business_id, (select id from public.businesses where id = p_business)),
      path = coalesce(path, left(p_path, 300)),
      -- The server knows the real text; the browser is only told "an error occurred".
      message = case when p_source = 'server' then msg else message end,
      route = coalesce(route, left(p_route, 200))
    where id = found_id;
    return r;
  end if;

  loop
    r := 'MH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.app_errors where ref = r);
  end loop;
  insert into public.app_errors (ref, source, digest, message, path, route, user_id, business_id)
  values (
    r, p_source, left(p_digest, 80), msg, left(p_path, 300), left(p_route, 200),
    (select id from auth.users where id = p_user),
    (select id from public.businesses where id = p_business)
  );
  return r;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. Support requests: "Report a problem" from inside the app
-- ---------------------------------------------------------------------------
create table if not exists public.support_requests (
  id uuid primary key default gen_random_uuid(),
  ref text not null unique,
  created_at timestamptz not null default now(),
  user_id uuid references auth.users (id) on delete set null,
  business_id uuid references public.businesses (id) on delete set null,
  category text not null check (category in ('bug', 'account', 'billing', 'other')),
  message text not null check (char_length(message) between 5 and 2000),
  -- The page the person was on, and the reference of the error they saw, if any.
  page text check (char_length(page) <= 300),
  error_ref text check (char_length(error_ref) <= 20),
  status text not null default 'open' check (status in ('open', 'resolved')),
  -- The app admin's own note. Not shown to the person.
  admin_note text check (char_length(admin_note) <= 2000),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null
);
create index if not exists support_requests_open on public.support_requests (status, created_at desc);
create index if not exists support_requests_user on public.support_requests (user_id, created_at desc);
alter table public.support_requests enable row level security;

-- No policies: nobody reads or writes this through the API. People file a request
-- and see their own through the two functions below; the admin's note stays with the admin.
revoke all on public.support_requests from authenticated;

-- The signed-in person's own requests, to follow whether they're resolved.
create or replace function public.my_support_requests()
returns table (ref text, created_at timestamptz, category text, message text, status text, resolved_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.ref, r.created_at, r.category, r.message, r.status, r.resolved_at
  from public.support_requests r
  where r.user_id = auth.uid()
  order by r.created_at desc
  limit 20
$$;
revoke all on function public.my_support_requests() from public;
grant execute on function public.my_support_requests() to authenticated;

-- The signed-in person files a request and gets its reference. Five a day each.
create or replace function public.support_request_create(p_business uuid, p_category text, p_message text, p_page text, p_error_ref text)
returns text
language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  r text;
  msg text := btrim(coalesce(p_message, ''));
begin
  if me is null then
    raise exception 'not signed in';
  end if;
  if p_category not in ('bug', 'account', 'billing', 'other') or char_length(msg) < 5 or char_length(msg) > 2000 then
    raise exception 'not a valid support request';
  end if;
  -- Requests are kept for 24 months, as the Privacy Policy says.
  delete from public.support_requests where created_at < now() - interval '24 months';
  if (select count(*) from public.support_requests where user_id = me and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'too many support requests today';
  end if;
  loop
    r := 'SR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    exit when not exists (select 1 from public.support_requests where ref = r);
  end loop;
  insert into public.support_requests (ref, user_id, business_id, category, message, page, error_ref)
  values (
    r, me,
    -- Only a business the person is on.
    (select business_id from public.business_members where business_id = p_business and user_id = me and status = 'active'),
    p_category, msg, left(p_page, 300),
    case when p_error_ref ~ '^MH-[0-9A-F]{6}$' then p_error_ref else null end
  );
  return r;
end;
$$;
revoke all on function public.support_request_create(uuid, text, text, text, text) from public;
grant execute on function public.support_request_create(uuid, text, text, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. The API usage counter
-- ---------------------------------------------------------------------------
-- One row a day (Manila) for each service, model, feature and business.
-- business_id is all zeros for work that belongs to no business.
create table if not exists public.api_usage (
  day date not null,
  provider text not null check (provider in ('anthropic', 'resend')),
  model text not null default '' check (char_length(model) <= 60),
  feature text not null check (char_length(feature) between 1 and 40),
  business_id uuid not null default '00000000-0000-0000-0000-000000000000',
  calls int not null default 0,
  errors int not null default 0,
  input_tokens bigint not null default 0,
  output_tokens bigint not null default 0,
  cache_read_tokens bigint not null default 0,
  cache_write_tokens bigint not null default 0,
  web_searches int not null default 0,
  primary key (day, provider, model, feature, business_id)
);
alter table public.api_usage enable row level security;
revoke all on public.api_usage from authenticated;

-- The balance the owner last read off the service's own billing page, and
-- whether the service is refusing calls right now (credit used up, bad key).
create table if not exists public.api_budgets (
  provider text primary key check (provider in ('anthropic', 'resend')),
  balance_usd numeric(10, 2) check (balance_usd >= 0),
  balance_at timestamptz,
  -- The app's own estimate of everything spent up to balance_at, so only later use is taken off.
  spent_before_usd numeric(12, 4) not null default 0,
  low_at_usd numeric(10, 2) not null default 5 check (low_at_usd >= 0),
  problem text check (problem in ('credit', 'key')),
  problem_since timestamptz,
  problem_seen_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null
);
alter table public.api_budgets enable row level security;
revoke all on public.api_budgets from authenticated;

-- Server only. Adds one call (or a few) to the day's count. p_problem is set when
-- the service refused the call for a reason only the owner can fix; a call that
-- works clears it.
create or replace function public.record_api_use(
  p_provider text, p_model text, p_feature text, p_business uuid,
  p_calls int, p_errors int, p_input bigint, p_output bigint, p_cache_read bigint, p_cache_write bigint, p_searches int,
  p_problem text
)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function record_api_use';
  end if;
  insert into public.api_usage as u (day, provider, model, feature, business_id, calls, errors, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, web_searches)
  values (
    (now() at time zone 'Asia/Manila')::date, p_provider, left(coalesce(p_model, ''), 60), left(p_feature, 40),
    coalesce(p_business, '00000000-0000-0000-0000-000000000000'),
    greatest(coalesce(p_calls, 0), 0), greatest(coalesce(p_errors, 0), 0),
    greatest(coalesce(p_input, 0), 0), greatest(coalesce(p_output, 0), 0),
    greatest(coalesce(p_cache_read, 0), 0), greatest(coalesce(p_cache_write, 0), 0), greatest(coalesce(p_searches, 0), 0)
  )
  on conflict (day, provider, model, feature, business_id) do update set
    calls = u.calls + excluded.calls,
    errors = u.errors + excluded.errors,
    input_tokens = u.input_tokens + excluded.input_tokens,
    output_tokens = u.output_tokens + excluded.output_tokens,
    cache_read_tokens = u.cache_read_tokens + excluded.cache_read_tokens,
    cache_write_tokens = u.cache_write_tokens + excluded.cache_write_tokens,
    web_searches = u.web_searches + excluded.web_searches;

  if p_problem in ('credit', 'key') then
    insert into public.api_budgets as b (provider, problem, problem_since, problem_seen_at)
    values (p_provider, p_problem, now(), now())
    on conflict (provider) do update set
      problem_since = case when b.problem is not distinct from excluded.problem then b.problem_since else now() end,
      problem = excluded.problem,
      problem_seen_at = now();
  elsif coalesce(p_errors, 0) = 0 and coalesce(p_calls, 0) > 0 then
    update public.api_budgets set problem = null, problem_since = null, problem_seen_at = null
    where provider = p_provider and problem is not null;
  end if;
end;
$$;

-- Server only. Usage between two days, added up by model and one more thing:
-- 'feature', 'business', 'day' or 'all'. Prices are applied in the app.
create or replace function public.api_usage_by(p_from date, p_to date, p_by text)
returns table (
  provider text, model text, key text,
  calls bigint, errors bigint, input_tokens bigint, output_tokens bigint, cache_read_tokens bigint, cache_write_tokens bigint, web_searches bigint
)
language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function api_usage_by';
  end if;
  if p_by not in ('feature', 'business', 'day', 'all') then
    raise exception 'not a way to group usage';
  end if;
  return query
    select u.provider, u.model,
      case p_by when 'feature' then u.feature when 'business' then u.business_id::text when 'day' then u.day::text else '' end as key,
      sum(u.calls)::bigint, sum(u.errors)::bigint, sum(u.input_tokens)::bigint, sum(u.output_tokens)::bigint,
      sum(u.cache_read_tokens)::bigint, sum(u.cache_write_tokens)::bigint, sum(u.web_searches)::bigint
    from public.api_usage u
    where (p_from is null or u.day >= p_from) and (p_to is null or u.day <= p_to)
    group by 1, 2, 3;
end;
$$;

revoke all on function public.log_app_error(text, text, text, text, text, uuid, uuid) from public;
revoke all on function public.record_api_use(text, text, text, uuid, int, int, bigint, bigint, bigint, bigint, int, text) from public;
revoke all on function public.api_usage_by(date, date, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.log_app_error(text, text, text, text, text, uuid, uuid) from anon, authenticated';
    execute 'revoke all on function public.record_api_use(text, text, text, uuid, int, int, bigint, bigint, bigint, bigint, int, text) from anon, authenticated';
    execute 'revoke all on function public.api_usage_by(date, date, text) from anon, authenticated';
    execute 'revoke all on public.app_errors, public.support_requests, public.api_usage, public.api_budgets from anon';
    execute 'revoke all on function public.accept_terms(text) from anon';
    execute 'revoke all on function public.support_request_create(uuid, text, text, text, text) from anon';
    execute 'revoke all on function public.my_support_requests() from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.log_app_error(text, text, text, text, text, uuid, uuid) to service_role';
    execute 'grant execute on function public.record_api_use(text, text, text, uuid, int, int, bigint, bigint, bigint, bigint, int, text) to service_role';
    execute 'grant execute on function public.api_usage_by(date, date, text) to service_role';
    execute 'grant all on public.app_errors, public.support_requests, public.api_usage, public.api_budgets to service_role';
  end if;
end;
$$;
