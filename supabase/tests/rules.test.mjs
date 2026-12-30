// Tries to break the workflow rules, in a Postgres that runs inside Node.
// Run with: npm run test:db
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { after, before, test } from "node:test";

const SAM = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const BOSS = "33333333-3333-3333-3333-333333333333";
const P = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

const db = new PGlite();
const read = (file) => readFileSync(file, "utf8");
const one = async (sql, params) => (await db.query(sql, params)).rows[0];
const status = async () => (await one("select status from proposals where id = $1", [P])).status;

const submit = (actor = SAM) => db.query("select submit_proposal($1, $2)", [P, actor]);
const decide = async (actor, decision, { hash, note } = {}) => {
  hash ??= (await one("select proposal_hash($1) as h", [P])).h;
  return db.query("select decide_proposal($1, $2, $3, $4, $5)", [P, actor, decision, hash, note ?? null]);
};
const begin = async (token) =>
  (await one(
    "select begin_delivery($1, $2, $3, current_date, now() + interval '30 days') as id",
    [P, SAM, token],
  )).id;
const finish = (id, outcome, error = null) =>
  db.query("select finish_delivery($1, $2, $3, $4)", [id, SAM, outcome, error]);

// Act as a signed-in user calling the database API directly.
async function asUser(id, run) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec("set role authenticated");
  try {
    return await run();
  } finally {
    await db.exec("set role service_role");
  }
}

before(async () => {
  await db.exec(read("supabase/tests/supabase_stub.sql"));
  for (const file of readdirSync("supabase/migrations").sort()) {
    await db.exec(read(`supabase/migrations/${file}`));
  }
  await db.exec(`
    insert into auth.users values ('${SAM}'), ('${OTHER}'), ('${BOSS}');
    insert into profiles (id, email, full_name, role) values
      ('${SAM}', 'sam@example.com', 'Sam', 'salesperson'),
      ('${OTHER}', 'other@example.com', 'Other', 'salesperson'),
      ('${BOSS}', 'boss@example.com', 'Boss', 'director');
    set role service_role;
    insert into proposals (id, owner_id, client_name, client_email, company_name,
      salesperson_name, date_of_call, client_needs_summary, project_scope,
      currency, price_amount, valid_until)
    values ('${P}', '${SAM}', 'Ada', 'ada@example.com', 'Acme', 'Sam', current_date,
      'Needs', 'Scope', 'NGN', 500000, current_date + 30);`);
});
after(() => db.close());

// These run in order and follow one proposal through its life.
test("an empty proposal cannot be submitted", async () => {
  await assert.rejects(submit(), /Generate the content/);
  await db.query(
    "insert into sections (proposal_id, key, title, position, body) values ($1, 'intro', 'Intro', 1, 'Hello')",
    [P],
  );
});

test("a draft cannot be approved or sent, even by the server", async () => {
  await assert.rejects(db.query("update proposals set status = 'approved'"), /No approval exists/);
  await assert.rejects(begin("t0"), /Only an approved proposal/);
});

test("only the owner submits and only a director decides", async () => {
  await assert.rejects(submit(OTHER), /Only the owner/);
  await submit();
  await assert.rejects(decide(SAM, "approved"), /Only a director/);
});

test("stale reviews and returns without a comment are refused", async () => {
  await assert.rejects(decide(BOSS, "approved", { hash: "stale" }), /changed after you opened it/);
  await assert.rejects(decide(BOSS, "returned"), /comment is required/);
});

test("an open flag blocks approval, and accepting it needs a reason", async () => {
  await db.query("insert into flags (proposal_id, kind, message) values ($1, 'missing', 'No timeline')", [P]);
  await assert.rejects(decide(BOSS, "approved"), /every flag/);
  await assert.rejects(db.query("update flags set status = 'accepted'"), /check constraint/);
  await db.query("update flags set status = 'accepted', resolution_note = 'Agreed', resolved_by = $1", [BOSS]);
  await decide(BOSS, "approved");
  assert.equal(await status(), "approved");
});

test("changing the recipient cancels approval", async () => {
  await db.query("update proposals set client_email = 'else@example.com'");
  assert.equal(await status(), "draft");
});

test("editing a section cancels approval", async () => {
  await submit();
  await decide(BOSS, "approved");
  await db.query("update sections set body = 'Hello!'");
  assert.equal(await status(), "draft");
  await assert.rejects(begin("t1"), /Only an approved proposal/);
});

test("sending: no shortcut, no double send, failure is not 'sent', retry works", async () => {
  await submit();
  await decide(BOSS, "approved");
  await assert.rejects(db.query("update proposals set status = 'sent'"), /No delivery exists/);

  const first = await begin("t2");
  await assert.rejects(begin("t3"), /duplicate key/);
  await finish(first, "failed", "SMTP refused");
  assert.equal(await status(), "approved");

  await finish(await begin("t4"), "sent");
  assert.equal(await status(), "sent");
});

