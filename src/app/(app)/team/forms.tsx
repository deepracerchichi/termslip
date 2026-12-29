"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { useActionState } from "react";
import { addPerson, setAccess, type TeamState } from "./actions";

const input = "block w-full bg-transparent text-[15px] !outline-none";

const Note = ({ state }: { state: TeamState }) => (
  <p aria-live="polite" className={`text-sm ${state.error ? "text-red-700" : "text-foreground/70"}`}>{state.error ?? state.done}</p>
);

export function AddPersonForm() {
  const [state, action, pending] = useActionState(addPerson, {});
  return (
    <form action={action} data-form="add-person" className="rounded-xl border border-foreground/10 bg-surface p-5">
      <h2 className="font-display text-2xl font-medium tracking-tight">Add someone</h2>
      <p className="mt-1 text-sm text-muted">They get an email with a link to choose their own password.</p>
      <div className="mt-4 grid gap-2 md:grid-cols-[1fr_1.3fr_12rem_auto]">
        <label className="box"><span className="label">Full name</span><input name="full_name" required minLength={2} autoComplete="off" className={input} /></label>
        <label className="box"><span className="label">Work email</span><input name="email" type="email" required autoComplete="off" className={input} /></label>
        <label className="box">
          <span className="label">Role</span>
          <select name="role" defaultValue="salesperson" className={input}>
            <option value="salesperson">Salesperson</option>
            <option value="director">Sales Director</option>
          </select>
        </label>
        <button className="btn-primary" disabled={pending}>{pending ? "Adding…" : "Add"}</button>
      </div>
      <div className="mt-3"><Note state={state} /></div>
    </form>
  );
}

export function AccessButton({ id, name, active }: { id: string; name: string; active: boolean }) {
  const [state, action, pending] = useActionState(setAccess, {});
  return (
    <form
      action={action}
      data-form={`access-${id}`}
      className="flex items-center justify-end gap-3"
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <Note state={state} />
      {active ? (
        <ConfirmButton disabled={pending} className="btn-secondary !px-4 !py-2 !text-xs" title="Remove access?" confirm="Remove" body={`${name} will be signed out and unable to sign in. Their proposals are kept.`}>Remove access</ConfirmButton>
      ) : (
        <button className="btn-secondary !px-4 !py-2 !text-xs" disabled={pending}>Restore access</button>
      )}
    </form>
  );
}
