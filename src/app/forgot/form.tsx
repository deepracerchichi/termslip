"use client";

import { useActionState } from "react";
import { authButton, Field } from "@/components/field";
import { requestReset } from "./actions";

export function ForgotForm() {
  const [state, action, pending] = useActionState(requestReset, { sent: false });
  if (state.sent) {
    return <p role="status" className="text-center text-sm">If that email has an account, a reset link is on its way.</p>;
  }
  return (
    <form action={action} data-form="forgot" className="space-y-4">
      <Field label="Email" type="email" name="email" autoComplete="username" required autoFocus />
      <button disabled={pending} className={authButton}>{pending ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}
