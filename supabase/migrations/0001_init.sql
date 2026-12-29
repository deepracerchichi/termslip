-- TermSlip: tables, permissions and workflow rules.
-- Signed-in users can only READ, and only what row level security allows.
-- All writes go through the server (service_role), and every workflow step
-- goes through a function that re-checks role, ownership and state.

create type public.user_role as enum ('salesperson', 'director');
create type public.proposal_status as enum
  ('draft', 'pending_approval', 'changes_requested', 'approved', 'sent');
create type public.document_type as enum ('proposal', 'statement_of_work', 'quote');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null,
  role public.user_role not null,
  active boolean not null default true
);

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  doc_type public.document_type not null default 'proposal',
  status public.proposal_status not null default 'draft',
  revision integer not null default 1,

  client_name text not null check (btrim(client_name) <> ''),
  client_email text not null check (client_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  company_name text not null check (btrim(company_name) <> ''),
  salesperson_name text not null check (btrim(salesperson_name) <> ''),
  date_of_call date not null,
  client_needs_summary text not null check (btrim(client_needs_summary) <> ''),
  project_scope text not null check (btrim(project_scope) <> ''),
  goals_and_objectives text,
  recommended_services text,
  proposed_timeline text,
  currency char(3),
  price_amount numeric(14, 2) check (price_amount >= 0),
  pricing_notes text,
  valid_until date not null,
  terms text not null default '',

  generating_since timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.supporting_materials (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  name text not null,
  content text not null check (char_length(content) <= 50000),
  created_at timestamptz not null default now()
);

create table public.sections (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  key text not null,
  title text not null,
  position integer not null,
  body text not null,
  material_ids uuid[] not null default '{}',
  lock_version integer not null default 1,
  unique (proposal_id, key)
);

create table public.section_versions (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.sections (id) on delete cascade,
  body text not null,
  source text not null check (source in ('ai', 'human')),
  author_id uuid references public.profiles (id),
  model text,
  prompt_version text,
  input_tokens integer,
  output_tokens integer,
  cost_usd numeric(10, 6),
  created_at timestamptz not null default now()
);

create table public.flags (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  section_key text,
  kind text not null check (kind in ('missing', 'unsupported')),
  message text not null,
  status text not null default 'open' check (status in ('open', 'resolved', 'accepted')),
  resolution_note text,
  resolved_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  check (status <> 'accepted' or (btrim(coalesce(resolution_note, '')) <> '' and resolved_by is not null))
);

create table public.approvals (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  director_id uuid not null references public.profiles (id),
  decision text not null check (decision in ('approved', 'returned')),
  comment text,
  content_hash text not null,
  created_at timestamptz not null default now()
);

create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  sent_by uuid not null references public.profiles (id),
  recipient text not null,
  content_hash text not null,
  snapshot jsonb not null,
  token_hash text not null unique,
  issued_on date not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  status text not null default 'sending' check (status in ('sending', 'sent', 'failed', 'unknown')),
  error text,
  created_at timestamptz not null default now()
);

-- A given version can be in flight or delivered only once. Failed attempts may be retried.
create unique index deliveries_one_live on public.deliveries (proposal_id, content_hash)
  where status in ('sending', 'sent', 'unknown');

-- No foreign keys: the log must outlive whatever it describes.
create table public.events (
  id bigint generated always as identity primary key,
  proposal_id uuid,
  actor_id uuid,
  action text not null,
  ok boolean not null default true,
  detail jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create index proposals_owner on public.proposals (owner_id);
create index events_proposal on public.events (proposal_id, id);

---------------------------------------------------------------- helpers

create function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active)
$$;

create function public.is_director() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active and role = 'director')
$$;

