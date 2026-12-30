// Only a director can manage the team. Adds a throwaway person, removes them, then deletes them.
import { createClient } from "@supabase/supabase-js";
import { base, check, env, failed, get, jar, submit } from "./app.mjs";

const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
const login = async (prefix) => jar(await submit("/login", "signin", { email: env[`${prefix}_EMAIL`], password: env[`${prefix}_PASSWORD`] }));
const director = await login("SEED_DIRECTOR");
const sales = await login("SEED_SALESPERSON");

const [name, domain] = env.GMAIL_USER.split("@");
const email = `${name}+teamcheck${Date.now()}@${domain}`.toLowerCase();
const password = `check-${crypto.randomUUID()}`;
const person = () => admin.from("profiles").select("id, role, active").eq("email", email).maybeSingle();
let id;

try {
  check((await get("/team", sales)).status !== 200 || !(await (await get("/team", sales)).text()).includes("Add someone"), "a salesperson cannot open the team page");
  await submit("/team", "add-person", { full_name: "Sneaky Person", email, role: "director" }, sales, director);
  check(!(await person()).data, "a salesperson replaying the form adds nobody");

  await submit("/team", "add-person", { full_name: "Team Check", email, role: "salesperson" }, director);
  const added = (await person()).data;
  id = added?.id;
  check(added?.role === "salesperson" && added.active, "a director can add a salesperson");

  await admin.auth.admin.updateUserById(id, { password });
  const signIn = () => submit("/login", "signin", { email, password });
  const theirs = jar(await signIn());
  check((await get("/", theirs)).status === 200, "the new person can sign in");

  await submit("/team", `access-${id}`, {}, director);
  check((await person()).data.active === false, "a director can remove access");
  const turnedAway = await get("/", theirs);
  check(turnedAway.status !== 200, "their open session stops working");
  check(turnedAway.headers.get("location")?.includes("/login?removed=1"), "and they are told why");
  check((await (await get("/login?removed=1")).text()).includes("access to TermSlip has been removed"), "the sign-in page says access was removed");
  const retry = await signIn();
  check(!jar(retry).includes("auth-token"), "they cannot sign in again");
  check((await retry.text()).includes("can no longer sign in"), "the refusal is in plain words");

  // Client links: no account needed, so these are open to anyone.
  check((await (await get("/p/not-a-real-link")).text()).includes("This link is not valid"), "a bad client link explains itself");
  check((await get("/p/not-a-real-link/pdf")).headers.get("location")?.endsWith("/p/not-a-real-link"), "its PDF address goes to the same explanation");
} finally {
  if (id) await admin.auth.admin.deleteUser(id);
}
console.log(failed ? `\n${failed} check(s) failed against ${base}` : "\nAll team checks passed");
process.exit(failed ? 1 : 0);
