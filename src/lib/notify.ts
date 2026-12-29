import "server-only";
import { sendMail } from "./email";
import { logEvent } from "./events";
import { createAdminClient } from "./supabase/admin";

// Internal notices. A failure is logged and shown in history, but never blocks the action.
export async function notify(proposalId: string, actorId: string, about: "submitted" | "approved" | "returned", note?: string) {
  try {
    const admin = createAdminClient();
    const proposal = await admin.from("proposals").select("company_name, owner_id").eq("id", proposalId).single();
    if (proposal.error) throw new Error(proposal.error.message);

    const people = admin.from("profiles").select("email").eq("active", true);
    const found = await (about === "submitted"
      ? people.eq("role", "director")
      : people.eq("id", proposal.data.owner_id));
    if (found.error) throw new Error(found.error.message);

    const company = proposal.data.company_name;
    const subject = {
      submitted: `Waiting for your approval: ${company}`,
      approved: `Approved: ${company}`,
      returned: `Changes requested: ${company}`,
    }[about];
    const lines = [subject, note ? `\nComment: ${note}` : "", `\n${process.env.APP_URL}/proposals/${proposalId}`];
    await sendMail({ to: found.data.map((p) => p.email), subject, text: lines.join("\n") });
    await logEvent({ proposalId, actorId, action: "notification_sent", detail: { about } });
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await logEvent({ proposalId, actorId, action: "notification_failed", ok: false, detail: { about, error } });
  }
}