create function public.can_read_proposal(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_active_user() and exists (
    select 1 from public.proposals
    where id = p and (owner_id = auth.uid() or public.is_director())
  )
$$;

-- Everything the client will see, plus who receives it. Approval binds to its hash.
create function public.proposal_document(p uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'doc_type', pr.doc_type,
    'client_name', pr.client_name,
    'client_email', pr.client_email,
    'company_name', pr.company_name,
    'salesperson_name', pr.salesperson_name,
    'date_of_call', pr.date_of_call,
    'proposed_timeline', pr.proposed_timeline,
    'currency', pr.currency,
    'price_amount', pr.price_amount,
    'pricing_notes', pr.pricing_notes,
    'valid_until', pr.valid_until,
    'terms', pr.terms,
    'sections', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.key, 'title', s.title, 'body', s.body)
                       order by s.position, s.key)
      from public.sections s where s.proposal_id = pr.id), '[]'::jsonb)
  )
  from public.proposals pr where pr.id = p
$$;

create function public.proposal_hash(p uuid) returns text
language sql stable set search_path = '' as $$
  select encode(sha256(convert_to(public.proposal_document(p)::text, 'UTF8')), 'hex')
$$;

---------------------------------------------------------------- any edit cancels approval

create function public.on_proposal_update() returns trigger
language plpgsql set search_path = '' as $$
declare
  ignored text[] := array['status', 'revision', 'generating_since', 'updated_at'];
begin
  new.updated_at := now();
  if (to_jsonb(new) - ignored) is distinct from (to_jsonb(old) - ignored) then
    if old.status = 'sent' then new.revision := old.revision + 1; end if;
    new.status := 'draft';
  end if;
  return new;
end $$;

create trigger proposal_edit before update on public.proposals
  for each row execute function public.on_proposal_update();

create function public.on_section_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE'
     and (new.key, new.title, new.body, new.position) is not distinct from
         (old.key, old.title, old.body, old.position) then
    return null;
  end if;
  update public.proposals
     set revision = revision + (status = 'sent')::int, status = 'draft'
   where id = coalesce(new.proposal_id, old.proposal_id) and status <> 'draft';
  return null;
end $$;

create trigger section_edit after insert or update or delete on public.sections
  for each row execute function public.on_section_change();

-- Second barrier: even the server cannot mark something approved or sent without proof.
create function public.guard_status() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'A new proposal must be a draft'; end if;
    return null;
  end if;
  if new.status = old.status then return null; end if;
  if new.status = 'approved' and not exists (
    select 1 from public.approvals a
    where a.proposal_id = new.id and a.decision = 'approved'
      and a.content_hash = public.proposal_hash(new.id)) then
    raise exception 'No approval exists for this version';
  end if;
  if new.status = 'sent' and not (old.status = 'approved' and exists (
    select 1 from public.deliveries d
    where d.proposal_id = new.id and d.status = 'sent'
      and d.content_hash = public.proposal_hash(new.id))) then
    raise exception 'No delivery exists for this approved version';
  end if;
  return null;
end $$;

create trigger proposal_status_guard after insert or update on public.proposals
  for each row execute function public.guard_status();

create function public.append_only() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception '% is append-only', tg_table_name;
end $$;

create trigger events_append_only before update or delete on public.events
  for each row execute function public.append_only();
create trigger approvals_no_update before update on public.approvals
  for each row execute function public.append_only();

---------------------------------------------------------------- workflow

create function public.require_actor(actor uuid) returns public.profiles
language plpgsql set search_path = '' as $$
declare who public.profiles;
begin
  select * into who from public.profiles where id = actor and active;
  if not found then raise exception 'Unknown or inactive user'; end if;
  return who;
end $$;

create function public.submit_proposal(p uuid, actor uuid) returns void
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
  update public.proposals set status = 'pending_approval' where id = p;
  insert into public.events (proposal_id, actor_id, action) values (p, actor, 'submitted');
end $$;

