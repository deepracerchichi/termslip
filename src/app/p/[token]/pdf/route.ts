import { openLink } from "@/lib/links";
import { pdfResponse, renderPdf } from "@/lib/pdf";

export async function GET(_request: Request, { params }: RouteContext<"/p/[token]/pdf">) {
  const link = await openLink((await params).token);
  if (link.state !== "open") return new Response("This link is not available", { status: 404 });
  return pdfResponse(await renderPdf(link.snapshot, { issuedOn: link.issuedOn }), link.snapshot.company_name);
}
