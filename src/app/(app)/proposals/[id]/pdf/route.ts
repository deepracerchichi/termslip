import { requireUser } from "@/lib/auth";
import { logEvent } from "@/lib/events";
import { today } from "@/lib/intake";
import { pdfResponse, renderPdf } from "@/lib/pdf";
import type { Snapshot } from "@/lib/snapshot";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

// Preview for staff, marked as a draft until approved.
export async function GET(_request: Request, { params }: RouteContext<"/proposals/[id]/pdf">) {
  const user = await requireUser();
  const { id } = await params;
  // Row level security decides whether this user may see the proposal at all.
  const visible = await (await createClient()).from("proposals").select("status").eq("id", id).maybeSingle();
  if (!visible.data) return new Response("Not found", { status: 404 });

  const doc = await createAdminClient().rpc("proposal_document", { p: id });
  if (doc.error) {
    console.error("preview data failed", doc.error.message);
    return new Response("The PDF could not be created. Go back and try again.", { status: 500 });
  }
  const snapshot = doc.data as Snapshot;
  const draft = !["approved", "sent"].includes(visible.data.status);
  try {
    return pdfResponse(await renderPdf(snapshot, { issuedOn: today(), draft }), `preview ${snapshot.company_name}`);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    await logEvent({ proposalId: id, actorId: user.id, action: "pdf_failed", ok: false, detail: { error: message } });
    return new Response("The PDF could not be created. Go back and try again. The details are in History.", { status: 500 });
  }
}
