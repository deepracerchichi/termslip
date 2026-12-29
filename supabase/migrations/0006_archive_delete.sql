-- Archiving hides a proposal and keeps every record. Deleting is only for drafts
-- that nobody else has ever seen.
alter table public.proposals add column archived_at timestamptz;

-- Archiving is not an edit, so it must not cancel an approval.
create or replace function public.on_proposal_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  ignored text[] := array['status', 'revision', 'generating_since', 'updated_at', 'archived_at'];
begin
  if (to_jsonb(new) - array['archived_at']) is distinct from (to_jsonb(old) - array['archived_at']) then
    new.updated_at := now();
  end if;
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    if old.status = 'sent' then new.revision := old.revision + 1; end if;
    new.status := 'draft';
  end if;
  return new;
end $$;

-- An archived proposal cannot move through the workflow until it is restored.
create function public.guard_archived() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.archived_at is not null and new.archived_at is not null and new.status <> old.status then
    raise exception 'Restore this proposal first';
  end if;
  return new;
end $$;
create trigger proposal_zz_archived before update on public.proposals
  for each row execute function public.guard_archived();

create function public.set_archived(p uuid, actor uuid, archived boolean) returns void
language plpgsql set search_path = '' as $$
declare who public.profiles; pr public.proposals;
begin
  who := public.require_actor(actor);
  select * into pr from public.proposals where id = p for update;
  if not found or (pr.owner_id <> actor and who.role <> 'director') then
    raise exception 'Only the owner or a director can archive';
  end if;
  if (pr.archived_at is not null) = archived then return; end if;
  update public.proposals set archived_at = case when archived then now() end where id = p;
  insert into public.events (proposal_id, actor_id, action)
    values (p, actor, case when archived then 'archived' else 'restored' end);
end $$;

create function public.delete_draft(p uuid, actor uuid) returns void
language plpgsql set search_path = '' as $$
declare pr public.proposals;
begin
  perform public.require_actor(actor);
  select * into pr from public.proposals where id = p for update;
  if not found or pr.owner_id <> actor then raise exception 'Only the owner can delete'; end if;
  if pr.status <> 'draft'
     or exists (select 1 from public.events where proposal_id = p and action = 'submitted')
     or exists (select 1 from public.deliveries where proposal_id = p) then
    raise exception 'This has been submitted or sent, so it can only be archived';
  end if;
  -- The log outlives the proposal.
  insert into public.events (proposal_id, actor_id, action, detail)
    values (p, actor, 'deleted', jsonb_build_object('company', pr.company_name));
  delete from public.proposals where id = p;
end $$;

revoke execute on function public.set_archived(uuid, uuid, boolean), public.delete_draft(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.set_archived(uuid, uuid, boolean), public.delete_draft(uuid, uuid)
  to service_role;
