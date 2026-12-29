// Database connection for scripts, with the server certificate verified.
import { existsSync, readFileSync } from "node:fs";
import pg from "pg";

export const CERT_PATH = "supabase/prod-ca.crt";

export function databaseClient() {
  if (!existsSync(CERT_PATH)) {
    throw new Error(`${CERT_PATH} is missing: download it from Supabase > Database Settings > SSL`);
  }
  return new pg.Client({
    connectionString: process.env.SUPABASE_DB_URL,
    ssl: { ca: readFileSync(CERT_PATH, "utf8"), rejectUnauthorized: true },
    connectionTimeoutMillis: 10_000,
  });
}
