"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { loadNotices, type Notice } from "@/app/(app)/notifications";

const EVERY = 60_000;

export function NotificationBell({ userId }: { userId: string }) {
  const key = `koyaslip:seen:${userId}`;
  const path = usePathname();
  const box = useRef<HTMLDivElement>(null);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [seen, setSeen] = useState(0);
  // What was unread when the panel was opened, so it stays marked while being read.
  const [marked, setMarked] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  // Checked on every page change and once a minute while the tab is showing.
  useEffect(() => {
    let current = true;
    const load = () => {
      if (document.hidden) return;
      loadNotices().then(
        (found) => {
          if (!current) return;
          setSeen(Number(localStorage.getItem(key) ?? 0));
          setNotices(found);
          setFailed(false);
        },
        () => current && setFailed(true),
      );
    };
    load();
    const timer = setInterval(load, EVERY);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [key, path]);

  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", away);
    window.addEventListener("pointerdown", away);
    return () => {
      window.removeEventListener("keydown", away);
      window.removeEventListener("pointerdown", away);
    };
  }, [open]);

  const unread = notices.filter((n) => n.id > seen).length;
  const toggle = () => {
    if (!open && notices.length) {
      setMarked(seen);
      setSeen(notices[0].id);
      localStorage.setItem(key, String(notices[0].id));
    }
    setOpen(!open);
  };

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} title="Notifications" className="relative grid h-10 w-10 place-items-center rounded-lg border border-current/25 transition hover:border-brand-bright hover:text-brand-bright">
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9zM10 20a2 2 0 0 0 4 0" />
        </svg>
        {unread > 0 && <span aria-hidden className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-brand-bright px-1 text-[11px] font-semibold text-ink">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="fixed inset-x-3 top-[4.5rem] z-50 max-h-[70dvh] overflow-y-auto rounded-xl border border-foreground/10 bg-surface text-foreground shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-80">
          <p className="label border-b border-foreground/10 px-4 py-3">Notifications</p>
          {failed && <p role="alert" className="px-4 py-3 text-sm text-red-700">Notifications could not be loaded. They will be tried again shortly.</p>}
          {!failed && !notices.length && <p className="px-4 py-6 text-center text-sm text-muted">Nothing new in the last 30 days.</p>}
          <ul className="divide-y divide-foreground/10">
            {notices.map((n) => (
              <li key={n.id}>
                <Link href={`/proposals/${n.proposalId}`} onClick={() => setOpen(false)} className={`block border-l-4 px-4 py-3 text-sm transition hover:bg-foreground/5 ${n.id > marked ? "border-brand-bright font-medium" : "border-transparent"}`}>
                  <span className="block break-words">{n.text}</span>
                  <span className="mt-0.5 block text-xs font-normal text-muted">{new Date(n.at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
