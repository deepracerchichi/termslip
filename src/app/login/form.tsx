"use client";

import Link from "next/link";
import { useActionState } from "react";
import { authButton, Field } from "@/components/field";
import { signIn } from "./actions";

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, { error: "", email: "" });

  return (
    <>
      <form action={action} data-form="signin">
        <div className="space-y-3">
          <Field label="Email" type="email" name="email" autoComplete="username" required autoFocus defaultValue={state.email} />
          <Field label="Password" type="password" name="password" autoComplete="current-password" required />
        </div>
        {state.error && <p role="alert" className="mt-3 text-sm text-red-700">{state.error}</p>}
        <Link href="/forgot" className="mt-[17px] inline-block text-sm font-medium leading-[21px] text-brand hover:underline">
          Forgot / Reset Password
        </Link>
        <button disabled={pending} className={`${authButton} mt-[18px]`}>{pending ? "Signing in…" : "Continue"}</button>
      </form>

    </>
  );
}
