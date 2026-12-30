"use client";

import { DateInput } from "@/components/date-input";
import { useActionState, useEffect, useRef, useState, useSyncExternalStore, startTransition } from "react";
import { intake } from "@/lib/intake";
import { formatMoney } from "@/lib/money";
import { reference, statusLabels } from "@/lib/status";
import { createProposal, type FormState } from "../actions";

type Props = {
  defaults: Record<string, string>;
  /** Set when editing an existing proposal. */
  save?: (state: FormState, form: FormData) => Promise<FormState>;
};

// Typing is kept for this browser tab only, so client details do not linger on a shared computer.
const DRAFT = "termslip:new-proposal";

const types = [
  ["proposal", "Proposal", "Needs, approach, deliverables and price"],
  ["statement_of_work", "Statement of work", "Precise scope and responsibilities"],
  ["quote", "Quote", "A short list of what is included"],
];

const steps = [
  { name: "Client", question: "Who is it for?", fields: ["client_name", "client_email", "company_name", "date_of_call", "salesperson_name"] },
  { name: "The work", question: "What do they need?", fields: ["client_needs_summary", "project_scope", "goals_and_objectives", "recommended_services"] },
  { name: "Price", question: "What will it cost?", fields: ["price_amount", "proposed_timeline", "currency", "valid_until", "pricing_notes"] },
  { name: "Notes", question: "Anything to work from?", fields: ["notes", "file"] },
] as const;

// Boxed like the sign-in fields: the box draws the border and focus, the control is bare.
const control = "mt-0.5 block w-full bg-transparent text-[15px] !outline-none";

const listen = () => () => {};

