// Walks one proposal through approval in the running app. Makes one Claude call and
// sends notification emails to the two demo accounts. Run: npm run check:approval
import { createClient } from "@supabase/supabase-js";
import { check, env, failed, get, jar, submit } from "./app.mjs";

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});
const signIn = async (who) =>
  jar(await submit("/login", "signin", { email: env[`SEED_${who}_EMAIL`], password: env[`SEED_${who}_PASSWORD`] }));
const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const sam = await signIn("SALESPERSON");
const boss = await signIn("DIRECTOR");

const fields = {
  anyway: "yes", doc_type: "quote", client_name: "Kemi Ade", client_email: env.SEED_SALESPERSON_EMAIL,
  company_name: "Lumen Studio (fictional)", salesperson_name: "Demo Salesperson", date_of_call: day(0),
  valid_until: day(30), client_needs_summary: "They need a booking page.",
  project_scope: "A one-page booking form with email confirmation.", goals_and_objectives: "Fewer phone bookings.",
  recommended_services: "Design and build.", proposed_timeline: "", currency: "NGN", price_amount: "",
  pricing_notes: "", notes: "",
};
const created = await submit("/proposals/new", "intake", fields, sam);
const path = created.headers.get("location");
const id = path.split("/").pop();
const post = async (form, data, cookie, viewer) => (await submit(path, form, data, cookie, viewer)).text();
const row = async () => (await admin.from("proposals").select("status, sections(id, lock_version), flags(id, status, message)").eq("id", id).single()).data;

await post("generate", {}, sam);
let p = await row();
check(p.sections.length === 2, "quote is generated");
await post("submit", {}, sam);
check((await row()).status === "pending_approval", "owner submits");

const locked = (await row()).sections[0];
await submit(`${path}/edit`, "intake", { ...fields, company_name: "Changed" }, sam).catch(() => {});
const still = (await admin.from("proposals").select("company_name").eq("id", id).single()).data;
check(still.company_name === fields.company_name && !(await (await get(path, sam)).text()).includes(`data-form="section-${locked.id}"`), "nothing can be edited while it waits");

await post("decide", { decision: "approved" }, sam, boss);
check((await row()).status === "pending_approval", "salesperson replaying the director's approve form is refused");

let html = await post("decide", { decision: "approved", note: "" }, boss);
check(/every flag/i.test(html) && (await row()).status === "pending_approval", "open flags block approval");

await post("decide", { decision: "returned", note: "Add the price." }, boss);
check((await row()).status === "changes_requested", "director returns it with a comment");
check((await (await get(path, sam)).text()).includes("Add the price."), "salesperson sees the comment");

await submit(`${path}/edit`, "intake", { ...fields, price_amount: "350,000", proposed_timeline: "2 weeks" }, sam);
p = await row();
check(!p.flags.some((f) => /No price|No timeline/.test(f.message)), "filling in price and timeline clears those flags");

for (const flag of p.flags.filter((f) => f.status === "open")) {
  await post(`flag-${flag.id}`, { note: "Confirmed with the client." }, sam);
}
check((await row()).flags.every((f) => f.status !== "open"), "owner resolves the remaining flags");

await post("submit", {}, sam);
await post("decide", { decision: "approved", note: "" }, boss);
check((await row()).status === "approved", "director approves");

const section = (await row()).sections[0];
await post(`section-${section.id}`, { body: "Edited after approval.", version: section.lock_version }, sam);
check((await row()).status === "draft", "editing after approval cancels it");

const notices = (await admin.from("events").select("action, detail").eq("proposal_id", id).like("action", "notification_%")).data;
const broken = notices.filter((n) => n.action === "notification_failed");
check(notices.length === 4 && !broken.length, `four notification emails sent${broken.length ? ` (${broken[0].detail.error})` : ""}`);
// Leave nothing behind in the real lists.
await admin.from("proposals").delete().eq("id", id);
process.exitCode = failed ? 1 : 0;
