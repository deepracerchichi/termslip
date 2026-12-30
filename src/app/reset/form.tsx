"use client";

import { useActionState } from "react";
import { authButton, Field } from "@/components/field";
import { choosePassword } from "./actions";

export function ResetForm({ code }: { code: string }) {
  const [state, action, pending] = useActionState(choosePassword, { error: "" });
  return (
    <form action={action} data-form="reset" className="space-y-4">
      <input type="hidden" name="code" value={code} />
      <Field label="New password" type="password" name="password" autoComplete="new-password" required minLength={12} />
      <Field label="Repeat password" type="password" name="confirm" autoComplete="new-password" required minLength={12} />
      {state.error && <p role="alert" className="text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className={authButton}>{pending ? "Saving…" : "Save password"}</button>
    </form>
  );
}
