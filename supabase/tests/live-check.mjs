// Read-only check of permissions on the real project. Run: node --env-file=.env supabase/tests/live-check.mjs
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const client = () =>
  createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false },
  });
let failed = 0;
const check = (ok, label) => {
  if (!ok) failed += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
};

const visitor = await client().from("proposals").select("id");
check(visitor.error?.code === "42501", "visitor cannot read proposals");

for (const [prefix, role] of [["SEED_SALESPERSON", "salesperson"], ["SEED_DIRECTOR", "director"]]) {
  const user = client();
  const login = await user.auth.signInWithPassword({
    email: env[`${prefix}_EMAIL`].trim().toLowerCase(),
    password: env[`${prefix}_PASSWORD`],
  });
  check(!login.error, `${role} can sign in`);
  if (login.error) continue;

  const own = await user.from("profiles").select("role").eq("id", login.data.user.id).single();
  check(own.data?.role === role, `${role} has the ${role} role`);
  const promote = await user.from("profiles").update({ role: "director" }).eq("id", login.data.user.id);
  check(promote.error?.code === "42501", `${role} cannot edit roles`);
  const call = await user.rpc("submit_proposal", {
    p: "00000000-0000-0000-0000-000000000000",
    actor: login.data.user.id,
  });
  check(call.error?.code === "42501", `${role} cannot call workflow functions directly`);
  await user.auth.signOut();
}
process.exitCode = failed ? 1 : 0;