create function public.decide_proposal(
  p uuid, actor uuid, decision text, reviewed_hash text, note text default null
) returns void
language plpgsql set search_path = '' as $$
declare who public.profiles; pr public.proposals;
begin
  who := public.require_actor(actor);
  if who.role <> 'director' then raise exception 'Only a director can decide'; end if;
  select * into pr from public.proposals where id = p for update;
  if not found then raise exception 'Proposal not found'; end if;
  if pr.owner_id = actor then raise exception 'You cannot approve your own proposal'; end if;
  if pr.status <> 'pending_approval' then raise exception 'Proposal is not awaiting approval'; end if;
  if reviewed_hash is distinct from public.proposal_hash(p) then
    raise exception 'The proposal changed after you opened it. Review it again';
  end if;

  if decision = 'approved' then
    if pr.valid_until < current_date then raise exception 'The validity date has passed'; end if;
    if exists (select 1 from public.flags where proposal_id = p and status = 'open') then
      raise exception 'Resolve or accept every flag before approving';
    end if;
  elsif decision = 'returned' then
    if btrim(coalesce(note, '')) = '' then raise exception 'A comment is required to return'; end if;
  else
    raise exception 'Unknown decision';
  end if;

  insert into public.approvals (proposal_id, director_id, decision, comment, content_hash)
    values (p, actor, decision, note, reviewed_hash);
  update public.proposals
     set status = case when decision = 'approved' then 'approved'
                       else 'changes_requested' end::public.proposal_status
   where id = p;
  insert into public.events (proposal_id, actor_id, action) values (p, actor, decision);
end $$;

create function public.begin_delivery(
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
  if pr.status <> 'approved' then raise exception 'Only an approved proposal can be sent'; end if;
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

create function public.finish_delivery(
  delivery uuid, actor uuid, outcome text, failure text default null
) returns void
language plpgsql set search_path = '' as $$
declare d public.deliveries;
begin
  perform public.require_actor(actor);
  if outcome not in ('sent', 'failed', 'unknown') then raise exception 'Unknown outcome'; end if;
  update public.deliveries set status = outcome, error = failure
   where id = delivery and status in ('sending', 'unknown')
   returning * into d;
  if not found then raise exception 'Delivery is not open'; end if;

  if outcome = 'sent' then
    -- If someone edited while the email was leaving, the proposal stays a draft.
    update public.proposals set status = 'sent'
     where id = d.proposal_id and status = 'approved'
       and public.proposal_hash(id) = d.content_hash;
  end if;
  insert into public.events (proposal_id, actor_id, action, ok, detail)
  values (d.proposal_id, actor, 'delivery_' || outcome, outcome = 'sent',
          case when failure is null then '{}'::jsonb else jsonb_build_object('error', failure) end);
end $$;

---------------------------------------------------------------- permissions

do $$
declare t text;
begin
  foreach t in array array['profiles', 'proposals', 'supporting_materials', 'sections',
    'section_versions', 'flags', 'approvals', 'deliveries', 'events']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

grant usage on all sequences in schema public to service_role;

create policy read_profiles on public.profiles for select to authenticated
  using ((id = auth.uid() and active) or public.is_director());
create policy read_proposals on public.proposals for select to authenticated
  using (public.is_active_user() and (owner_id = auth.uid() or public.is_director()));
create policy read_materials on public.supporting_materials for select to authenticated
  using (public.can_read_proposal(proposal_id));
create policy read_sections on public.sections for select to authenticated
  using (public.can_read_proposal(proposal_id));
create policy read_versions on public.section_versions for select to authenticated
  using (exists (select 1 from public.sections s
                 where s.id = section_id and public.can_read_proposal(s.proposal_id)));
create policy read_flags on public.flags for select to authenticated
  using (public.can_read_proposal(proposal_id));
create policy read_approvals on public.approvals for select to authenticated
  using (public.can_read_proposal(proposal_id));
create policy read_deliveries on public.deliveries for select to authenticated
  using (public.can_read_proposal(proposal_id));
create policy read_events on public.events for select to authenticated
  using (public.can_read_proposal(proposal_id));

-- Functions are executable by everyone unless revoked.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
grant execute on function public.is_active_user(), public.is_director(),
  public.can_read_proposal(uuid) to authenticated;
