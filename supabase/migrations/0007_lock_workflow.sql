-- A document is frozen while someone is deciding on it, and for good once it is sent.
create or replace function public.on_proposal_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  ignored text[] := array['status', 'revision', 'generating_since', 'updated_at', 'archived_at'];
begin
  if (to_jsonb(new) - array['archived_at']) is distinct from (to_jsonb(old) - array['archived_at']) then
    new.updated_at := now();
  end if;
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    if old.status = 'pending_approval' then
      raise exception 'This is locked while it waits for approval';
    end if;
    if old.status = 'sent' then raise exception 'A sent document cannot be changed'; end if;
    new.status := 'draft';
  end if;
  return new;
end $$;

create or replace function public.on_section_change() returns trigger
language plpgsql set search_path = '' as $$
declare current public.proposal_status;
begin
  if tg_op = 'UPDATE'
     and (new.key, new.title, new.body, new.position) is not distinct from
         (old.key, old.title, old.body, old.position) then
    return null;
  end if;
  select status into current from public.proposals
   where id = coalesce(new.proposal_id, old.proposal_id) for update;
  if current = 'pending_approval' then raise exception 'This is locked while it waits for approval'; end if;
  if current = 'sent' then raise exception 'A sent document cannot be changed'; end if;
  update public.proposals set status = 'draft'
   where id = coalesce(new.proposal_id, old.proposal_id) and status <> 'draft';
  return null;
end $$;

-- While it is locked, only the director may close an item, and nothing is closed after sending.
create or replace function public.close_flag(flag uuid, actor uuid, note text)
returns void language plpgsql set search_path = '' as $$
declare who public.profiles; f public.flags; pr public.proposals; outcome text;
begin
  who := public.require_actor(actor);
  select * into f from public.flags where id = flag for update;
  if not found or f.status <> 'open' then raise exception 'This flag is already closed'; end if;
  select * into pr from public.proposals where id = f.proposal_id for update;
  if pr.owner_id = actor then outcome := 'resolved';
  elsif who.role = 'director' then outcome := 'accepted';
  else raise exception 'Not allowed to close this flag';
  end if;
  if pr.status = 'sent' then raise exception 'A sent document cannot be changed'; end if;
  if pr.status = 'pending_approval' and outcome = 'resolved' then
    raise exception 'This is locked while it waits for approval';
  end if;
  if btrim(coalesce(note, '')) = '' then raise exception 'Write a short note first'; end if;

  update public.flags set status = outcome, resolution_note = btrim(note), resolved_by = actor
   where id = flag;
  insert into public.events (proposal_id, actor_id, action, detail)
    values (f.proposal_id, actor, 'flag_' || outcome, jsonb_build_object('flag', f.message));
end $$;

create or replace function public.submit_proposal(p uuid, actor uuid) returns void
language plpgsql set search_path = '' as $$
declare pr public.proposals;
begin
  perform public.require_actor(actor);
  select * into pr from public.proposals where id = p for update;
  if not found or pr.owner_id <> actor then raise exception 'Only the owner can submit'; end if;
  if pr.status not in ('draft', 'changes_requested') then
    raise exception 'Cannot submit a proposal that is %', pr.status;
  end if;
  if not exists (select 1 from public.sections where proposal_id = p) then
    raise exception 'Generate the content before submitting';
  end if;
  if exists (select 1 from public.sections where proposal_id = p and position('[TO COMPLETE' in body) > 0) then
    raise exception 'Finish every [TO COMPLETE] part before submitting';
  end if;
  -- The director could not approve it, so say so now.
  if pr.valid_until < current_date then
    raise exception 'The validity date has passed. Change it in Edit details first';
  end if;
  update public.proposals set status = 'pending_approval' where id = p;
  insert into public.events (proposal_id, actor_id, action) values (p, actor, 'submitted');
end $$;

-- A withdrawn link no longer counts as a delivery, so the same approved version can go again.
drop index public.deliveries_one_live;
create unique index deliveries_one_live on public.deliveries (proposal_id, content_hash)
  where status in ('sending', 'sent', 'unknown') and revoked_at is null;

create or replace function public.begin_delivery(
  p uuid, actor uuid, new_token_hash text, issue_date date, link_expires timestamptz
) returns uuid
language plpgsql set search_path = '' as $$
declare who public.profiles; pr public.proposals; current_hash text; delivery uuid;
begin
  who := public.require_actor(actor);
  select * into pr from public.proposals where id = p for update;
  if not found or (pr.owner_id <> actor and who.role <> 'director') then
    raise exception 'Not allowed to send this proposal';
  end if;
  if pr.status not in ('approved', 'sent') then raise exception 'Only an approved proposal can be sent'; end if;
  if pr.valid_until < issue_date then raise exception 'The validity date has passed'; end if;
  current_hash := public.proposal_hash(p);
  if not exists (select 1 from public.approvals a where a.proposal_id = p
                 and a.decision = 'approved' and a.content_hash = current_hash) then
    raise exception 'This version has not been approved';
  end if;

  insert into public.deliveries
    (proposal_id, sent_by, recipient, content_hash, snapshot, token_hash, issued_on, expires_at)
  values (p, actor, pr.client_email, current_hash, public.proposal_document(p),
          new_token_hash, issue_date, link_expires)
  returning id into delivery;
  insert into public.events (proposal_id, actor_id, action) values (p, actor, 'delivery_started');
  return delivery;
end $$;
