"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type Notice = { id: number; proposalId: string; text: string; at: string };

const wording: Record<string, string> = {
  submitted: "is waiting for your approval",
  approved: "was approved",
  returned: "was returned for changes",
  delivery_sent: "was sent to the client",
};

// Built from the activity log, so there is nothing extra to store or keep in step.
// Row level security already limits a salesperson to their own proposals.
export async function loadNotices(): Promise<Notice[]> {
  const user = await requireUser();
  const supabase = await createClient();
  const log = await supabase
    .from("events")
    .select("id, proposal_id, action, created_at")
    .in("action", user.role === "director" ? ["submitted"] : ["approved", "returned", "delivery_sent"])
    .neq("actor_id", user.id)
    .gte("created_at", new Date(Date.now() - 30 * 86_400_000).toISOString())
    .order("id", { ascending: false })
    .limit(20);
  if (log.error) throw new Error(`Could not load notifications: ${log.error.message}`);

  const ids = [...new Set(log.data.map((e) => e.proposal_id))];
  const proposals = await supabase.from("proposals").select("id, company_name").in("id", ids);
  if (proposals.error) throw new Error(`Could not load notifications: ${proposals.error.message}`);
  const company = new Map(proposals.data.map((p) => [p.id, p.company_name]));

  // A deleted proposal stays in the log but has nowhere to link to.
  return log.data
    .filter((e) => company.has(e.proposal_id))
    .map((e) => ({ id: e.id, proposalId: e.proposal_id, text: `${company.get(e.proposal_id)} ${wording[e.action]}`, at: e.created_at }));
}
