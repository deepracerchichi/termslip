import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { createAdminClient } from "./supabase/admin";
import type { Snapshot } from "./snapshot";

// Only the hash is stored, so reading the database does not give anyone a working link.
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashToken(token) };
}

export async function openLink(token: string) {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("deliveries")
    .select("proposal_id, snapshot, issued_on, expires_at, revoked_at, status, created_at")
    .eq("token_hash", hashToken(token))
    .maybeSingle();
  if (error) throw new Error("The document could not be loaded");
  // A link from a failed send was never delivered, so it does not work.
  if (!data || data.status === "failed") return { state: "missing" as const };
  if (data.revoked_at) return { state: "revoked" as const };
  if (new Date(data.expires_at) < new Date()) return { state: "expired" as const };

  const newer = await admin
    .from("deliveries")
    .select("id", { count: "exact", head: true })
    .eq("proposal_id", data.proposal_id)
    .eq("status", "sent")
    .gt("created_at", data.created_at);
  return {
    state: "open" as const,
    snapshot: data.snapshot as Snapshot,
    issuedOn: data.issued_on as string,
    superseded: (newer.count ?? 0) > 0,
  };
}
