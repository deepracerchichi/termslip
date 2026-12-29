import "server-only";
import { createAdminClient } from "./supabase/admin";

type Entry = { proposalId: string; actorId: string; action: string; ok?: boolean; detail?: object };

// A logging failure must be visible, but must not undo the work it describes.
export async function logEvent({ proposalId, actorId, action, ok = true, detail = {} }: Entry) {
  const { error } = await createAdminClient()
    .from("events")
    .insert({ proposal_id: proposalId, actor_id: actorId, action, ok, detail });
  if (error) console.error("event log failed", { proposalId, action, error: error.message });
}
