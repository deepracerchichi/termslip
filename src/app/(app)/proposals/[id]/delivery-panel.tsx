"use client";

import { useActionState } from "react";
import type { ActionState } from "./actions";
import { revokeLink, send, settleDelivery } from "./delivery-actions";

export type Delivery = {
  id: string; recipient: string; status: string; error: string | null;
  created_at: string; revoked_at: string | null; content_hash: string;
};

const none: ActionState = { error: "" };
const primary = "rounded-md bg-foreground px-4 py-2 text-sm text-background disabled:opacity-50";
const secondary = "rounded-md border border-foreground/30 px-3 py-1 text-sm disabled:opacity-50";
const Problem = ({ text }: { text: string }) =>
  text ? <p role="alert" className="text-sm text-red-600">{text}</p> : null;

export function DeliveryPanel(props: {
  proposalId: string; recipient: string; canSend: boolean; deliveries: Delivery[];
}) {
  const [sendState, sendAction, sending] = useActionState(send, none);
  const [settleState, settleAction, settling] = useActionState(settleDelivery, none);
  const [revokeState, revokeAction, revoking] = useActionState(revokeLink, none);
  const id = <input type="hidden" name="proposalId" value={props.proposalId} />;

  return (
    <section className="space-y-3">
      {props.canSend && (
        <form action={sendAction} data-form="send" className="space-y-2">
          {id}
          <button disabled={sending} className={primary}>
            {sending ? "Sending…" : `Send to ${props.recipient}`}
          </button>
        </form>
      )}
      <Problem text={sendState.error || settleState.error || revokeState.error} />

      {props.deliveries.length > 0 && <h2 className="font-semibold">Deliveries</h2>}
      {props.deliveries.map((d) => (
        <div key={d.id} className="space-y-1 rounded-md border border-foreground/15 p-3 text-sm">
          <p>
            {new Date(d.created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC · {d.recipient} ·{" "}
            <strong className={d.status === "sent" ? "" : "text-red-600"}>{d.status}</strong>
            {d.revoked_at && " · link revoked"}
          </p>
          {d.error && <p className="text-red-600">{d.error}</p>}
          {(d.status === "unknown" || d.status === "sending") && (
            <form action={settleAction} data-form={`settle-${d.id}`} className="flex flex-wrap items-center gap-2">
              {id}
              <input type="hidden" name="deliveryId" value={d.id} />
              <span>Check the inbox. Did it arrive?</span>
              <button disabled={settling} name="arrived" value="yes" className={secondary}>Yes</button>
              <button disabled={settling} name="arrived" value="no" className={secondary}>No</button>
            </form>
          )}
          {d.status === "sent" && !d.revoked_at && (
            <form action={revokeAction} data-form={`revoke-${d.id}`}>
              {id}
              <input type="hidden" name="deliveryId" value={d.id} />
              <button disabled={revoking} className={secondary}>Revoke client link</button>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
