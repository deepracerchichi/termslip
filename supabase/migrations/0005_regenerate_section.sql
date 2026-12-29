-- Replaces one section with a new AI version. Every other section is left exactly as it is.
create function public.regenerate_section(
  section uuid, actor uuid, new_body text, new_material_ids uuid[], new_flags jsonb,
  seen_version int, used_model text, used_prompt text, usage jsonb
) returns void language plpgsql set search_path = '' as $$
declare s public.sections; pr public.proposals;
begin
  perform public.require_actor(actor);
  select * into s from public.sections where id = section for update;
  if not found then raise exception 'Section not found'; end if;
  select * into pr from public.proposals where id = s.proposal_id for update;
  if pr.owner_id <> actor then raise exception 'Only the owner can rewrite a section'; end if;
  -- Someone edited it while the model was writing: their text wins.
  if s.lock_version <> seen_version then
    raise exception 'This section changed after you opened it. Reload the page';
  end if;
  if btrim(coalesce(new_body, '')) = '' then raise exception 'A section cannot be empty'; end if;

  update public.sections set body = new_body, material_ids = new_material_ids, lock_version = lock_version + 1
   where id = section;
  insert into public.section_versions (section_id, body, source, author_id, model, prompt_version)
    values (section, new_body, 'ai', actor, used_model, used_prompt);

  -- New gaps are added. Nothing already raised is removed: only a person closes a flag.
  insert into public.flags (proposal_id, section_key, kind, message)
  select s.proposal_id, s.key, 'missing', f ->> 'message' from jsonb_array_elements(new_flags) f
  where not exists (select 1 from public.flags x where x.proposal_id = s.proposal_id and x.message = f ->> 'message');

  insert into public.events (proposal_id, actor_id, action, detail)
    values (s.proposal_id, actor, 'section_regenerated', usage || jsonb_build_object('section', s.key));
end $$;

revoke execute on function public.regenerate_section(uuid, uuid, text, uuid[], jsonb, int, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.regenerate_section(uuid, uuid, text, uuid[], jsonb, int, text, text, jsonb)
  to service_role;
