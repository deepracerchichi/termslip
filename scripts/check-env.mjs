// Checks that every value in .env works. Run with: npm run check:env
// Never prints a secret. Costs nothing: no tokens used and no email sent.
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import nodemailer from "nodemailer";
import pg from "pg";

const REQUIRED = [
  "ANTHROPIC_API_KEY",
  "ANTHROPIC_MODEL",
  "ANTHROPIC_CHECK_MODEL",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  "SUPABASE_SECRET_KEY",
  "SUPABASE_DB_URL",
  "GMAIL_USER",
  "GMAIL_APP_PASSWORD",
  "APP_URL",
  "CRON_SECRET",
];

const env = process.env;
const secrets = REQUIRED.filter((name) => !name.endsWith("MODEL") && name !== "APP_URL")
  .map((name) => env[name])
  .filter(Boolean);

// Error messages from libraries can echo a credential, so strip them.
const redact = (text) => secrets.reduce((out, s) => out.split(s).join("[hidden]"), String(text));

let failed = 0;
async function check(label, run) {
  try {
    const note = await run();
    console.log(`PASS  ${label}${note ? `: ${note}` : ""}`);
  } catch (error) {
    failed += 1;
    console.log(`FAIL  ${label}: ${redact(error.message)}`);
  }
}

await check("All variables present", () => {
  const missing = REQUIRED.filter((name) => !env[name]?.trim());
  if (missing.length) throw new Error(`missing ${missing.join(", ")}`);
});

await check("Claude key and models", async () => {
  const client = new Anthropic();
  for (const id of [env.ANTHROPIC_MODEL, env.ANTHROPIC_CHECK_MODEL]) {
    await client.models.retrieve(id);
  }
  return `${env.ANTHROPIC_MODEL}, ${env.ANTHROPIC_CHECK_MODEL}`;
});

await check("Supabase URL and publishable key; sign-up disabled", async () => {
  const response = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
    headers: { apikey: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const settings = await response.json();
  if (!settings.disable_signup) {
    throw new Error("sign-up is still open: turn off 'Allow new users to sign up'");
  }
});

await check("Supabase secret key", async () => {
  const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  const { error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1 });
  if (error) throw error;
});

await check("Database connection string", async () => {
  // Encrypted, but the server certificate is not verified. Fine for this check only.
  const db = new pg.Client({
    connectionString: env.SUPABASE_DB_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 10_000,
  });
  await db.connect();
  try {
    await db.query("select 1");
  } finally {
    await db.end();
  }
});

await check("Gmail app password", async () => {
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD },
  });
  await transport.verify();
});

await check("App settings", () => {
  new URL(env.APP_URL);
  if ((env.CRON_SECRET ?? "").length < 32) throw new Error("CRON_SECRET is shorter than 32 characters");
});

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exitCode = failed ? 1 : 0;
