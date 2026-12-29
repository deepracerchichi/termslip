"use client";

import { useActionState } from "react";
import { closeFlag, decide, saveSection, submitForApproval, type ActionState } from "./actions";

const box = "w-full rounded-md border border-foreground/20 bg-background px-3 py-2 text-sm";
const primary = "rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50";
const secondary = "rounded-md border border-foreground/30 px-4 py-2 text-sm disabled:opacity-50";
const none: ActionState = { error: "" };

const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null;

export function SectionEditor(props: { proposalId: string; id: string; body: string; version: number }) {
  const [state, action, pending] = useActionState(saveSection, none);
  return (
    <details>
      <summary className="cursor-pointer text-sm underline">Edit</summary>
      {/* The key reloads the text after a successful save. */}
      <form key={props.version} action={action} data-form={`section-${props.id}`} className="mt-2 space-y-2">
        <input type="hidden" name="proposalId" value={props.proposalId} />
        <input type="hidden" name="sectionId" value={props.id} />
        <input type="hidden" name="version" value={props.version} />
        <textarea className={box} name="body" rows={8} required defaultValue={props.body} />
        <Problem text={state.error} />
        <button disabled={pending} className={secondary}>{pending ? "Saving…" : "Save section"}</button>
      </form>
    </details>
  );
}

export function FlagForm(props: { proposalId: string; flagId: string; isOwner: boolean }) {
  const [state, action, pending] = useActionState(closeFlag, none);
  return (
    <form action={action} data-form={`flag-${props.flagId}`} className="mt-1 space-y-1">
      <input type="hidden" name="proposalId" value={props.proposalId} />
      <input type="hidden" name="flagId" value={props.flagId} />
      <div className="flex gap-2">
        <input className={box} name="note" required placeholder={props.isOwner ? "What did you do about it?" : "Why is this acceptable?"} />
        <button disabled={pending} className={secondary}>{props.isOwner ? "Resolve" : "Accept"}</button>
      </div>
      <Problem text={state.error} />
    </form>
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
    <form action={action} data-form="decide" className="space-y-2 rounded-md border border-foreground/30 p-3">
      <input type="hidden" name="proposalId" value={proposalId} />
      <input type="hidden" name="reviewedHash" value={hash} />
      <h2 className="font-semibold">Your decision</h2>
      <textarea className={box} name="note" rows={3} placeholder="Comment (required when returning)" />
      <Problem text={state.error} />
      <div className="flex gap-2">
        <button disabled={pending} name="decision" value="approved" className={primary}>Approve</button>
        <button disabled={pending} name="decision" value="returned" className={secondary}>Return for changes</button>
      </div>
    </form>
  );
}
