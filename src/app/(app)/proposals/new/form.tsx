"use client";

import { useActionState } from "react";
import { createProposal, type FormState } from "../actions";

const box = "w-full rounded-md border border-foreground/20 bg-background px-3 py-2";

type Props = {
  defaults: Record<string, string>;
  /** Set when editing an existing proposal. */
  save?: (state: FormState, form: FormData) => Promise<FormState>;
};

export function IntakeForm({ defaults, save }: Props) {
  const [state, action, pending] = useActionState(save ?? createProposal, { errors: [], values: defaults, attempt: 0 });
  const v = state.values;

  const input = (name: string, label: string, type = "text", required = true) => (
    <label className="block space-y-1">
      <span className="text-sm">{label}{required && " *"}</span>
      <input className={box} name={name} type={type} required={required} defaultValue={v[name]} />
    </label>
  );
  const area = (name: string, label: string, required = false, rows = 3) => (
    <label className="block space-y-1">
      <span className="text-sm">{label}{required && " *"}</span>
      <textarea className={box} name={name} rows={rows} required={required} defaultValue={v[name]} />
    </label>
  );
  const select = (name: string, label: string, options: [string, string][]) => (
    <label className="block space-y-1">
      <span className="text-sm">{label}</span>
      <select className={box} name={name} defaultValue={v[name]}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>{text}</option>
        ))}
      </select>
    </label>
  );

  return (
    // The key restores what was typed after a failed submit.
    <form key={state.attempt} action={action} data-form="intake" className="space-y-4">
      {save ? (
        <>
          <input type="hidden" name="doc_type" value={v.doc_type} />
          <input type="hidden" name="proposal_id" value={v.id ?? v.proposal_id} />
        </>
      ) : (
        select("doc_type", "Document type", [["proposal", "Proposal"], ["statement_of_work", "Statement of work"], ["quote", "Quote"]])
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {input("client_name", "Client name")}
        {input("client_email", "Client email", "email")}
        {input("company_name", "Company name")}
        {input("date_of_call", "Date of call", "date")}
        {input("salesperson_name", "Salesperson name")}
        {input("valid_until", "Valid until", "date")}
      </div>
      {area("client_needs_summary", "Summary of the client's needs", true)}
      {area("project_scope", "Project scope", true)}
      {area("goals_and_objectives", "Goals and objectives")}
      {area("recommended_services", "Recommended services or deliverables")}
      {input("proposed_timeline", "Proposed timeline", "text", false)}
      <div className="grid gap-4 sm:grid-cols-2">
        {select("currency", "Currency", ["NGN", "USD", "GBP", "EUR"].map((c) => [c, c]))}
        {input("price_amount", "Estimated price", "text", false)}
      </div>
      {area("pricing_notes", "Pricing notes (shown to the client)")}
      {!save && <>
      {area("notes", "Supporting material: paste call notes or past work", false, 6)}
      <label className="block space-y-1">
        <span className="text-sm">Or upload a .txt or .md file</span>
        <input className={box} name="file" type="file" accept=".txt,.md" />
      </label>
      </>}
      <p className="text-sm opacity-70">These details are sent to the Claude API to write the draft.</p>
      {state.errors.length > 0 && (
        <ul role="alert" className="text-sm text-red-600">
          {state.errors.map((error) => <li key={error}>{error}</li>)}
        </ul>
      )}
      <button disabled={pending} className="rounded-md bg-foreground px-4 py-2 text-background disabled:opacity-50">
        {pending ? "Saving…" : save ? "Save changes" : "Save and continue"}
      </button>
    </form>
  );
}
