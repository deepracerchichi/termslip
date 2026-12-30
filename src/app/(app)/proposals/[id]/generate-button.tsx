"use client";

import { useActionState } from "react";
import { generate, writeWithoutAi } from "../actions";

export function GenerateButton({ proposalId }: { proposalId: string }) {
  const [state, action, pending] = useActionState(generate, { error: "" });
  const [manual, manualAction, writing] = useActionState(writeWithoutAi, { error: "" });
  const id = <input type="hidden" name="proposalId" value={proposalId} />;
  const busy = pending || writing;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap justify-center gap-3">
        <form action={action} data-form="generate">
          {id}
          <button disabled={busy} className="btn-primary">
            {pending ? "Writing the draft…" : "Generate draft with AI"}
          </button>
        </form>
        <form action={manualAction} data-form="manual">
          {id}
          <button disabled={busy} className="btn-secondary">
            {writing ? "Preparing…" : "Write it myself"}
          </button>
        </form>
      </div>
      {(state.error || manual.error) && (
        <p role="alert" className="text-sm text-red-600">{state.error || manual.error}</p>
      )}
      {state.error && (
        <p className="text-sm">
          AI is not available right now? <strong>Write it myself</strong> starts a draft from your form answers.
        </p>
      )}
    </div>
  );
}
