"use client";

import { useRef, useState } from "react";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (value: string) => new Date(`${value}T00:00:00Z`);
const shift = (d: Date, days: number) => new Date(d.getTime() + days * 86_400_000);
const month = (d: Date, by: number) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + by, 1));

// The browser's own date box, so typing, validation and forms work as before,
// with our calendar in place of the browser's.
export function DateInput({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState(() => new Date(0));
  const [chosen, setChosen] = useState("");

  const open = (button: HTMLElement) => {
    const value = input.current?.value || "";
    setChosen(value);
    setCursor(utc(value || iso(new Date())));
    const at = button.getBoundingClientRect();
    const el = panel.current!;
    el.style.left = `${Math.max(8, Math.min(at.right - 288, window.innerWidth - 296))}px`;
    el.style.top = `${at.bottom + 348 < window.innerHeight ? at.bottom + 8 : Math.max(8, at.top - 348)}px`;
    el.showPopover();
    window.addEventListener("scroll", () => el.hidePopover(), { once: true });
    requestAnimationFrame(() => el.querySelector<HTMLElement>("[data-cursor]")?.focus({ preventScroll: true }));
  };

  // Written through the browser's own setter, so React and the form both notice.
  const pick = (value: string) => {
    const field = input.current!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    panel.current?.hidePopover();
    field.focus({ preventScroll: true });
  };

  const keys = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!by) return;
    e.preventDefault();
    setCursor(shift(cursor, by));
    requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>("[data-cursor]")?.focus({ preventScroll: true }));
  };

  const first = month(cursor, 0);
  const start = shift(first, -((first.getUTCDay() + 6) % 7));
  const arrow = "grid h-8 w-8 place-items-center rounded-lg text-lg hover:bg-white/15";

  return (
    <span className="flex items-center gap-2">
      <input {...props} ref={input} type="date" className={`${className} [&::-webkit-calendar-picker-indicator]:hidden`} />
      <button type="button" aria-label="Open calendar" onClick={(e) => { e.preventDefault(); open(e.currentTarget); }} className="shrink-0 rounded p-0.5 text-muted transition hover:text-brand">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg>
      </button>
      <div ref={panel} popover="auto" role="dialog" aria-label="Choose a date" onClick={(e) => e.preventDefault()} className="bg-surface fixed m-0 w-72 overflow-hidden rounded-xl border border-line p-0 normal-case tracking-normal shadow-[0_18px_40px_rgba(27,21,18,0.25)]">
        <div className="band flex items-center justify-between px-3 py-2.5">
          <button type="button" aria-label="Previous month" className={arrow} onClick={() => setCursor(month(cursor, -1))}>‹</button>
          <span aria-live="polite" className="font-display text-base font-medium">
            {cursor.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })}
          </span>
          <button type="button" aria-label="Next month" className={arrow} onClick={() => setCursor(month(cursor, 1))}>›</button>
        </div>
        <div className="grid grid-cols-7 gap-0.5 p-3 text-center text-sm text-foreground" onKeyDown={keys}>
          {["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((d) => <span key={d} className="pb-1 text-[11px] font-medium uppercase text-muted">{d}</span>)}
          {Array.from({ length: 42 }, (_, i) => shift(start, i)).map((day) => {
            const value = iso(day);
            const current = value === iso(cursor);
            return (
              <button
                key={value}
                type="button"
                data-cursor={current ? "" : undefined}
                tabIndex={current ? 0 : -1}
                aria-label={day.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}
                aria-pressed={value === chosen}
                onClick={() => pick(value)}
                className={`h-8 rounded-lg tabular-nums transition hover:bg-brand/10 aria-pressed:bg-brand aria-pressed:text-white ${day.getUTCMonth() === cursor.getUTCMonth() ? "" : "text-foreground/30"} ${value === iso(new Date()) ? "font-semibold text-brand" : ""}`}
              >
                {day.getUTCDate()}
              </button>
            );
          })}
        </div>
        <div className="flex justify-between border-t border-line px-3 py-2 text-xs font-medium uppercase tracking-wide">
          <button type="button" className="text-muted hover:text-brand" onClick={() => pick("")}>Clear</button>
          <button type="button" className="text-brand" onClick={() => pick(iso(new Date()))}>Today</button>
        </div>
      </div>
    </span>
  );
}
