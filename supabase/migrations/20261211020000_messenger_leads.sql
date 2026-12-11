-- Messenger inquiries join Leads with the person's first message
-- (owner's request, 11 Dec 2026).
--
-- Before, a Messenger chat became a lead only once the AI or the team recorded
-- a viewing request with a name and phone. Someone who only asked questions
-- stayed in the Inbox and never showed on Leads.

create or replace function public.messenger_conversations_pipeline()
returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and auth.uid() is not null and new.prospect_id is not null then
    new.prospect_id := old.prospect_id;
  end if;

  if new.prospect_id is null then
    -- Only on first contact, so a prospect the team deleted doesn't come back with the next message.
    if tg_op = 'INSERT' and new.channel = 'app' and new.buyer_id is not null then
      -- A ProPilot buyer who starts a chat is an inquiry straight away.
      new.prospect_id := public.pipeline_buyer_prospect(new.business_id, new.buyer_id, 'app_chat',
        coalesce(new.lead_name, (select full_name from public.profiles where id = new.buyer_id)), new.lead_phone, new.property_id);
      insert into public.prospect_events (business_id, prospect_id, kind, body)
      values (new.business_id, new.prospect_id, 'chat', 'Started a chat in Home Finder');
    elsif new.channel = 'messenger' and new.lead_status <> 'none' and (tg_op = 'INSERT' or old.lead_status = 'none') then
      -- A viewing request recorded by the AI or the team (also brings back a lead the team deleted earlier).
      insert into public.prospects (business_id, source, name, phone, property_id)
      values (new.business_id, 'messenger', left(coalesce(new.lead_name, new.display_name), 120), left(new.lead_phone, 40), new.property_id)
      returning id into new.prospect_id;
      insert into public.prospect_events (business_id, prospect_id, kind, body)
      values (new.business_id, new.prospect_id, 'chat', 'Asked about a viewing on Messenger');
    elsif new.channel = 'messenger' and new.last_inbound_at is not null and (tg_op = 'INSERT' or old.last_inbound_at is null) then
      -- The person's first message to the Page. A chat the Page itself started has no inbound message yet, so it waits.
      insert into public.prospects (business_id, source, name, phone, property_id)
      values (new.business_id, 'messenger', left(coalesce(new.lead_name, new.display_name), 120), left(new.lead_phone, 40), new.property_id)
      returning id into new.prospect_id;
      insert into public.prospect_events (business_id, prospect_id, kind, body)
      values (new.business_id, new.prospect_id, 'chat', 'Sent a message on Messenger');
    end if;
    if new.prospect_id is not null and new.lead_status in ('scheduled', 'closed') then
      perform public.pipeline_advance(new.prospect_id, 'viewing');
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE'
     and (new.lead_name, new.lead_phone, new.property_id, new.lead_status, new.display_name)
         is distinct from (old.lead_name, old.lead_phone, old.property_id, old.lead_status, old.display_name) then
    update public.prospects set
      -- The Facebook name arrives a moment after the first message. The name the person gives
      -- for a viewing replaces it; a name the team typed stays.
      name = case
        when name is null or name = left(old.display_name, 120) then left(coalesce(new.lead_name, new.display_name, name), 120)
        else name
      end,
      phone = coalesce(phone, left(new.lead_phone, 40)),
      property_id = coalesce(property_id, new.property_id)
    where id = new.prospect_id;
    if new.lead_status is distinct from old.lead_status then
      if new.lead_status = 'new' then
        insert into public.prospect_events (business_id, prospect_id, kind, body)
        values (new.business_id, new.prospect_id, 'chat', 'Asked for a viewing in chat');
        update public.prospects set last_activity_at = now() where id = new.prospect_id;
      elsif new.lead_status = 'scheduled' then
        perform public.pipeline_advance(new.prospect_id, 'viewing');
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- Messenger chats already in the Inbox that never became a lead. A chat with no
-- viewing request has never had a lead, so this brings back nothing the team deleted.
do $$
declare
  r record;
  pid uuid;
begin
  for r in
    select id, business_id, lead_name, display_name, lead_phone, property_id, last_inbound_at
    from public.messenger_conversations
    where channel = 'messenger' and prospect_id is null and lead_status = 'none' and last_inbound_at is not null
    order by created_at
  loop
    insert into public.prospects (business_id, source, name, phone, property_id, last_activity_at)
    values (r.business_id, 'messenger', left(coalesce(r.lead_name, r.display_name), 120), left(r.lead_phone, 40), r.property_id, r.last_inbound_at)
    returning id into pid;
    insert into public.prospect_events (business_id, prospect_id, kind, body)
    values (r.business_id, pid, 'chat', 'Sent a message on Messenger');
    update public.messenger_conversations set prospect_id = pid where id = r.id;
  end loop;
end;
$$;
