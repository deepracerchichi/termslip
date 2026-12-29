"use client";

import { useActionState } from "react";
import { generate } from "../actions";

export function GenerateButton({ proposalId }: { proposalId: string }) {
  const [state, action, pending] = useActionState(generate, { error: "" });

  return (
    <form action={action} data-form="generate" className="space-y-2">
      <input type="hidden" name="proposalId" value={proposalId} />
      <button disabled={pending} className="rounded-md bg-foreground px-4 py-2 text-background disabled:opacity-50">
        {pending ? "Writing the draft…" : "Generate draft"}
      </button>
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
    </form>
  );
}
