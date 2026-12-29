import type { Metadata } from "next";
import { documentTypes } from "@/lib/documents";
import { openLink } from "@/lib/links";
import { blocks, longDate } from "@/lib/snapshot";

// Keep the private link out of search engines and referrer headers.
export const metadata: Metadata = { title: "Koya Talent", robots: { index: false, follow: false }, referrer: "no-referrer" };

const problems = {
  missing: "This link is not valid.",
  revoked: "This link has been withdrawn.",
  expired: "This link has expired.",
};

export default async function ClientPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const link = await openLink(token);

  if (link.state !== "open") {
    return <main className="mx-auto max-w-2xl p-6">{problems[link.state]} Please contact your Koya Talent representative.</main>;
  }
  const doc = link.snapshot;

  return (
    <main className="mx-auto w-full max-w-2xl space-y-6 p-6">
      {link.superseded && (
        <p className="rounded-md border border-amber-500 p-3 text-sm">A newer version of this document has been sent to you.</p>
      )}
      <header>
        <h1 className="text-2xl font-semibold">{documentTypes[doc.doc_type].label} for {doc.company_name}</h1>
        <p className="text-sm opacity-70">
          Prepared for {doc.client_name} by {doc.salesperson_name}, Koya Talent · {longDate(link.issuedOn)}
        </p>
        <a className="text-sm underline" href={`/p/${token}/pdf`}>Download PDF</a>
      </header>
      {blocks(doc).map((block) => (
        <section key={block.title}>
          <h2 className="font-semibold">{block.title}</h2>
          <p className="whitespace-pre-wrap">{block.body}</p>
        </section>
      ))}
    </main>
  );
}
