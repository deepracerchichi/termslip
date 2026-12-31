"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

const icons = {
  all: "M5 3h14v18l-3.5-2-3.5 2-3.5-2L5 21zM9 8h6M9 12h6",
  new: "M12 5v14M5 12h14",
  draft: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  pending_approval: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
  approved: "M5 12.5l4.5 4.5L19 7",
  sent: "M21 3L3 10.5l7 3 3 7zM10 13.5L21 3",
  archived: "M3 5h18v4H3zM5 9v11h14V9M10 13h4",
  team: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18 14.2a6.5 6.5 0 0 1 3.5 5.8",
};

const items = [
  { key: "all", label: "Proposals", href: "/" },
  { key: "new", label: "New proposal", href: "/proposals/new", salesOnly: true },
  { key: "draft", label: "Drafts", href: "/?show=draft" },
  { key: "pending_approval", label: "Waiting", href: "/?show=pending_approval" },
  { key: "approved", label: "Approved", href: "/?show=approved" },
  { key: "sent", label: "Sent", href: "/?show=sent" },
  { key: "archived", label: "Archive", href: "/?show=archived" },
  { key: "team", label: "Team", href: "/team", directorOnly: true },
] as const;

export function NavRail({ canCreate, director, account }: { canCreate: boolean; director: boolean; account: React.ReactNode }) {
  const path = usePathname();
  const show = useSearchParams().get("show");
  const current = path === "/team" ? "team" : path === "/proposals/new" ? "new" : path === "/" ? (show ?? "all") : "";
  const links = items.filter((item) => (canCreate || !("salesOnly" in item)) && (director || !("directorOnly" in item)));
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, []);

  return (
    <>
      <nav aria-label="Main" className="fixed inset-x-3 bottom-3 z-30 flex justify-around rounded-2xl bg-ink/95 p-2 backdrop-blur-xl md:inset-x-auto md:bottom-auto md:left-3 md:top-1/2 md:-translate-y-1/2 md:flex-col md:gap-2 md:bg-transparent md:p-0 md:backdrop-blur-none">
        {links.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            aria-current={current === item.key ? "page" : undefined}
            className={`${item.key === "archived" ? "max-md:hidden " : ""}rail-tile group relative flex flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-white/60 aria-[current=page]:text-white md:aspect-square md:justify-center md:bg-surface md:p-0 md:text-foreground/75 md:shadow-md md:hover:bg-brand-bright md:hover:text-ink md:hover:shadow-lg md:aria-[current=page]:bg-brand-bright md:aria-[current=page]:text-ink`}
          >
            <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 md:h-6 md:w-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d={icons[item.key]} />
            </svg>
            <span className="text-[10px] md:pointer-events-none md:absolute md:left-full md:top-1/2 md:ml-3 md:-translate-x-2 md:-translate-y-1/2 md:whitespace-nowrap md:rounded-md md:bg-ink md:px-3 md:py-2 md:text-[11px] md:font-medium md:uppercase md:tracking-[0.9px] md:text-white md:opacity-0 md:transition md:duration-300 md:ease-glide md:group-hover:translate-x-0 md:group-hover:opacity-100 md:group-focus-visible:translate-x-0 md:group-focus-visible:opacity-100">
              {item.label}
            </span>
          </Link>
        ))}
        <button type="button" onClick={() => setOpen(true)} aria-expanded={open} aria-controls="menu" className="flex flex-col items-center gap-1 px-2 py-1.5 text-[10px] text-white/60 md:hidden">
          <span aria-hidden className="text-lg leading-5">•••</span>Menu
        </button>
      </nav>

      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="menu" className="fixed bottom-5 left-5 z-50 hidden text-center text-xs font-medium uppercase tracking-[0.9px] md:block data-[open=true]:text-white" data-open={open}>
        <span className="roll"><span>{open ? "Close" : "Menu"}</span></span>
        <span aria-hidden className="block leading-none">•••</span>
      </button>

      <div id="menu" inert={!open} className={`fixed inset-0 z-40 transition-[opacity,visibility] duration-300 ${open ? "visible opacity-100" : "invisible opacity-0"}`}>
        <button type="button" aria-label="Close menu" onClick={() => setOpen(false)} className="absolute inset-0 bg-ink/30 backdrop-blur-sm" />
        <div className={`absolute inset-y-3 left-3 right-3 flex flex-col justify-between overflow-y-auto rounded-2xl bg-ink p-8 pb-20 text-white transition-transform duration-500 ease-glide md:right-auto md:w-[34rem] md:p-12 md:pb-20 ${open ? "translate-x-0" : "-translate-x-8"}`}>
          <ul>
            {links.map((item, i) => (
              <li key={`${item.key}-${open}`} className={open ? "stagger" : ""} style={{ animationDelay: `${i * 60}ms` }}>
                <Link href={item.href} onClick={() => setOpen(false)} className="block font-display text-4xl font-normal leading-[1.15] tracking-[-0.03em] text-white/45 transition duration-300 ease-glide hover:translate-x-2 hover:text-white md:text-6xl md:leading-[1.1]">
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-10">{account}</div>
        </div>
      </div>
    </>
  );
}
