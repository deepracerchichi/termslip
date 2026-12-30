"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { documentTypes } from "@/lib/documents";
import { sendMail, sendOutcome } from "@/lib/email";
import { dbMessage, explainSend } from "@/lib/errors";
import { logEvent } from "@/lib/events";
import { today } from "@/lib/intake";
import { newToken } from "@/lib/links";
import { renderPdf } from "@/lib/pdf";
import type { Snapshot } from "@/lib/snapshot";
import { reference } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";
import type { ActionState } from "./actions";

const DAILY_SENDS = 20;
const LINK_DAYS = 30;

export async function send(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const admin = createAdminClient();

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const used = await admin.from("events").select("id", { count: "exact", head: true })
    .eq("actor_id", user.id).eq("action", "delivery_started").gte("created_at", since);
  if (used.error) return { error: "Could not check your daily limit. Nothing was sent." };
  if ((used.count ?? 0) >= DAILY_SENDS) return { error: "Daily sending limit reached." };

  // The database checks the approval and freezes the document in one step.
  const { token, hash } = newToken();
  const started = await admin.rpc("begin_delivery", {
    p: proposalId,
    actor: user.id,
    new_token_hash: hash,
    issue_date: today(),
    link_expires: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(),
  });
  if (started.error) {
    const duplicate = started.error.code === "23505";
    const error = duplicate
      ? "This version has already been sent, or a send is in progress."
      : dbMessage(started.error, "The document could not be prepared, so nothing was sent. Please try again.");
    await logEvent({ proposalId, actorId: user.id, action: "delivery_refused", ok: false, detail: { error, technical: started.error.message } });
    revalidatePath(`/proposals/${proposalId}`);
    return { error };
  }
  const delivery = started.data as string;

  let outcome: "sent" | "failed" | "unknown" = "sent";
  let failure: string | null = null;
  let step = "loading the approved copy";
  try {
    const row = await admin.from("deliveries").select("snapshot, issued_on, recipient").eq("id", delivery).single();
    if (row.error) throw new Error(row.error.message);
    const doc = row.data.snapshot as Snapshot;

    step = "creating the PDF";
    const pdf = await renderPdf(doc, { issuedOn: row.data.issued_on });

    step = "sending the email";
    const label = documentTypes[doc.doc_type].label;
    await sendMail({
      to: row.data.recipient,
      replyTo: user.email,
      // The same reference the team sees, so a client's question can be traced.
      subject: `${label} for ${doc.company_name} (ref ${reference(proposalId)})`,
      action: { label: `View your ${label.toLowerCase()}`, url: `${process.env.APP_URL}/p/${token}` },
      facts: [["Document", label], ["Prepared for", doc.company_name], ["Prepared by", doc.salesperson_name], ["Link open for", `${LINK_DAYS} days`]],
      text: [
        `Hi ${doc.client_name},`,
        "Thanks again for taking the time to speak with us. Based on our conversation, we have put together a customised document for your review.",
        `You can view it here: ${process.env.APP_URL}/p/${token}`,
        "It outlines the project scope, timeline, pricing details and recommended approach. A PDF copy is attached.",
        "If you have any questions or would like to make adjustments, feel free to reach out. We are happy to iterate with you.",
        "Looking forward to hearing your thoughts.",
        `Best regards,\n${doc.salesperson_name}\nKoya Talent`,
      ].join("\n\n"),
      attachments: [{ filename: `${label} - ${doc.company_name}.pdf`, content: pdf }],
    });
  } catch (cause) {
    outcome = step === "sending the email" ? sendOutcome(cause) : "failed";
    failure = `Failed while ${step}: ${cause instanceof Error ? cause.message : String(cause)}`;
  }

  // Recording the result matters most after a real send, so try more than once.
  let recorded = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const result = await admin.rpc("finish_delivery", { delivery, actor: user.id, outcome, failure });
    recorded = result.error?.message ?? "";
    if (!recorded) break;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  revalidatePath(`/proposals/${proposalId}`);
  if (recorded) {
    console.error("delivery result not recorded", { delivery, outcome, error: recorded });
    return { error: `The result of this send (${outcome}) could not be saved. Check the client's inbox before doing anything else.` };
  }
  if (outcome === "unknown") return { error: "We could not confirm that the email arrived. Check the client's inbox before sending again." };
  return { error: failure ? explainSend(failure) : "" };
}

/** For a send whose result is not known: a person checks the inbox and says what happened. */
export async function settleDelivery(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const admin = createAdminClient();
  const row = await admin.from("deliveries")
    .select("id, proposals!inner(owner_id)").eq("id", String(form.get("deliveryId"))).eq("proposal_id", proposalId)
    .maybeSingle<{ id: string; proposals: { owner_id: string } }>();
  if (!row.data || (row.data.proposals.owner_id !== user.id && user.role !== "director")) return { error: "Not allowed." };

  const arrived = form.get("arrived") === "yes";
  const { error } = await admin.rpc("finish_delivery", {
    delivery: row.data.id,
    actor: user.id,
    outcome: arrived ? "sent" : "failed",
    failure: arrived ? null : "Checked by a person: the email did not arrive",
  });
  revalidatePath(`/proposals/${proposalId}`);
  return { error: error ? dbMessage(error, "Your answer was not saved. Please try again.") : "" };
}

export async function revokeLink(_state: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const admin = createAdminClient();
  const proposal = await admin.from("proposals").select("owner_id").eq("id", proposalId).maybeSingle();
  if (!proposal.data || (proposal.data.owner_id !== user.id && user.role !== "director")) return { error: "Not allowed." };

  const { error } = await admin.from("deliveries").update({ revoked_at: new Date().toISOString() })
    .eq("id", String(form.get("deliveryId"))).eq("proposal_id", proposalId);
  if (error) return { error: "The link was not revoked and still works. Please try again." };
  await logEvent({ proposalId, actorId: user.id, action: "link_revoked" });
  revalidatePath(`/proposals/${proposalId}`);
  return { error: "" };
}
