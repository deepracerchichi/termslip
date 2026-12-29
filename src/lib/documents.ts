// Each document type is configuration: which sections Claude writes, and the fixed
// terms that code inserts. Price and timeline come straight from the form.
export type DocumentType = "proposal" | "statement_of_work" | "quote";
type Section = { key: string; title: string; guidance: string };

export const documentTypes: Record<DocumentType, { label: string; sections: Section[]; terms: string }> = {
  proposal: {
    label: "Proposal",
    sections: [
      { key: "introduction", title: "Introduction", guidance: "Thank the client for the conversation and restate their needs and goals." },
      { key: "scope", title: "Project Scope", guidance: "What will be built or delivered." },
      { key: "approach", title: "Recommended Approach", guidance: "How the work would be done, in practical stages." },
      { key: "deliverables", title: "Deliverables", guidance: "A list, one item per line, each starting with '- '." },
    ],
    terms: "If you are happy with this proposal, we will send an agreement to formalise the engagement. Changes to scope may change the price and timeline.",
  },
  statement_of_work: {
    label: "Statement of work",
    sections: [
      { key: "background", title: "Background", guidance: "Why the work is being done." },
      { key: "scope", title: "Scope of Work", guidance: "The work included, stated precisely." },
      { key: "deliverables", title: "Deliverables", guidance: "A list, one item per line, each starting with '- '." },
      { key: "responsibilities", title: "Responsibilities", guidance: "Only responsibilities the inputs support." },
    ],
    terms: "Work outside this statement requires a written change request. This document takes effect once both parties have signed an agreement.",
  },
  quote: {
    label: "Quote",
    sections: [
      { key: "summary", title: "Summary", guidance: "Two or three sentences on what is being quoted." },
      { key: "items", title: "What is Included", guidance: "A list, one item per line, each starting with '- '." },
    ],
    terms: "This quote is valid until the date shown and covers only the items listed.",
  },
};