test("a sent document cannot be changed; a withdrawn link can be replaced", async () => {
  await assert.rejects(db.query("update sections set body = 'Revised'"), /sent document cannot be changed/);
  await assert.rejects(db.query("update proposals set company_name = 'Other'"), /sent document cannot be changed/);
  await assert.rejects(begin("t5"), /duplicate key/);
  await db.query("update deliveries set revoked_at = now() where status = 'sent'");
  await finish(await begin("t6"), "sent");
  assert.equal(await status(), "sent");
});

test("the event log cannot be erased", async () => {
  await assert.rejects(db.query("delete from events"), /append-only/);
});

test("a salesperson cannot write, promote themselves or call workflow functions", async () => {
  await asUser(SAM, async () => {
    assert.equal((await db.query("select * from proposals")).rows.length, 1);
    await assert.rejects(db.query("update profiles set role = 'director'"), /permission denied/);
    await assert.rejects(db.query("update proposals set status = 'approved'"), /permission denied/);
    await assert.rejects(
      db.query("select decide_proposal($1, $2, 'approved', 'x')", [P, BOSS]),
      /permission denied/,
    );
  });
});

test("colleagues see nothing, directors see everything", async () => {
  await asUser(OTHER, async () => {
    assert.equal((await db.query("select * from proposals")).rows.length, 0);
    assert.equal((await db.query("select * from sections")).rows.length, 0);
  });
  await asUser(BOSS, async () => {
    assert.equal((await db.query("select * from proposals")).rows.length, 1);
  });
});

test("a visitor who is not signed in sees nothing", async () => {
  await db.exec("set role anon");
  await assert.rejects(db.query("select * from proposals"), /permission denied/);
});

test("a generated draft saves completely or not at all", async () => {
  await db.exec("reset role; set role service_role");
  const id = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  await db.query(
    `insert into proposals (id, owner_id, client_name, client_email, company_name,
       salesperson_name, date_of_call, client_needs_summary, project_scope, valid_until)
     values ($1, $2, 'Bo', 'bo@example.com', 'Bolt', 'Sam', current_date, 'N', 'S', current_date + 30)`,
    [id, SAM],
  );
  const section = (key, body) => ({ key, title: key, position: 1, body, material_ids: [] });
  const save = (actor, sections) =>
    db.query("select save_generation($1, $2, $3, '[]', 'm', 'v1', '{}')", [id, actor, JSON.stringify(sections)]);
  const count = async () => (await one("select count(*)::int as n from sections where proposal_id = $1", [id])).n;

  await assert.rejects(save(OTHER, [section("a", "x")]), /Only the owner/);
  await assert.rejects(save(SAM, [section("a", "x"), section("b", null)]), /null value/);
  assert.equal(await count(), 0);
  await save(SAM, [section("a", "x")]);
  await assert.rejects(save(SAM, [section("c", "y")]), /already has content/);
  assert.equal(await count(), 1);
});

test("edits are owner-only and stale saves are refused; flags need a note", async () => {
  await db.exec("reset role; set role service_role");
  const id = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb";
  const section = await one("select id, lock_version from sections where proposal_id = $1", [id]);
  const save = (actor, body, version) =>
    db.query("select save_section($1, $2, $3, $4)", [section.id, actor, body, version]);

  await assert.rejects(save(BOSS, "x2", 1), /Only the owner/);
  await assert.rejects(save(SAM, "  ", 1), /cannot be empty/);
  await save(SAM, "x2", section.lock_version);
  await assert.rejects(save(SAM, "x3", section.lock_version), /changed after you opened it/);

  await db.query("insert into flags (proposal_id, kind, message) values ($1, 'missing', 'A'), ($1, 'missing', 'B')", [id]);
  const [a, b] = (await db.query("select id from flags where proposal_id = $1 order by message", [id])).rows;
  const close = (flag, actor, note) => db.query("select close_flag($1, $2, $3)", [flag, actor, note]);
  await assert.rejects(close(a.id, OTHER, "n"), /Not allowed/);
  await assert.rejects(close(a.id, SAM, " "), /note/);
  await close(a.id, SAM, "added it");
  await close(b.id, BOSS, "fine to send");
  const statuses = (await db.query("select status from flags where proposal_id = $1 order by message", [id])).rows;
  assert.deepEqual(statuses.map((f) => f.status), ["resolved", "accepted"]);
});

test("a draft written without AI is marked human and cannot be submitted unfinished", async () => {
  await db.exec("reset role; set role service_role");
  const id = "cccccccc-cccc-cccc-cccc-cccccccccccc";
  await db.query(
    `insert into proposals (id, owner_id, client_name, client_email, company_name,
       salesperson_name, date_of_call, client_needs_summary, project_scope, valid_until)
     values ($1, $2, 'Cy', 'cy@example.com', 'Cove', 'Sam', current_date, 'N', 'S', current_date + 30)`,
    [id, SAM],
  );
  const sections = [{ key: "a", title: "A", position: 1, body: "[TO COMPLETE: approach]", material_ids: [] }];
  await db.query("select save_generation($1, $2, $3, '[]', null, null, '{}')", [id, SAM, JSON.stringify(sections)]);
  const version = await one(
    "select v.source from section_versions v join sections s on s.id = v.section_id where s.proposal_id = $1",
    [id],
  );
  assert.equal(version.source, "human");
  await assert.rejects(db.query("select submit_proposal($1, $2)", [id, SAM]), /TO COMPLETE/);
});