export function IntakeForm({ defaults, save }: Props) {
  const [state, action, pending] = useActionState(save ?? createProposal, { errors: [], values: defaults, attempt: 0 });
  // False on the server and before JavaScript runs, so every step is shown and the form still works.
  const guided = useSyncExternalStore(listen, () => true, () => false);
  const [step, setStep] = useState(0);
  const [typed, setTyped] = useState<Record<string, string>>(defaults);
  const [local, setLocal] = useState<Record<string, string>>({});
  const [seen, setSeen] = useState(0);
  const form = useRef<HTMLFormElement>(null);
  const restored = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);

  const shown = save ? steps.slice(0, 3) : steps;
  const last = shown.length - 1;
  const v = state.values;
  const wrong: Record<string, string> = { ...state.fields, ...local };

  // After a failed save, open the step that holds the first problem.
  if (state.attempt !== seen) {
    setSeen(state.attempt);
    const at = shown.findIndex((s) => s.fields.some((f) => state.fields?.[f]));
    if (at >= 0) setStep(at);
  }

  const onInput = () => {
    if (!form.current) return;
    const data = new FormData(form.current);
    const entries = [...data].filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$"));
    const file = data.get("file");
    setTyped({ ...Object.fromEntries(entries), file: file instanceof File ? file.name : "" });
    setLocal((errors) => Object.fromEntries(Object.entries(errors).filter(([name]) => data.get(name) === typed[name])));
    if (save) return;
    try { sessionStorage.setItem(DRAFT, JSON.stringify(entries)); } catch { /* storage full or blocked */ }
  };

  useEffect(() => {
    if (save || !form.current) return;
    const stored = sessionStorage.getItem(DRAFT);
    if (!stored) return;
    for (const [name, value] of JSON.parse(stored) as [string, string][]) {
      const field = form.current.elements.namedItem(name);
      if (field instanceof RadioNodeList) field.value = value;
      else if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement) field.value = value;
    }
    form.current.dispatchEvent(new Event("input", { bubbles: true }));
    if (restored.current) restored.current.hidden = false;
  }, [save]);

  // Put the cursor on the first problem, or on the first box of a newly opened step.
  useEffect(() => {
    if (!moved.current && !state.attempt) return;
    const open = form.current?.querySelector<HTMLElement>("[data-step]:not([hidden])");
    // A message about the whole form sits under the last step, so bring it into view.
    const notice = form.current?.querySelector<HTMLElement>("[data-notice]");
    if (notice && !open?.querySelector("[aria-invalid=true]")) {
      notice.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    const target = open?.querySelector<HTMLElement>("[aria-invalid=true]") ?? open?.querySelector<HTMLElement>("input:not([type=radio]), textarea");
    target?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [step, state.attempt]);

  const go = (to: number) => {
    moved.current = true;
    setStep(to);
  };

  // Check this step with the same rules the server uses, before moving on.
  const next = () => {
    const data = new FormData(form.current!);
    const problems: Record<string, string> = {};
    for (const name of shown[step].fields) {
      if (!(name in intake.shape)) continue;
      const result = intake.shape[name as keyof typeof intake.shape].safeParse(data.get(name) ?? "");
      if (!result.success) problems[name] = result.error.issues[0].message;
    }
    setLocal(problems);
    const first = Object.keys(problems)[0];
    if (first) form.current!.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    else go(step + 1);
  };

  const meta = (name: string, hint?: string) => ({
    id: name,
    name,
    defaultValue: v[name],
    "aria-invalid": wrong[name] ? true : undefined,
    "aria-describedby": wrong[name] ? `${name}-error` : hint ? `${name}-hint` : undefined,
    className: control,
  });
  const wrap = (name: string, label: string, child: React.ReactNode, { required = false, hint = "" } = {}) => (
    <div>
      <div className="box has-[[aria-invalid=true]]:border-red-700">
        <label htmlFor={name} className="label">
          {label}
          {!required && <span className="normal-case tracking-normal text-foreground/40"> (optional)</span>}
        </label>
        {child}
      </div>
      {wrong[name] ? (
        <p id={`${name}-error`} className="mt-1 text-sm text-red-700">{wrong[name]}</p>
      ) : hint ? (
        <p id={`${name}-hint`} className="mt-1 text-sm text-foreground/55">{hint}</p>
      ) : null}
    </div>
  );
  type InputOptions = React.InputHTMLAttributes<HTMLInputElement> & { hint?: string };
  const input = (name: string, label: string, { type = "text", required = true, hint = "", ...rest }: InputOptions = {}) =>
    wrap(name, label, type === "date"
      ? <DateInput {...meta(name, hint)} {...rest} required={required} />
      : <input {...meta(name, hint)} {...rest} type={type} required={required} />, { required, hint });
  const area = (name: string, label: string, { required = false, rows = 3, hint = "", placeholder = "" } = {}) =>
    wrap(name, label, <textarea {...meta(name, hint)} rows={rows} required={required} placeholder={placeholder} />, { required, hint });
  const panel = (index: number, children: React.ReactNode) => (
    <div data-step hidden={guided && step !== index} className="animate-rise space-y-5">
      <h2 className="font-display text-3xl font-medium leading-tight tracking-[-0.03em]">{shown[index].question}</h2>
      {children}
    </div>
  );

  const price = (typed.price_amount ?? "").replaceAll(",", "").trim();
  const slip = [
    ["Client", typed.client_name],
    ["Email", typed.client_email],
    ["Needs", typed.client_needs_summary && "Described"],
    ["Scope", typed.project_scope && "Described"],
    ["Price", /^\d+(\.\d{1,2})?$/.test(price) ? formatMoney(Number(price), typed.currency || "NGN") : ""],
    ["Timeline", typed.proposed_timeline],
    ["Valid until", typed.valid_until],
    ...(save ? [] : [["Notes", typed.file || (typed.notes ? "Pasted" : "")]]),
  ];

  return (
    <form
      ref={form}
      action={action}
      noValidate
      data-form="intake"
      onInput={onInput}
      // With no submit button on the early steps, the browser ignores Enter, so move on here.
      onKeyDown={(event) => {
        if (event.key !== "Enter" || save || step >= last || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault();
        next();
      }}
      // Submitting this way stops React clearing the form, so a chosen file survives an error.
      onSubmit={(event) => {
        event.preventDefault();
        // Never save half a proposal.
        if (!save && step < last) return next();
        // The button pressed is included, so "Create anyway" is heard.
        const data = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
        // Caught here because the server rejects a very large request before our code runs.
        const file = data.get("file");
        if (file instanceof File && file.size > 200_000) return setLocal({ file: "That file is too large. Upload one under 200 KB." });
        sessionStorage.removeItem(DRAFT);
        setLocal({});
        startTransition(() => action(data));
      }}
      className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_18rem]"
    >
      <div className="min-w-0 space-y-8">
        {!save && (
          <p ref={restored} hidden role="status" className="rounded-xl bg-surface px-4 py-3 text-sm">
            We restored what you had typed.{" "}
            <button type="button" className="font-semibold text-brand underline" onClick={() => { sessionStorage.removeItem(DRAFT); location.reload(); }}>
              Start over
            </button>
          </p>
        )}

        {guided && (
          <ol className="flex gap-2">
            {shown.map((s, i) => (
              <li key={s.name} className="flex-1">
                <button
                  type="button"
                  disabled={!save && i > step}
                  onClick={() => go(i)}
                  aria-current={i === step ? "step" : undefined}
                  className="group w-full text-left disabled:cursor-default"
                >
                  <span className="block h-1 overflow-hidden rounded-full bg-foreground/10">
                    <span className={`block h-full bg-brand transition-transform duration-500 ease-glide ${i <= step ? "translate-x-0" : "-translate-x-full"}`} />
                  </span>
                  <span className="label mt-2 group-aria-[current=step]:text-foreground">{i + 1}. {s.name}</span>
                </button>
              </li>
            ))}
          </ol>
        )}

        {save && (
          <>
            <input type="hidden" name="doc_type" value={v.doc_type} />
            <input type="hidden" name="proposal_id" value={v.id ?? v.proposal_id} />
          </>
        )}

        {panel(0, (
          <>
            {!save && (
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="label mb-2">Who writes the first draft?</legend>
                {[["claude", "Claude", "Drafts it from your answers and notes."], ["manual", "I will", "Start from your own words. No AI is used."]].map(([value, title, text]) => (
                  <label key={value} className="box cursor-pointer has-checked:border-brand has-checked:bg-brand/5">
                    <input type="radio" name="drafter" value={value} defaultChecked={(v.drafter ?? "claude") === value} className="mr-2 accent-brand" />
                    <span className="font-medium">{title}</span>
                    <span className="block text-sm text-muted">{text}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {!save && (
              <fieldset className="grid gap-2 sm:grid-cols-3">
                <legend className="label mb-2">What are you creating?</legend>
                {types.map(([value, label, about]) => (
                  <label key={value} className="cursor-pointer rounded-lg border border-line bg-surface p-4 transition duration-300 ease-glide hover:-translate-y-0.5 has-checked:border-brand has-checked:bg-brand has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-brand">
                    <input type="radio" name="doc_type" value={value} defaultChecked={(v.doc_type ?? "proposal") === value} className="sr-only" />
                    <span className="block text-[15px] font-medium">{label}</span>
                    <span className="block text-sm opacity-60">{about}</span>
                  </label>
                ))}
              </fieldset>
            )}
            <div className="grid gap-5 sm:grid-cols-2">
              {input("client_name", "Client name", { autoComplete: "off" })}
              {input("company_name", "Company name", { autoComplete: "off" })}
              <div className="sm:col-span-2">{input("client_email", "Client email", { type: "email", autoComplete: "off", hint: "The approved document is sent here." })}</div>
              {input("date_of_call", "Date of call", { type: "date" })}
              {input("salesperson_name", "Salesperson name", { hint: "Signs the document." })}
            </div>
          </>
        ))}

        {panel(1, (
          <>
            {area("client_needs_summary", "The problem they want solved", { required: true, rows: 4, placeholder: "They take bookings by phone and lose track of them." })}
            {area("project_scope", "What will be built or delivered", { required: true, rows: 4, placeholder: "An online booking page with reminders." })}
            {area("goals_and_objectives", "Goals and objectives", { placeholder: "Fewer missed appointments." })}
            {area("recommended_services", "Recommended services or deliverables", { hint: "One per line works best." })}
          </>
        ))}

        {panel(2, (
          <>
            <p className="text-foreground/60">Copied into the document exactly as typed. AI never changes these.</p>
            <div className="grid gap-5 sm:grid-cols-[8rem_1fr]">
              {wrap("currency", "Currency", (
                <select {...meta("currency")}>
                  {["NGN", "USD", "GBP", "EUR"].map((c) => <option key={c}>{c}</option>)}
                </select>
              ), { required: true })}
              {input("price_amount", "Estimated price", { required: false, inputMode: "decimal", placeholder: "2,500,000" })}
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              {input("proposed_timeline", "Proposed timeline", { required: false, placeholder: "6 weeks" })}
              {input("valid_until", "Valid until", { type: "date", hint: "The offer lapses after this date." })}
            </div>
            {area("pricing_notes", "Pricing notes", { rows: 2, hint: "The client sees these." })}
          </>
        ))}

        {!save && panel(3, (
          <>
            <p className="text-foreground/60">Call notes or past work. Used to write the draft, never attached to it. Skip this if you have none.</p>
            <div>
              {wrap("notes", "Pasted notes", <textarea {...meta("notes")} rows={8} maxLength={50000} placeholder="Paste notes here" />)}
              <p className="mt-1 text-right text-xs text-foreground/45">{(typed.notes?.length ?? 0).toLocaleString("en")} / 50,000</p>
            </div>
            {wrap("file", "Or upload a text file", (
              <input id="file" name="file" type="file" accept=".txt,.md" className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-ink file:px-4 file:py-2.5 file:font-semibold file:text-white" />
            ), { hint: ".txt or .md" })}
            <p className="text-sm text-foreground/55">With Claude chosen, these details are sent to the Claude API.</p>
          </>
        ))}

        {state.duplicate && (
          <div role="alert" data-notice className="space-y-3 rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm">
            <p>
              You already have one of these for {v.company_name}: <strong>{statusLabels[state.duplicate.status] ?? state.duplicate.status}</strong>, Ref{" "}
              {reference(state.duplicate.id)}.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              {/* A new tab, so what has been typed here is not lost. */}
              <a className="btn-secondary !px-3 !py-2 !text-xs" href={`/proposals/${state.duplicate.id}`} target="_blank">Open it</a>
              <button name="anyway" value="yes" disabled={pending} className="btn-secondary !px-3 !py-2 !text-xs">
                {pending ? "Creating…" : "Create anyway"}
              </button>
            </div>
          </div>
        )}

        {state.errors.length > 0 && (
          <div role="alert" data-notice className="rounded-xl border border-red-700 bg-surface p-4 text-sm text-red-700">
            <p className="font-semibold">Please fix {state.errors.length === 1 ? "this" : "these"}:</p>
            <ul className="list-disc pl-5">{state.errors.map((error) => <li key={error}>{error}</li>)}</ul>
          </div>
        )}

        <div className="z-10 flex items-center justify-between gap-3 border-t border-foreground/15 bg-background/90 py-3 backdrop-blur md:sticky md:bottom-0">
          <button type="button" onClick={() => go(step - 1)} className={`btn hover:bg-foreground/5 ${guided && step > 0 ? "" : "invisible"}`}>
            ← Back
          </button>
          <div className="flex gap-2">
            {guided && save && step < last && (
              <button key="skip" type="button" onClick={next} className="btn hover:bg-foreground/5">Next</button>
            )}
            {guided && !save && step < last ? (
              <button key="next" type="button" onClick={next} className="btn-primary">
                <span className="roll"><span>Continue →</span></span>
              </button>
            ) : (
              <button key="save" disabled={pending} className="btn-primary">
                <span className="roll"><span>{pending ? (save ? "Saving…" : "Writing the draft…") : save ? "Save changes" : "Create draft"}</span></span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* The slip: the proposal taking shape as it is typed. */}
      <aside aria-label="Summary" className="sticky top-6 hidden lg:block">
        <div className="rounded-t-2xl bg-surface p-5 shadow-[0_18px_40px_rgba(27,21,18,0.10)]">
          <div className="band -mx-5 -mt-5 rounded-t-2xl px-5 py-4">
            <p className="label !text-brand">{types.find(([value]) => value === (typed.doc_type ?? "proposal"))?.[1]}</p>
            <p className="mt-1 break-words font-display text-2xl font-medium leading-tight">{typed.company_name || "New client"}</p>
          </div>
          <p className="mt-3 text-sm text-muted">{typed.drafter === "manual" ? "You will write the first draft." : "Claude will write the first draft."}</p>
          <dl className="mt-2 border-t border-dashed border-foreground/20 pt-2">
            {slip.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3 py-1.5 text-sm">
                <dt className="label leading-5">{label}</dt>
                <dd key={value ? "set" : "empty"} className={value ? "min-w-0 animate-rise truncate" : "text-foreground/25"}>{value || "—"}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div aria-hidden className="h-3 bg-surface [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%]" />
      </aside>
    </form>
  );
}
