-- The app admin's Dashboard: people, plans, money, AI use and what needs a look,
-- in one read. It only reads; it changes nothing and stores nothing new.
--
-- Like the other admin functions it runs only on the server, for a super admin
-- (admin_check). Days and months are Manila days and months. It comes after
-- 20261202010000 so it can count verification requests waiting for a review.

create or replace function public.admin_dashboard(p_by uuid)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Manila')::date;
  day_start timestamptz := (now() at time zone 'Asia/Manila')::date::timestamp at time zone 'Asia/Manila';
  month_start timestamptz := date_trunc('month', now() at time zone 'Asia/Manila') at time zone 'Asia/Manila';
  last_month_start timestamptz := (date_trunc('month', now() at time zone 'Asia/Manila') - interval '1 month') at time zone 'Asia/Manila';
  free_plan uuid := (select id from public.plans where code = 'free');
begin
  perform public.admin_check(p_by, 'admin_dashboard');

  return jsonb_build_object(
    'generated_at', now(),

    -- People ---------------------------------------------------------------
    'people', (
      select jsonb_build_object(
        'total', count(*),
        'sellers', count(*) filter (where p.account_type = 'agent'),
        'buyers', count(*) filter (where p.account_type = 'buyer'),
        'new_today', count(*) filter (where p.created_at >= day_start),
        'new_7d', count(*) filter (where p.created_at > now() - interval '7 days'),
        'new_30d', count(*) filter (where p.created_at > now() - interval '30 days'),
        'signed_in_1d', count(*) filter (where u.last_sign_in_at > now() - interval '1 day'),
        'signed_in_7d', count(*) filter (where u.last_sign_in_at > now() - interval '7 days'),
        'signed_in_30d', count(*) filter (where u.last_sign_in_at > now() - interval '30 days'),
        'restricted', count(*) filter (where p.status <> 'active')
      )
      from public.profiles p
      left join auth.users u on u.id = p.id
    ),

    -- Sign-ups each day for the last 30 days
    'signups', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day::date::text, 'sellers', coalesce(x.sellers, 0), 'buyers', coalesce(x.buyers, 0)) order by g.day), '[]'::jsonb)
      from generate_series(today - 29, today, interval '1 day') as g(day)
      left join (
        select (created_at at time zone 'Asia/Manila')::date as d,
               count(*) filter (where account_type = 'agent') as sellers,
               count(*) filter (where account_type = 'buyer') as buyers
        from public.profiles
        where created_at > now() - interval '31 days'
        group by 1
      ) x on x.d = g.day::date
    ),

    -- Plans: how many businesses and buyers are on each, and how many paid for it
    'plans', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'code', pl.code,
        'name', pl.name,
        'price_minor', pl.price_minor,
        'businesses', case when pl.code = 'free'
          then (select count(*) from public.businesses b
                where not exists (select 1 from public.subscriptions s where s.business_id = b.id and s.current_period_end > now()))
          else (select count(*) from public.subscriptions s where s.plan_id = pl.id and s.current_period_end > now()) end,
        'buyers', (select count(*) from public.buyer_subscriptions s where s.plan_id = pl.id and s.current_period_end > now()),
        'paying', (
          (select count(*) from public.subscriptions s where s.plan_id = pl.id and s.current_period_end > now()
             and exists (select 1 from public.payments pay where pay.business_id = s.business_id and pay.plan_id = pl.id
                           and pay.status = 'confirmed' and pay.method = 'gcash' and pay.period_end > now()))
          + (select count(*) from public.buyer_subscriptions s where s.plan_id = pl.id and s.current_period_end > now()
             and exists (select 1 from public.payments pay where pay.buyer_id = s.user_id and pay.plan_id = pl.id
                           and pay.status = 'confirmed' and pay.method = 'gcash' and pay.period_end > now()))
        )
      ) order by pl.sort_order), '[]'::jsonb)
      from public.plans pl
      where pl.is_active
    ),

    -- Money: confirmed GCash payments, by the day they were confirmed
    'revenue', (
      select jsonb_build_object(
        'this_month', coalesce(sum(amount_minor) filter (where coalesce(reviewed_at, created_at) >= month_start), 0),
        'plans_this_month', coalesce(sum(amount_minor) filter (where coalesce(reviewed_at, created_at) >= month_start and pack_code is null), 0),
        'credits_this_month', coalesce(sum(amount_minor) filter (where coalesce(reviewed_at, created_at) >= month_start and pack_code is not null), 0),
        'last_month', coalesce(sum(amount_minor) filter (where coalesce(reviewed_at, created_at) >= last_month_start and coalesce(reviewed_at, created_at) < month_start), 0),
        'all_time', coalesce(sum(amount_minor), 0),
        'payments_all_time', count(*)
      )
      from public.payments
      where status = 'confirmed' and method = 'gcash'
    ),
    'revenue_by_month', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'month', to_char(m.start, 'YYYY-MM'),
        'plans', coalesce((select sum(amount_minor) from public.payments
                  where status = 'confirmed' and method = 'gcash' and pack_code is null
                    and coalesce(reviewed_at, created_at) >= m.start at time zone 'Asia/Manila'
                    and coalesce(reviewed_at, created_at) < (m.start + interval '1 month') at time zone 'Asia/Manila'), 0),
        'credits', coalesce((select sum(amount_minor) from public.payments
                  where status = 'confirmed' and method = 'gcash' and pack_code is not null
                    and coalesce(reviewed_at, created_at) >= m.start at time zone 'Asia/Manila'
                    and coalesce(reviewed_at, created_at) < (m.start + interval '1 month') at time zone 'Asia/Manila'), 0)
      ) order by m.start), '[]'::jsonb)
      from generate_series(
        date_trunc('month', now() at time zone 'Asia/Manila') - interval '5 months',
        date_trunc('month', now() at time zone 'Asia/Manila'),
        interval '1 month') as m(start)
    ),

    -- AI and paid features used this month, and AI credits
    'usage', jsonb_build_object(
      'ai_replies', (select count(*) from public.messenger_messages where sender = 'ai' and created_at >= month_start),
      'ai_replies_last_month', (select count(*) from public.messenger_messages where sender = 'ai' and created_at >= last_month_start and created_at < month_start),
      'ask', (select count(*) from public.ai_uses where feature = 'ask' and created_at >= month_start),
      'price_checks', (select count(*) from public.price_checks where created_at >= month_start),
      'video_ads', (select count(*) from public.video_ads where created_at >= month_start),
      'credits_sold', (select coalesce(sum(credits), 0) from public.ai_credit_lots where created_at >= month_start),
      'credits_used', (select coalesce(sum(credits), 0) from public.ai_uses where created_at >= month_start),
      'credits_left', (select coalesce(sum(remaining), 0) from public.ai_credit_lots where expires_at > now())
    ),

    -- What sellers did this month
    'activity', jsonb_build_object(
      'listings', (select count(*) from public.properties),
      'public_listings', (select count(*) from public.properties where is_public and status in ('available', 'reserved')),
      'new_listings', (select count(*) from public.properties where created_at >= month_start),
      'new_leads', (select count(*) from public.prospects where created_at >= month_start),
      'deals_won', (select count(*) from public.prospects where stage = 'won' and closed_at >= month_start),
      'new_chats', (select count(*) from public.messenger_conversations where created_at >= month_start),
      'viewing_requests', (select count(*) from public.viewing_requests where created_at >= month_start),
      'facebook_posts', (select count(*) from public.facebook_posts where status = 'published' and created_at >= month_start),
      'boosts_running', (select count(*) from public.ad_boosts where status = 'active'),
      'boost_spend_minor', (select coalesce(sum(spend_minor), 0) from public.ad_boosts where created_at >= month_start)
    ),

    -- What needs a look
    'attention', jsonb_build_object(
      'pending_payments', (select count(*) from public.payments where status = 'pending'),
      'open_reports', (select count(*) from public.listing_reports where status = 'open'),
      'pending_verifications', (select count(*) from public.verification_requests where status = 'pending'),
      'unverified_selling', (select count(*) from public.businesses b
        where not exists (select 1 from public.seller_verifications v where v.business_id = b.id)
          and exists (select 1 from public.properties pr where pr.business_id = b.id and pr.is_public and pr.status in ('available', 'reserved'))),
      'failed_posts_7d', (select count(*) from public.facebook_posts where status = 'failed' and created_at > now() - interval '7 days'),
      'failed_boosts_7d', (select count(*) from public.ad_boosts where status = 'failed' and created_at > now() - interval '7 days'),
      'agent_errors_1d', (select count(*) from public.agent_runs where status = 'error' and started_at > now() - interval '1 day'),
      'restricted', (select count(*) from public.profiles where status <> 'active')
    ),

    -- Each business, busiest first (at most 100)
    'businesses', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.replies desc, t.asks desc, t.listings desc, t.created_at desc), '[]'::jsonb)
      from (
        select
          b.id,
          b.name,
          b.created_at,
          coalesce(pl.code, 'free') as plan,
          coalesce(pl.name, 'Free') as plan_name,
          s.current_period_end as plan_until,
          exists (select 1 from public.payments pay where pay.business_id = b.id and pay.plan_id = s.plan_id
                    and pay.status = 'confirmed' and pay.method = 'gcash' and pay.period_end > now()) as paying,
          b.restricted_at is not null as restricted,
          exists (select 1 from public.seller_verifications v where v.business_id = b.id) as verified,
          (select count(*) from public.business_members m where m.business_id = b.id and m.status = 'active') as members,
          (select count(*) from public.properties pr where pr.business_id = b.id) as listings,
          (select count(*) from public.messenger_messages mm where mm.business_id = b.id and mm.sender = 'ai' and mm.created_at >= month_start) as replies,
          (select e."limit" from public.plan_entitlements e where e.plan_id = coalesce(s.plan_id, free_plan) and e.feature_key = 'ai_replies') as replies_limit,
          (select count(*) from public.ai_uses au where au.business_id = b.id and au.feature = 'ask' and au.created_at >= month_start) as asks,
          (select e."limit" from public.plan_entitlements e where e.plan_id = coalesce(s.plan_id, free_plan) and e.feature_key = 'ai_assistant') as asks_limit,
          (select coalesce(sum(l.remaining), 0) from public.ai_credit_lots l where l.business_id = b.id and l.expires_at > now()) as credits,
          (select count(*) from public.prospects pr where pr.business_id = b.id and pr.created_at >= month_start) as leads,
          (select max(u.last_sign_in_at) from public.business_members m join auth.users u on u.id = m.user_id
             where m.business_id = b.id and m.status = 'active') as last_sign_in
        from public.businesses b
        left join public.subscriptions s on s.business_id = b.id and s.current_period_end > now()
        left join public.plans pl on pl.id = s.plan_id
        order by replies desc, asks desc, listings desc, b.created_at desc
        limit 100
      ) t
    )
  );
end;
$$;

revoke execute on function public.admin_dashboard(uuid) from public, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke execute on function public.admin_dashboard(uuid) from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.admin_dashboard(uuid) to service_role;
  end if;
end;
$$;
