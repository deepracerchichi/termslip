-- Drafts can be written without AI (used_model is null), and unfinished
-- placeholder text can never be submitted for approval.
create or replace function public.save_generation(
  p uuid, actor uuid, new_sections jsonb, new_flags jsonb,
  used_model text, used_prompt text, usage jsonb
) returns void
language plpgsql set search_path = '' as $$
declare pr public.proposals; item jsonb; section uuid;
begin
  perform public.require_actor(actor);
  select * into pr from public.proposals where id = p for update;
  if not found or pr.owner_id <> actor then raise exception 'Only the owner can generate'; end if;
  if exists (select 1 from public.sections where proposal_id = p) then
    raise exception 'This proposal already has content';
  end if;

  for item in select * from jsonb_array_elements(new_sections) loop
    insert into public.sections (proposal_id, key, title, position, body, material_ids)
    values (p, item ->> 'key', item ->> 'title', (item ->> 'position')::int, item ->> 'body',
            array(select jsonb_array_elements_text(item -> 'material_ids'))::uuid[])
    returning id into section;
    insert into public.section_versions (section_id, body, source, author_id, model, prompt_version)
    values (section, item ->> 'body', case when used_model is null then 'human' else 'ai' end,
            actor, used_model, used_prompt);
  end loop;

  delete from public.flags where proposal_id = p;
  insert into public.flags (proposal_id, section_key, kind, message)
  select p, f ->> 'section_key', f ->> 'kind', f ->> 'message'
  from jsonb_array_elements(new_flags) f;

  insert into public.events (proposal_id, actor_id, action, detail)
  values (p, actor, case when used_model is null then 'drafted_without_ai' else 'generated' end, usage);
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
  update public.proposals set status = 'pending_approval' where id = p;
  insert into public.events (proposal_id, actor_id, action) values (p, actor, 'submitted');
end $$;
