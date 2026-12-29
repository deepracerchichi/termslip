-- Human edits and flag handling, each in one transaction with its log entry.
create function public.save_section(section uuid, actor uuid, new_body text, seen_version int)
returns void language plpgsql set search_path = '' as $$
declare s public.sections; pr public.proposals;
begin
  perform public.require_actor(actor);
  select * into s from public.sections where id = section for update;
  if not found then raise exception 'Section not found'; end if;
  select * into pr from public.proposals where id = s.proposal_id for update;
  if pr.owner_id <> actor then raise exception 'Only the owner can edit'; end if;
  if s.lock_version <> seen_version then
    raise exception 'This section changed after you opened it. Reload the page';
  end if;
  if btrim(coalesce(new_body, '')) = '' then raise exception 'A section cannot be empty'; end if;
  if new_body = s.body then return; end if;

  update public.sections set body = new_body, lock_version = lock_version + 1 where id = section;
  insert into public.section_versions (section_id, body, source, author_id)
    values (section, new_body, 'human', actor);
  insert into public.events (proposal_id, actor_id, action, detail)
    values (s.proposal_id, actor, 'section_edited', jsonb_build_object('section', s.key));
end $$;

-- The owner resolves a flag by saying what they did; a director accepts it by saying why.
create function public.close_flag(flag uuid, actor uuid, note text)
returns void language plpgsql set search_path = '' as $$
declare who public.profiles; f public.flags; pr public.proposals; outcome text;
begin
  who := public.require_actor(actor);
  select * into f from public.flags where id = flag for update;
  if not found or f.status <> 'open' then raise exception 'This flag is already closed'; end if;
  select * into pr from public.proposals where id = f.proposal_id;
  if pr.owner_id = actor then outcome := 'resolved';
  elsif who.role = 'director' then outcome := 'accepted';
  else raise exception 'Not allowed to close this flag';
  end if;
  if btrim(coalesce(note, '')) = '' then raise exception 'Write a short note first'; end if;

  update public.flags set status = outcome, resolution_note = btrim(note), resolved_by = actor
   where id = flag;
  insert into public.events (proposal_id, actor_id, action, detail)
    values (f.proposal_id, actor, 'flag_' || outcome, jsonb_build_object('flag', f.message));
end $$;

revoke execute on function public.save_section(uuid, uuid, text, int),
  public.close_flag(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.save_section(uuid, uuid, text, int),
  public.close_flag(uuid, uuid, text) to service_role;
