import type { DocumentType } from "./documents";
import { formatMoney } from "./money";

// The frozen document the database builds (proposal_document). The client page and
// the PDF are both drawn from this, so they always match what was approved.
export type Snapshot = {
  doc_type: DocumentType;
  client_name: string;
  client_email: string;
  company_name: string;
  salesperson_name: string;
  date_of_call: string;
  proposed_timeline: string | null;
  currency: string | null;
  price_amount: number | null;
  pricing_notes: string | null;
  valid_until: string;
  terms: string;
  sections: { key: string; title: string; body: string }[];
};

export const longDate = (value: string) =>
  new Date(`${value.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });

/** Every block of the document, in the order the client reads it. */
export function blocks(s: Snapshot) {
  const price =
    s.price_amount === null ? "To be confirmed" : formatMoney(Number(s.price_amount), s.currency ?? "NGN");
  return [
    ...s.sections.map(({ title, body }) => ({ title, body })),
    { title: "Timeline", body: s.proposed_timeline ?? "To be confirmed" },
    { title: "Pricing", body: [price, s.pricing_notes, `Valid until ${longDate(s.valid_until)}`].filter(Boolean).join("\n") },
    { title: "Terms", body: s.terms },
  ];
}
