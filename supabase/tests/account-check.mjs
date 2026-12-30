// Password reset and drafting without AI, in the running app. No AI call. Sends one
// reset email, and puts the demo password back afterwards.
import { createClient } from "@supabase/supabase-js";
import { check, env, failed, get, jar, submit } from "./app.mjs";

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const email = env.SEED_SALESPERSON_EMAIL.trim().toLowerCase();
const original = env.SEED_SALESPERSON_PASSWORD;
const login = async (password) => jar(await submit("/login", "signin", { email, password }));
const text = async (path, form, data, cookie = "") => (await submit(path, form, data, cookie)).text();

check((await get("/forgot")).status === 200, "reset page is public");
const known = await text("/forgot", "forgot", { email });
const unknown = await text("/forgot", "forgot", { email: "nobody@example.com" });
check(known.includes("on its way") && unknown.includes("on its way"), "same answer for known and unknown emails");

// The reset email is sent after the reply, and it creates its own token. Let it finish
// first, or it would replace the one made below.
await new Promise((resolve) => setTimeout(resolve, 15_000));
const { data: link } = await admin.auth.admin.generateLink({ type: "recovery", email });
const code = link.properties.hashed_token;
const path = `/reset?code=${code}`;
const temporary = `Temporary-${Date.now()}-password`;
try {
  check((await text(path, "reset", { code, password: "short", confirm: "short" })).includes("at least 12"), "a short password is refused");
  const done = await submit(path, "reset", { code, password: temporary, confirm: temporary });
  check(done.headers.get("location")?.includes("/login?reset=1"), "password is changed");
  check((await login(temporary)) !== "", "the new password signs in");
  check((await text(path, "reset", { code, password: `${temporary}x`, confirm: `${temporary}x` })).includes("expired or was already used"), "the link works only once");
} finally {
  await admin.auth.admin.updateUserById(link.user.id, { password: original });
}
const sam = await login(original);
check(sam !== "", "demo password restored");

const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const created = await submit("/proposals/new", "intake", {
  anyway: "yes", doc_type: "proposal", client_name: "Ife Cole", client_email: email, company_name: "Palm Works (fictional)",
  salesperson_name: "Demo Salesperson", date_of_call: day(0), valid_until: day(30),
  client_needs_summary: "Stock counts are done on paper.", project_scope: "A stock tracking app.",
  goals_and_objectives: "", recommended_services: "App build; staff training", proposed_timeline: "4 weeks",
  currency: "NGN", price_amount: "900000", pricing_notes: "", notes: "INTERNAL: margin 40%",
}, sam);
const page = created.headers.get("location");
const id = page.split("/").pop();
await text(page, "manual", {}, sam);
const read = async () => (await admin.from("proposals").select("status, sections(id, key, body, lock_version)").eq("id", id).single()).data;
let p = await read();
const all = p.sections.map((s) => s.body).join("\n");
check(p.sections.length === 4 && all.includes("- staff training") && !all.includes("margin"), "a draft is built from the form without AI");
check((await text(page, "submit", {}, sam)).includes("TO COMPLETE") && (await read()).status === "draft", "unfinished parts block submission");
const approach = p.sections.find((s) => s.key === "approach");
await text(page, `section-${approach.id}`, { body: "We build in two stages.", version: approach.lock_version }, sam);
await text(page, "submit", {}, sam);
check((await read()).status === "pending_approval", "once finished it goes to approval");
// Leave nothing behind in the real lists.
await admin.from("proposals").delete().eq("id", id);
process.exitCode = failed ? 1 : 0;
