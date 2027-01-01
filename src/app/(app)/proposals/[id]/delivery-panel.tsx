"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { useActionState } from "react";
import type { ActionState } from "./actions";
import { revokeLink, send, settleDelivery } from "./delivery-actions";

export type Delivery = {
  id: string; recipient: string; status: string; error: string | null;
  created_at: string; revoked_at: string | null; content_hash: string;
};

const none: ActionState = { error: "" };
const primary = "btn-primary w-full break-all";
const secondary = "btn-secondary !px-3 !py-1.5 !text-xs";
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
          <ConfirmButton disabled={sending} className={primary} title="Send to the client?" confirm="Send" body={`The approved document goes to ${props.recipient} by email. An email cannot be taken back.`}>
            {sending ? "Sending…" : `Send to ${props.recipient}`}
          </ConfirmButton>
        </form>
      )}
      <Problem text={sendState.error || settleState.error || revokeState.error} />

      {props.deliveries.length > 0 && <h2 className="label">Deliveries</h2>}
      {props.deliveries.map((d) => (
        <div key={d.id} className="space-y-1 rounded-lg border border-foreground/10 bg-surface p-3 text-sm">
          {/* Status and time only: why it failed is explained once, above the document and in History. */}
          <div className="flex items-center justify-between gap-2">
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium capitalize ${d.status === "sent" ? "bg-emerald-600/10 text-emerald-700" : d.status === "failed" ? "bg-red-600/10 text-red-600" : "bg-amber-400/20"}`}>{d.status}</span>
            <span className="text-xs tabular-nums text-foreground/50">{new Date(d.created_at).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC</span>
          </div>
          <p className="truncate text-foreground/70" title={d.recipient}>{d.recipient}</p>
          {d.revoked_at && <p className="text-xs text-foreground/50">Client link revoked</p>}
          {d.status === "unknown" && <p className="text-foreground/70">We could not confirm that it arrived.</p>}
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
              <ConfirmButton disabled={revoking} className={secondary} title="Revoke this link?" confirm="Revoke" body="The client will no longer be able to open the document from this email.">Revoke client link</ConfirmButton>
            </form>
          )}
        </div>
      ))}
    </section>
  );
}
