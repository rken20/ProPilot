-- "Compare my price nearby" on Add a Property (owner's decision, 11 Dec 2026).
-- Price checks come with every paid plan: Basic 2, Pro 5, Agency 20 a month.
-- Past the month's checks, a check takes 50 AI credits.

-- ---------------------------------------------------------------------------
-- 1. A listing's size and rooms, so the comparison is one click
-- ---------------------------------------------------------------------------
alter table public.properties
  add column if not exists floor_area_sqm numeric(10, 2) check (floor_area_sqm > 0 and floor_area_sqm <= 100000),
  add column if not exists lot_area_sqm numeric(12, 2) check (lot_area_sqm > 0 and lot_area_sqm <= 10000000),
  add column if not exists bedrooms smallint check (bedrooms between 0 and 50),
  add column if not exists bathrooms smallint check (bathrooms between 0 and 50);

-- ---------------------------------------------------------------------------
-- 2. Which plans include price checks
-- ---------------------------------------------------------------------------
insert into public.plan_entitlements (plan_id, feature_key, "limit")
select p.id, 'ai_price_checks', e.lim
from public.plans p
join (values ('basic', 2), ('pro', 5), ('agency', 20)) as e(code, lim) on e.code = p.code
on conflict (plan_id, feature_key) do update set "limit" = excluded."limit";

-- ---------------------------------------------------------------------------
-- 3. A check past the month's allowance is paid with AI credits
-- ---------------------------------------------------------------------------
-- 0: on the plan. More: the credits this check takes once it has a result.
alter table public.price_checks
  add column if not exists credits int not null default 0 check (credits between 0 and 100);

-- AI uses now record price checks paid with credits too.
alter table public.ai_uses drop constraint if exists ai_uses_feature_check;
alter table public.ai_uses add constraint ai_uses_feature_check check (feature in ('reply', 'ask', 'price_check'));

-- The same function as before (20261127020000), with 'price_check' allowed.
create or replace function public.record_ai_use(p_business uuid, p_feature text, p_credits int)
returns int
language plpgsql security definer set search_path = public as $$
declare
  need int := p_credits;
  have int;
  lot record;
  take int;
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function record_ai_use';
  end if;
  if p_feature not in ('reply', 'ask', 'price_check') or p_credits is null or p_credits < 0 or p_credits > 100 then
    raise exception 'not a valid AI use';
  end if;
  if need > 0 then
    -- Lock the business's open lots so two uses at once can't spend the same credit.
    perform 1 from public.ai_credit_lots
      where business_id = p_business and remaining > 0 and expires_at > now() for update;
    select coalesce(sum(remaining), 0) into have from public.ai_credit_lots
      where business_id = p_business and remaining > 0 and expires_at > now();
    if have < need then
      return -1;
    end if;
    for lot in
      select id, remaining from public.ai_credit_lots
      where business_id = p_business and remaining > 0 and expires_at > now()
      order by expires_at, created_at
    loop
      take := least(lot.remaining, need);
      update public.ai_credit_lots set remaining = remaining - take where id = lot.id;
      need := need - take;
      exit when need = 0;
    end loop;
  end if;
  insert into public.ai_uses (business_id, feature, credits) values (p_business, p_feature, p_credits);
  return p_credits;
end;
$$;

-- Server only. Starts a price check and returns its id, or null when it can't run:
-- the user isn't on the team, or the month's checks are used and the business
-- hasn't p_credits AI credits free. While the month's allowance lasts the check is
-- on the plan. Past it, the check holds p_credits; they are taken only when the
-- check gets a result (price_check_finish), so a search that finds nothing is free.
-- p_limit is the plan's monthly limit (null = unlimited, 0 = not included).
create or replace function public.price_check_start(p_business uuid, p_user uuid, p_limit int, p_property uuid, p_input jsonb, p_credits int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  used int;
  held int;
  charge int := 0;
  cid uuid;
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function price_check_start';
  end if;
  if p_credits is null or p_credits < 0 or p_credits > 100 then
    raise exception 'not a valid price check';
  end if;
  if not exists (
    select 1 from public.business_members
    where business_id = p_business and user_id = p_user and status = 'active' and role in ('owner', 'admin', 'agent')
  ) then
    return null;
  end if;
  -- One at a time per business, so the counts below can't be raced past.
  perform pg_advisory_xact_lock(hashtext('price_check:' || p_business::text));
  if p_limit is not null then
    select count(*) into used from public.price_checks
      where business_id = p_business and credits = 0
        and created_at >= (date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila');
    if used >= p_limit then
      if p_credits = 0 then
        return null;
      end if;
      -- Credits already held by checks still running count as spent.
      select coalesce(sum(credits), 0) into held from public.price_checks
        where business_id = p_business and credits > 0 and result is null and created_at > now() - interval '5 minutes';
      if public.ai_credit_balance(p_business) - held < p_credits then
        return null;
      end if;
      charge := p_credits;
    end if;
  end if;
  insert into public.price_checks (business_id, created_by, property_id, input, credits)
  values (p_business, p_user, (select id from public.properties where id = p_property and business_id = p_business), p_input, charge)
  returning id into cid;
  return cid;
end;
$$;

-- Server only. Saves a check's result and takes the credits it held. Returns the
-- credits taken (0 on the plan), or -1 when there is no such unfinished check.
create or replace function public.price_check_finish(p_check uuid, p_business uuid, p_result jsonb)
returns int
language plpgsql security definer set search_path = public as $$
declare
  c int;
begin
  if auth.uid() is not null then
    raise exception 'permission denied for function price_check_finish';
  end if;
  select credits into c from public.price_checks
    where id = p_check and business_id = p_business and result is null for update;
  if not found then
    return -1;
  end if;
  -- If the credits were spent on something else in the meantime, the report is still kept.
  if c > 0 and public.record_ai_use(p_business, 'price_check', c) < 0 then
    c := 0;
  end if;
  update public.price_checks set result = p_result, credits = c where id = p_check;
  return c;
end;
$$;

revoke all on function public.price_check_start(uuid, uuid, int, uuid, jsonb, int) from public;
revoke all on function public.price_check_finish(uuid, uuid, jsonb) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.price_check_start(uuid, uuid, int, uuid, jsonb, int) from anon, authenticated';
    execute 'revoke all on function public.price_check_finish(uuid, uuid, jsonb) from anon, authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.price_check_start(uuid, uuid, int, uuid, jsonb, int) to service_role';
    execute 'grant execute on function public.price_check_finish(uuid, uuid, jsonb) to service_role';
  end if;
end;
$$;
