// Applies new files in supabase/migrations, each in its own transaction.
import { readdirSync, readFileSync } from "node:fs";
import { databaseClient } from "./db.mjs";

const DIR = "supabase/migrations";
const db = databaseClient();
await db.connect();
try {
  await db.query(`
    create table if not exists public.schema_migrations (
      name text primary key, applied_at timestamptz not null default now());
    alter table public.schema_migrations enable row level security;
    revoke all on public.schema_migrations from anon, authenticated;`);
  const done = new Set(
    (await db.query("select name from public.schema_migrations")).rows.map((row) => row.name),
  );

  for (const name of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) {
    if (done.has(name)) continue;
    try {
      await db.query("begin");
      await db.query(readFileSync(`${DIR}/${name}`, "utf8"));
      await db.query("insert into public.schema_migrations (name) values ($1)", [name]);
      await db.query("commit");
      console.log(`applied ${name}`);
    } catch (error) {
      await db.query("rollback");
      throw new Error(`${name} failed, nothing from it was applied: ${error.message}`);
    }
  }
  console.log("Database is up to date");
} finally {
  await db.end();
}
