import type { Metadata } from "next";
import { documentTypes } from "@/lib/documents";
import { openLink } from "@/lib/links";
import { formatMoney } from "@/lib/money";
import { longDate } from "@/lib/snapshot";

// Keep the private link out of search engines and referrer headers.
export const metadata: Metadata = { title: "Koya Talent", robots: { index: false, follow: false }, referrer: "no-referrer" };

const problems = {
  missing: ["This link is not valid", "Check that you opened the whole link from our email. If it still does not work, please contact your Koya Talent representative."],
  revoked: ["This link has been withdrawn", "Koya Talent has closed it, so the document can no longer be viewed here. Check your inbox for a newer copy, or contact your Koya Talent representative."],
  expired: ["This link has expired", "Links stay open for 30 days. Please ask your Koya Talent representative to send you a new one."],
};

const Brand = () => (
  <p className="font-display text-xl font-medium">Koya <span className="text-[#f7e200]">Talent</span></p>
);

// Lines starting "- " are a list; blank lines separate paragraphs.
const Body = ({ text }: { text: string }) => (
  <div className="space-y-2 leading-relaxed">
    {text.split("\n").filter((line) => line.trim()).map((line, i) =>
      line.startsWith("- ") ? (
        <p key={i} className="flex gap-3"><span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 bg-[#1b1512]" />{line.slice(2)}</p>
      ) : (
        <p key={i}>{line}</p>
      ),
    )}
  </div>
);

// What the client sees. A document, so it looks the same whatever theme their device uses.
export default async function ClientPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  const link = await openLink(token);

  if (link.state !== "open") {
    return (
      <main className="always-light grid min-h-screen flex-1 place-items-center p-6">
        <div className="max-w-md overflow-hidden rounded-2xl bg-surface text-center shadow-xl">
          <div className="bg-[#1b1512] px-8 py-5 text-white"><Brand /></div>
          <div className="px-8 py-10">
            <h1 className="font-display text-2xl font-medium">{problems[link.state][0]}</h1>
            <p className="mt-3">{problems[link.state][1]}</p>
          </div>
        </div>
      </main>
    );
  }
  const doc = link.snapshot;
  const label = documentTypes[doc.doc_type].label;
  const price = doc.price_amount === null ? "To be confirmed" : formatMoney(Number(doc.price_amount), doc.currency ?? "NGN");
  const facts = [
    ["Prepared by", doc.salesperson_name],
    ["Issued", longDate(link.issuedOn)],
    ["Valid until", longDate(doc.valid_until)],
    ["Timeline", doc.proposed_timeline ?? "To be confirmed"],
  ];

  return (
    <main className="always-light min-h-screen flex-1 pb-16">
      <header className="bg-[#1b1512] px-6 pb-28 pt-8 text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <Brand />
          <a className="rounded-lg bg-[#f7e200] px-5 py-2.5 text-ink text-sm font-medium uppercase tracking-wide hover:bg-[#ffee4d]" href={`/p/${token}/pdf`}>Download PDF</a>
        </div>
      </header>
      <article className="mx-auto -mt-20 max-w-3xl px-4">
        {link.superseded && (
          <p className="mb-3 rounded-xl border border-amber-500 bg-amber-50 p-4 text-sm">A newer version of this document has been sent to you.</p>
        )}
        <div className="rounded-2xl bg-surface p-6 shadow-[0_24px_60px_rgba(27,21,18,0.18)] md:p-12">
          <p className="text-xs font-medium uppercase tracking-[0.3em] text-[#1b1512]">{label}</p>
          <h1 className="mt-3 break-words font-display text-4xl font-medium leading-tight tracking-[-0.03em]">{doc.company_name}</h1>
          <p className="mt-1 text-muted">Prepared for {doc.client_name}</p>
          <dl className="mt-8 grid grid-cols-2 gap-4 border-y border-line py-5 md:grid-cols-4">
            {facts.map(([name, value]) => (
              <div key={name}><dt className="label">{name}</dt><dd className="mt-1 text-[15px]">{value}</dd></div>
            ))}
          </dl>
          {doc.sections.map((section, i) => (
            <section key={section.title} className="mt-10 grid gap-x-5 md:grid-cols-[2rem_1fr]">
              <span aria-hidden className="pt-1 text-sm font-medium text-[#1b1512]">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <h2 className="mb-3 font-display text-xl font-medium">{section.title}</h2>
                <Body text={section.body} />
              </div>
            </section>
          ))}
          <section className="mt-12 rounded-xl bg-[#1b1512] p-6 text-white md:p-8">
            <h2 className="text-xs font-medium uppercase tracking-[0.3em] text-[#f7e200]">Investment</h2>
            <p className="mt-2 font-display text-4xl font-medium">{price}</p>
            {doc.pricing_notes && <p className="mt-2 whitespace-pre-wrap text-white/75">{doc.pricing_notes}</p>}
            <p className="mt-2 text-sm text-white/75">This price holds until {longDate(doc.valid_until)}.</p>
          </section>
          <section className="mt-4 rounded-xl bg-[#f4f5f7] p-6 md:p-8">
            <h2 className="label">Terms</h2>
            <p className="mt-2 leading-relaxed">{doc.terms}</p>
            <p className="mt-4 text-sm text-muted">Questions or changes? Reply to our email and {doc.salesperson_name} will help.</p>
          </section>
        </div>
        <p className="mt-6 text-center text-xs text-muted">This private link was made for {doc.client_name}. Please do not forward it.</p>
      </article>
    </main>
  );
}
