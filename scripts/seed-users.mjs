// Creates the two demo accounts. Running it again resets their passwords and roles.
import { createClient } from "@supabase/supabase-js";

const env = process.env;
const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

const accounts = [
  { prefix: "SEED_SALESPERSON", role: "salesperson", full_name: "Demo Salesperson" },
  { prefix: "SEED_DIRECTOR", role: "director", full_name: "Demo Sales Director" },
];

const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
if (listError) throw listError;

for (const { prefix, role, full_name: fallback } of accounts) {
  const full_name = env[`${prefix}_NAME`]?.trim() || fallback;
  const email = env[`${prefix}_EMAIL`]?.trim().toLowerCase();
  const password = env[`${prefix}_PASSWORD`];
  if (!email || !password || password.length < 12) {
    throw new Error(`Set ${prefix}_EMAIL and a ${prefix}_PASSWORD of 12+ characters in .env`);
  }

  const existing = list.users.find((user) => user.email === email);
  const { data, error } = existing
    ? await admin.auth.admin.updateUserById(existing.id, { password })
    : await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;

  const { error: profileError } = await admin
    .from("profiles")
    .upsert({ id: data.user.id, email, full_name, role, active: true });
  if (profileError) throw profileError;
  console.log(`${existing ? "updated" : "created"} ${role} account`);
}
