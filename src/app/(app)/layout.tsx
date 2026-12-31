import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { NavRail } from "@/components/nav-rail";
import { NotificationBell } from "@/components/notification-bell";
import { requireUser } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const role = user.role === "director" ? "Sales Director" : "Salesperson";

  return (
    <>
      <header className="flex items-center justify-between gap-4 bg-ink px-5 py-4 text-white md:px-6">
        <Link href="/" className="flex items-center gap-2 text-xl font-medium tracking-tight">
          <svg aria-hidden width="26" height="24" viewBox="0 0 40 36" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" className="text-brand-bright">
            <path d="M8 3h24v30l-6-4-6 4-6-4-6 4z" />
            <path d="M14 12h12M14 19h8" />
          </svg>
          KoyaSlip
        </Link>
        <div className="flex items-center gap-3">
        <NotificationBell userId={user.id} />
        <ThemeToggle />
        {user.role === "salesperson" ? (
          <Link href="/proposals/new" className="btn-primary py-2.5">
            <span className="roll"><span>New proposal</span></span>
          </Link>
        ) : (
          <span className="text-xs uppercase tracking-[0.9px] text-white/60">{role}</span>
        )}
        </div>
      </header>
      <div aria-hidden className="scroll-progress" />
      <NavRail
        canCreate={user.role === "salesperson"}
        director={user.role === "director"}
        account={
          <div className="flex flex-wrap items-end justify-between gap-4 border-t border-white/15 pt-5">
            <p className="text-sm text-white/60">{user.fullName} · {role}</p>
            <form action={signOut} data-form="signout">
              <button className="rounded-lg border border-white/25 px-4 py-2 text-sm hover:bg-white hover:text-ink">Sign out</button>
            </form>
          </div>
        }
      />
      <main className="w-full flex-1 pb-32 md:pb-16">{children}</main>
    </>
  );
}
