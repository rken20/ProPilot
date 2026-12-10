-- The in-app tour (owner's decision, 10 Dec 2026): which tours a person has
-- seen or skipped, so each shows once on any device. 'welcome' is the
-- first-time tour; 'basic', 'pro' and 'agency' show what a plan adds.
-- People update their own row under the existing profiles_update policy.
alter table public.profiles
  add column if not exists tours_seen text[] not null default '{}'
    check (cardinality(tours_seen) <= 30 and char_length(array_to_string(tours_seen, ',')) <= 600);
