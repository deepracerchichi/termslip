import { redirect } from "next/navigation";
import { openLink } from "@/lib/links";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export async function GET(_request: Request, { params }: RouteContext<"/p/[token]/pdf">) {
  const { token } = await params;
  const link = await openLink(token);
  // The page explains why: withdrawn, expired or not valid.
  if (link.state !== "open") redirect(`/p/${encodeURIComponent(token)}`);
  try {
    return pdfResponse(await renderPdf(link.snapshot, { issuedOn: link.issuedOn }), link.snapshot.company_name);
  } catch (cause) {
    console.error("client PDF failed", cause instanceof Error ? cause.message : cause);
    return new Response("The PDF could not be created right now. You can still read the document online, or try again shortly.", { status: 500 });
  }
}
