import { Words } from "@/components/words";
import { GlyphField } from "./glyph-field";

// The frame shared by sign in, forgot password and reset.
export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  const node = "pointer-events-none absolute left-1/2 z-10 h-2 w-2 -translate-x-1/2 rounded-full bg-[#ffe8dc] ring-[10px] ring-ink";

  return (
    <main className="relative flex min-h-dvh flex-1 items-center justify-center overflow-hidden bg-ink p-6">
      {/* Guide line, then the marker 60px from the top, then the moving marks. */}
      <div aria-hidden className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[#f0b496]/40" />
      <div aria-hidden className="absolute left-1/2 top-[60px] grid h-7 w-7 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-ink">
        <svg viewBox="0 0 10 10" className="h-[18px] w-[18px] fill-brand-bright">
          <path d="M5 0L6 4L10 5L6 6L5 10L4 6L0 5L4 4Z" />
        </svg>
      </div>
      <GlyphField cardId="auth-card" />

      <div className="relative my-6 w-full max-w-[480px]">
        <div aria-hidden className="pointer-events-none absolute -inset-[14px] rounded-[18px] border-[1.5px] border-[#f0b496]/55" />
        <span aria-hidden className={`${node} -top-[17px]`} />
        <span aria-hidden className={`${node} -bottom-[17px]`} />
        <div id="auth-card" className="relative flex flex-col rounded-xl border border-foreground/20 bg-surface px-8 pb-8 pt-10">
          <p className="mt-[52px] flex h-[30px] items-center justify-center gap-2 text-[28px] font-medium tracking-tight text-brand">
            <svg aria-hidden width="34" height="30" viewBox="0 0 40 36" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round">
              <path d="M8 3h24v30l-6-4-6 4-6-4-6 4z" />
              <path d="M14 12h12M14 19h8" />
            </svg>
            KoyaSlip
          </p>
          <h1 className="mb-7 mt-[38px] text-center font-display text-[32px] font-medium leading-[39px] tracking-[-0.03em]">
            <Words text={title} />
          </h1>
          {children}
        </div>
      </div>
    </main>
  );
}
