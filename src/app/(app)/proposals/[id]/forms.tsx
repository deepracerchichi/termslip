"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { addStarter, starters } from "@/lib/starters";
import { useActionState, useRef } from "react";
import { regenerateSection } from "../actions";
import { closeFlag, decide, deleteDraft, setArchived, saveSection, submitForApproval, type ActionState } from "./actions";

const area = "box block w-full text-[15px] !outline-none focus:border-brand";
const primary = "btn-primary w-full";
const secondary = "btn-secondary";
const none: ActionState = { error: "" };

const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null;

// The two things a section offers, drawn as buttons so they are not missed. Filled while open.
const opener = "btn-secondary w-fit cursor-pointer list-none gap-2 !border-foreground/45 !px-4 !py-2.5 !text-[13px] hover:!border-foreground [[open]>&]:!border-foreground [[open]>&]:!bg-foreground [[open]>&]:!text-background [&::-webkit-details-marker]:hidden";

export function SectionEditor(props: { proposalId: string; id: string; section: string; body: string; version: number }) {
  const [state, action, pending] = useActionState(saveSection, none);
  const box = useRef<HTMLTextAreaElement>(null);
  const insert = (starter: string) => {
    const field = box.current!;
    field.value = addStarter(field.value, starter);
    field.focus();
    // Select the first blank in the new sentence, so typing replaces it.
    const from = field.value.indexOf("[TO COMPLETE", field.value.lastIndexOf(starter));
    if (from >= 0) field.setSelectionRange(from, field.value.indexOf("]", from) + 1);
  };
  return (
    // Opened for you while something is still waiting to be written.
    <details open={props.body.includes("[TO COMPLETE")}>
      <summary className={opener}>
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM14 6l4 4" /></svg>
        Edit this section
      </summary>
      {/* The key reloads the text after a successful save. */}
      <form key={props.version} action={action} data-form={`section-${props.id}`} className="mt-2 space-y-2">
        <input type="hidden" name="proposalId" value={props.proposalId} />
        <input type="hidden" name="sectionId" value={props.id} />
        <input type="hidden" name="version" value={props.version} />
        <textarea ref={box} className={area} name="body" rows={8} required maxLength={20000} defaultValue={props.body} />
        {starters[props.section] && (
          <div className="space-y-2">
            <p className="label">Add a starter sentence</p>
            <div className="flex flex-col items-start gap-1.5">
              {starters[props.section].map((starter) => (
                <button key={starter} type="button" onClick={() => insert(starter)} className="rounded-lg border border-foreground/15 px-3 py-1.5 text-left text-sm text-foreground/75 transition hover:border-brand hover:text-foreground">
                  + {starter.replace(/^- /, "").replace(/\[TO COMPLETE[^\]]*\]/g, "…")}
                </button>
              ))}
            </div>
          </div>
        )}
        <Problem text={state.error} />
        <button disabled={pending} className={secondary}>{pending ? "Saving…" : "Save section"}</button>
      </form>
    </details>
  );
}

export function RegenerateForm(props: { proposalId: string; id: string; version: number }) {
  const [state, action, pending] = useActionState(regenerateSection, none);
  const [undone, undo, undoing] = useActionState(saveSection, none);
  const hidden = (
    <>
      <input type="hidden" name="proposalId" value={props.proposalId} />
      <input type="hidden" name="sectionId" value={props.id} />
      <input type="hidden" name="version" value={props.version} />
    </>
  );
  return (
    <details>
      <summary className={opener}>
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6L4.5 10.5l5.6-1.9zM19 16v5M16.5 18.5h5" /></svg>
        Rewrite with Claude
      </summary>
      <form action={action} data-form={`regenerate-${props.id}`} className="mt-2 flex flex-wrap gap-2">
        {hidden}
        <input className={`${area} min-w-60 flex-1`} name="instruction" maxLength={500} placeholder="What should change? (optional)" />
        <button disabled={pending} className={secondary}>{pending ? "Rewriting…" : "Rewrite this section"}</button>
      </form>
      <Problem text={state.error || undone.error} />
      {"previous" in state && typeof state.previous === "string" && (
        <form action={undo} className="mt-2 text-sm">
          {hidden}
          <input type="hidden" name="body" value={state.previous} />
          Rewritten. <button disabled={undoing} className="text-brand underline underline-offset-4">Put the old text back</button>
        </form>
      )}
    </details>
  );
}

