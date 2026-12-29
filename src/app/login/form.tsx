"use client";

import { useActionState } from "react";
import { signIn } from "./actions";

const field = "w-full rounded-md border border-foreground/20 bg-transparent px-3 py-2";

export function SignInForm() {
  const [state, action, pending] = useActionState(signIn, { error: "", email: "" });

  return (
    <form action={action} data-form="signin" className="space-y-4">
      <label className="block space-y-1">
        <span className="text-sm">Email</span>
        <input className={field} type="email" name="email" autoComplete="username" required defaultValue={state.email} />
      </label>
      <label className="block space-y-1">
        <span className="text-sm">Password</span>
        <input className={field} type="password" name="password" autoComplete="current-password" required />
      </label>
      {state.error && (
        <p role="alert" className="text-sm text-red-600">
          {state.error}
        </p>
      )}
      <button disabled={pending} className="w-full rounded-md bg-foreground px-3 py-2 text-background disabled:opacity-50">
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
