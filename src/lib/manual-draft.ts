import { documentTypes, type DocumentType } from "./documents";

// A first draft built only from the form, for when AI is unavailable or unwanted.
// It adds no claims of its own, and leaves marked gaps where only a person can write.
// Supporting material is left out on purpose: it can hold internal remarks.
type Facts = {
  company_name: string;
  client_needs_summary: string;
  project_scope: string;
  goals_and_objectives: string | null;
  recommended_services: string | null;
};

const list = (text: string) =>
  text.split(/\n|;/).map((line) => line.replace(/^[-•*\s]+/, "").trim()).filter(Boolean).map((l) => `- ${l}`).join("\n");

export function manualDraft(docType: DocumentType, f: Facts) {
  const todo = (what: string) => `[TO COMPLETE: ${what}]`;
  const needs = [f.client_needs_summary, f.goals_and_objectives && `Goals and objectives:\n${f.goals_and_objectives}`]
    .filter(Boolean)
    .join("\n\n");
  const deliverables = f.recommended_services ? list(f.recommended_services) : todo("list the deliverables");

  const bodies: Record<string, string> = {
    introduction: `Thank you for taking the time to speak with us. Based on our recent conversation, we have put together this proposal to help ${f.company_name} address the following needs:\n\n${needs}`,
    scope: f.project_scope,
    approach: todo("describe how the work will be done"),
    deliverables,
    background: needs,
    responsibilities: todo("say what each side is responsible for"),
    summary: needs,
    items: f.recommended_services ? list(f.recommended_services) : list(f.project_scope),
  };

  return documentTypes[docType].sections.map((section, index) => ({
    key: section.key,
    title: section.title,
    position: index + 1,
    body: bodies[section.key] ?? todo(section.title),
    material_ids: [] as string[],
  }));
}
