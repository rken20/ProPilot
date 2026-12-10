-- The AI chat may offer buyers match emails (owner's decision, 10 Dec 2026).
-- On by default; each business's owners and admins can switch it off in
-- Settings, AI agents. The existing agent_settings policies cover the column:
-- everyone on the team reads it, only owners and admins change it.
alter table public.agent_settings
  add column if not exists offer_match_emails boolean not null default true;
