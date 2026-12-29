"use client";

import { useRef } from "react";

// A submit button that asks first. Without JavaScript it simply submits.
export function ConfirmButton({ title, body, confirm, children, className, disabled }: {
  title: string; body: string; confirm: string; children: React.ReactNode; className: string; disabled?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button ref={trigger} disabled={disabled} className={className} onClick={(e) => { e.preventDefault(); dialog.current?.showModal(); }}>
        {children}
      </button>
      <dialog ref={dialog} aria-label={title} className="m-auto w-[min(26rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-surface p-0 text-left shadow-2xl backdrop:bg-ink/60 backdrop:backdrop-blur-sm open:animate-rise">
        <p className="band px-6 py-4 font-display text-xl font-medium">{title}</p>
        <p className="break-words px-6 py-5 text-[15px] leading-relaxed">{body}</p>
        <div className="flex justify-end gap-2 px-6 pb-5">
          <button type="button" autoFocus onClick={() => dialog.current?.close()} className="btn-secondary !px-4 !py-2.5">Cancel</button>
          <button type="button" className="btn-primary !px-4 !py-2.5" onClick={() => { dialog.current?.close(); trigger.current?.form?.requestSubmit(); }}>{confirm}</button>
        </div>
      </dialog>
    </>
  );
}