export function FlagForm(props: { proposalId: string; flagId: string; isOwner: boolean }) {
  const [state, action, pending] = useActionState(closeFlag, none);
  return (
    <form action={action} data-form={`flag-${props.flagId}`} className="mt-1 space-y-1">
      <input type="hidden" name="proposalId" value={props.proposalId} />
      <input type="hidden" name="flagId" value={props.flagId} />
      <div className="flex flex-col gap-2">
        <input className={area} name="note" required placeholder={props.isOwner ? "What did you do about it?" : "Why is this acceptable?"} />
        <button disabled={pending} className={secondary}>{props.isOwner ? "Resolve" : "Accept"}</button>
      </div>
      <Problem text={state.error} />
    </form>
  );
}

export function ProposalTidy({ proposalId, company, archived, canDelete }: { proposalId: string; company: string; archived: boolean; canDelete: boolean }) {
  const [state, action, pending] = useActionState(setArchived, none);
  const [removed, remove, removing] = useActionState(deleteDraft, none);
  const id = <input type="hidden" name="proposalId" value={proposalId} />;
  const quiet = "text-xs font-medium uppercase tracking-[0.84px] text-muted underline-offset-4 hover:text-brand hover:underline disabled:opacity-50";

  return (
    <div className="space-y-2 border-t border-foreground/10 pt-3">
      <div className="flex flex-wrap gap-x-5 gap-y-2">
        <form action={action} data-form="archive">
          {id}
          <input type="hidden" name="archived" value={archived ? "no" : "yes"} />
          {archived ? (
            <button disabled={pending} className={quiet}>Restore</button>
          ) : (
            <ConfirmButton disabled={pending} className={quiet} title="Archive this?" confirm="Archive" body={`${company} leaves your lists. Nothing is deleted and you can restore it. Any client link you sent keeps working until you revoke it.`}>Archive</ConfirmButton>
          )}
        </form>
        {canDelete && (
          <form action={remove} data-form="delete">
            {id}
            <ConfirmButton disabled={removing} className={quiet} title="Delete this draft?" confirm="Delete" body={`The draft for ${company} will be gone for good. This cannot be undone.`}>Delete</ConfirmButton>
          </form>
        )}
      </div>
      <Problem text={state.error || removed.error} />
    </div>
  );
}

export function SubmitButton({ proposalId }: { proposalId: string }) {
  const [state, action, pending] = useActionState(submitForApproval, none);
  return (
    <form action={action} data-form="submit" className="space-y-2">
      <input type="hidden" name="proposalId" value={proposalId} />
      <button disabled={pending} className={primary}>{pending ? "Submitting…" : "Submit for approval"}</button>
      <Problem text={state.error} />
    </form>
  );
}

export function DecisionForm({ proposalId, hash }: { proposalId: string; hash: string }) {
  const [state, action, pending] = useActionState(decide, none);
  return (
    <form action={action} data-form="decide" className="space-y-3">
      <input type="hidden" name="proposalId" value={proposalId} />
      <input type="hidden" name="reviewedHash" value={hash} />
      <h2 className="label">Your decision</h2>
      <textarea className={area} name="note" rows={3} placeholder="Comment (required when returning)" />
      <Problem text={state.error} />
      <div className="flex flex-col gap-2">
        <button disabled={pending} name="decision" value="approved" className={primary}>Approve</button>
        <button disabled={pending} name="decision" value="returned" className={secondary}>Return for changes</button>
      </div>
    </form>
  );
}
