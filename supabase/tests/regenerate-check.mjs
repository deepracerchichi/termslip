// PRD test 4 against the running app. Uses a little API credit.
import { createClient } from "@supabase/supabase-js";
import { base, check, env, failed, jar, submit } from "./app.mjs";

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const login = async (prefix) => jar(await submit("/login", "signin", { email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] }));
const sales = await login("SEED_SALESPERSON");

const created = await submit("/proposals/new", "intake", {
  anyway: "yes", doc_type: "quote", client_name: "Test Client", client_email: env.SEED_SALESPERSON_EMAIL,
  company_name: "Rewrite Check (fictional)", salesperson_name: "Demo Salesperson",
  date_of_call: new Date().toISOString().slice(0, 10), valid_until: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
  client_needs_summary: "They need online booking.", project_scope: "A one-page booking form.",
  currency: "NGN", price_amount: "100000", drafter: "claude",
  goals_and_objectives: "", recommended_services: "", proposed_timeline: "", pricing_notes: "",
}, sales);
const path = created.headers.get("location");
if (!path) console.log(created.status, (await created.text()).match(/role="alert"[\s\S]{0,400}/g)?.join(" ").replace(/<[^>]+>/g, " ").slice(0, 600));
const id = path?.split("/").pop();
const read = async () => (await admin.from("sections").select("id, key, body").eq("proposal_id", id).order("position")).data;

const before = await read();
check(before?.length > 1, "choosing Claude on the form writes the draft");
const target = before[0];
await submit(path, `regenerate-${target.id}`, { instruction: "Make it one short sentence." }, sales);
const after = await read();
check(after[0].body !== target.body, "the chosen section was rewritten");
check(after.slice(1).every((s, i) => s.body === before[i + 1].body), "every other section is unchanged");
const log = await admin.from("events").select("id").eq("proposal_id", id).eq("action", "section_regenerated");
check(log.data?.length === 1, "the rewrite is in the history");

console.log(failed ? `\n${failed} check(s) failed against ${base}` : "\nAll rewrite checks passed");
process.exit(failed ? 1 : 0);