test("nothing changes while a document waits for approval", async () => {
  await db.exec("reset role; set role service_role");
  const id = "dddddddd-dddd-dddd-dddd-dddddddddddd";
  await db.exec(`
    insert into proposals (id, owner_id, client_name, client_email, company_name,
      salesperson_name, date_of_call, client_needs_summary, project_scope, valid_until)
    values ('${id}', '${SAM}', 'Di', 'di@example.com', 'Dune', 'Sam', current_date, 'N', 'S', current_date + 30);
    insert into sections (proposal_id, key, title, position, body) values ('${id}', 'a', 'A', 1, 'Text');
    insert into flags (proposal_id, kind, message) values ('${id}', 'missing', 'Gap');`);
  await db.query("select submit_proposal($1, $2)", [id, SAM]);
  const section = await one("select id, lock_version from sections where proposal_id = $1", [id]);
  const flag = await one("select id from flags where proposal_id = $1", [id]);

  await assert.rejects(db.query("select save_section($1, $2, 'New', $3)", [section.id, SAM, section.lock_version]), /locked/);
  await assert.rejects(db.query("update proposals set company_name = 'Other' where id = $1", [id]), /locked/);
  await assert.rejects(db.query("delete from sections where proposal_id = $1", [id]), /locked/);
  await assert.rejects(db.query("select close_flag($1, $2, 'done')", [flag.id, SAM]), /locked/);
  await db.query("select close_flag($1, $2, 'fine')", [flag.id, BOSS]);
  assert.equal((await one("select status from proposals where id = $1", [id])).status, "pending_approval");
});

const Q = "cccccccc-9999-4999-8999-cccccccccccc";
const sectionRow = (key) => one("select * from sections where proposal_id = $1 and key = $2", [Q, key]);

test("rewriting one section leaves the others untouched and refuses stale text", async () => {
  await db.exec(`
    insert into proposals (id, owner_id, client_name, client_email, company_name,
      salesperson_name, date_of_call, client_needs_summary, project_scope, valid_until)
    values ('${Q}', '${SAM}', 'Ada', 'ada@example.com', 'Beta', 'Sam', current_date, 'Needs', 'Scope', current_date + 30);
    insert into sections (proposal_id, key, title, position, body) values
      ('${Q}', 'introduction', 'Introduction', 1, 'Old intro'), ('${Q}', 'scope', 'Scope', 2, 'Keep me');`);
  const intro = await sectionRow("introduction");
  const rewrite = (actor) => db.query(
    "select regenerate_section($1, $2, 'New intro', '{}', '[]', $3, 'model', 'v', '{}')",
    [intro.id, actor, intro.lock_version]);

  await assert.rejects(rewrite(OTHER), /Only the owner/);
  await rewrite(SAM);
  assert.equal((await sectionRow("introduction")).body, "New intro");
  assert.equal((await sectionRow("scope")).body, "Keep me");
  await assert.rejects(rewrite(SAM), /changed after you opened it/);
});

test("if the log cannot be written, the step is not recorded as done", async () => {
  await db.exec(`
    reset role;
    create function break_log() returns trigger language plpgsql as $$ begin raise exception 'log unavailable'; end $$;
    create trigger broken before insert on public.events for each row execute function break_log();
    set role service_role;`);
  await assert.rejects(db.query("select submit_proposal($1, $2)", [Q, SAM]), /log unavailable/);
  assert.equal((await one("select status from proposals where id = $1", [Q])).status, "draft");
  await db.exec("reset role; drop trigger broken on public.events; set role service_role;");
});

test("only an untouched draft can be deleted; others are archived and kept", async () => {
  await assert.rejects(db.query("select delete_draft($1, $2)", [P, SAM]), /only be archived/);
  await assert.rejects(db.query("select set_archived($1, $2, true)", [P, OTHER]), /Only the owner or a director/);
  const before = await status();
  await db.query("select set_archived($1, $2, true)", [P, SAM]);
  assert.equal(await status(), before);
  await db.query("select set_archived($1, $2, false)", [P, BOSS]);

  await assert.rejects(db.query("select delete_draft($1, $2)", [Q, OTHER]), /Only the owner/);
  await db.query("select delete_draft($1, $2)", [Q, SAM]);
  assert.equal(await one("select id from proposals where id = $1", [Q]), undefined);
  assert.ok(await one("select 1 from events where proposal_id = $1 and action = 'deleted'", [Q]));
});
