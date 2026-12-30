// Sending, failure and the client link, in the running app. Two runs:
//   1. start the app with a wrong GMAIL_APP_PASSWORD, then: npm run check:delivery -- broken
//   2. restart it normally, then:                           npm run check:delivery -- working
// Makes one Claude call and sends real email to the demo accounts.
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { base, check, env, failed, get, jar, submit } from "./app.mjs";

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const signIn = async (who) =>
  jar(await submit("/login", "signin", { email: env[`SEED_${who}_EMAIL`], password: env[`SEED_${who}_PASSWORD`] }));
const sam = await signIn("SALESPERSON");
const boss = await signIn("DIRECTOR");
const state = join(tmpdir(), "termslip-delivery-check.txt");
const post = async (path, form, data, cookie) => (await submit(path, form, data, cookie)).text();
const status = async (id) => (await admin.from("proposals").select("status").eq("id", id).single()).data.status;
const sends = async (id) =>
  (await admin.from("deliveries").select("id, status, error, content_hash").eq("proposal_id", id).order("created_at")).data;

if (process.argv[2] === "broken") {
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  const created = await submit("/proposals/new", "intake", {
    anyway: "yes", doc_type: "quote", client_name: "Kemi Ade", client_email: env.SEED_SALESPERSON_EMAIL,
    company_name: "Harbor Clinic (fictional)", salesperson_name: "Demo Salesperson", date_of_call: day(0),
    valid_until: day(30), client_needs_summary: "Patients book by phone and slots get double booked.",
    project_scope: "An online appointment booking page.", goals_and_objectives: "No double bookings.",
    recommended_services: "Design, build and staff training.", proposed_timeline: "3 weeks",
    currency: "NGN", price_amount: "750000", pricing_notes: "Half on start, half on delivery.", notes: "",
  }, sam);
  const path = created.headers.get("location");
  const id = path.split("/").pop();
  writeFileSync(state, id);
  await post(path, "generate", {}, sam);
  const { data: flags } = await admin.from("flags").select("id").eq("proposal_id", id);
  for (const flag of flags) await post(path, `flag-${flag.id}`, { note: "Confirmed with the client." }, sam);
  await post(path, "submit", {}, sam);
  await post(path, "decide", { decision: "approved", note: "" }, boss);
  check((await status(id)) === "approved", "proposal approved");

  // Keep the Send button from the approved page, edit, then press the old button.
  const stale = await (await get(path, sam)).text();
  const { data: section } = await admin.from("sections").select("id, lock_version").eq("proposal_id", id).limit(1).single();
  await post(path, `section-${section.id}`, { body: "Changed after approval.", version: section.lock_version }, sam);
  const refused = await (await submit(path, "send", {}, sam, sam, stale)).text();
  check(/Only an approved proposal/.test(refused) && (await sends(id)).length === 0, "old Send button after an edit is refused");

  await post(path, "submit", {}, sam);
  await post(path, "decide", { decision: "approved", note: "" }, boss);
  const html = await post(path, "send", {}, sam);
  const [first] = await sends(id);
  check(first?.status === "failed" && /sending the email/.test(first.error), `failed send is recorded: ${first?.error?.slice(0, 90)}`);
  check((await status(id)) === "approved", "failed send is not shown as sent");
  check(/Failed while sending the email/.test(html), "the salesperson sees why it failed");
} else {
  const id = readFileSync(state, "utf8");
  const path = `/proposals/${id}`;
  const stale = await (await get(path, sam)).text();
  await post(path, "send", {}, sam);
  const sent = (await sends(id)).at(-1);
  check(sent.status === "sent" && (await status(id)) === "sent", `retry sends${sent.error ? ` (${sent.error})` : ""}`);
  await submit(path, "send", {}, sam, sam, stale);
  check((await sends(id)).length === 2, "pressing the old button again does not send twice");

  // The real token exists only in the email, so the test swaps in one it knows.
  const token = randomBytes(32).toString("base64url");
  await admin.from("deliveries").update({ token_hash: createHash("sha256").update(token).digest("hex") }).eq("id", sent.id);
  const page = await get(`/p/${token}`);
  const text = await page.text();
  check(page.status === 200 && text.includes("Harbor Clinic") && text.includes("750,000"), "client opens the link without signing in");
  check(!text.includes("Confirmed with the client"), "client page shows no internal notes");
  const pdf = Buffer.from(await (await get(`/p/${token}/pdf`)).arrayBuffer());
  check(pdf.subarray(0, 4).toString() === "%PDF", "client can download the PDF");
  writeFileSync(join(tmpdir(), "termslip-sample.pdf"), pdf);
  console.log(`      PDF saved to ${join(tmpdir(), "termslip-sample.pdf")}`);
  check((await (await get("/p/not-a-real-token")).text()).includes("not valid"), "a guessed link shows nothing");

  await post(path, `revoke-${sent.id}`, {}, sam);
  check((await (await get(`/p/${token}`)).text()).includes("withdrawn"), "a revoked link stops working");
  check((await fetch(`${base}/p/${token}/pdf`)).status === 404, "and so does its PDF");
  // Leave nothing behind in the real lists.
  await admin.from("proposals").delete().eq("id", id);
}
process.exitCode = failed ? 1 : 0;
