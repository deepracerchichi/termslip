import "server-only";
import { sendMail } from "./email";
import { logEvent } from "./events";
import { createAdminClient } from "./supabase/admin";

// Internal notices. A failure is logged and shown in history, but never blocks the action.
export async function notify(proposalId: string, actorId: string, about: "submitted" | "approved" | "returned", note?: string) {
  try {
    const admin = createAdminClient();
    const proposal = await admin.from("proposals").select("company_name, owner_id, salesperson_name").eq("id", proposalId).single();
    if (proposal.error) throw new Error(proposal.error.message);

    const people = admin.from("profiles").select("email, full_name").eq("active", true);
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
    const writer = proposal.data.salesperson_name;
    const message = {
      submitted: `${writer} has finished the proposal for ${company} and it is ready for your review. It will not reach the client until you approve it.`,
      approved: `Good news: the proposal for ${company} has been approved. You can send it to the client whenever you are ready.`,
      returned: `The proposal for ${company} has come back with a few changes to make before it can be approved.`,
    }[about];
    const action = { submitted: "Review it here", approved: "Send it from here", returned: "Make the changes here" }[about];
    // One email each, so everyone is greeted by name.
    for (const person of found.data) {
      const text = [
        `Hi ${person.full_name},`,
        message,
        note ? `The comment left with it:\n"${note}"` : "",
        `${action}: ${process.env.APP_URL}/proposals/${proposalId}`,
        "Best regards,\nKoyaSlip, for Koya Talent",
      ].filter(Boolean).join("\n\n");
      await sendMail({
        to: person.email,
        subject: `${subject} (ref ${proposalId.slice(0, 6).toUpperCase()})`,
        text,
        action: { label: action.replace(" here", ""), url: `${process.env.APP_URL}/proposals/${proposalId}` },
      });
    }
    await logEvent({ proposalId, actorId, action: "notification_sent", detail: { about } });
  } catch (cause) {
    const error = cause instanceof Error ? cause.message : String(cause);
    await logEvent({ proposalId, actorId, action: "notification_failed", ok: false, detail: { about, error } });
  }
}
