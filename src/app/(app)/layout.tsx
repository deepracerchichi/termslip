import { requireUser } from "@/lib/auth";
import { signOut } from "../login/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();

  return (
    <>
      <header className="flex items-center justify-between gap-4 border-b border-foreground/10 px-6 py-3">
        <span className="font-semibold">TermSlip</span>
        <div className="flex items-center gap-4 text-sm">
          <span>
            {user.fullName} · {user.role === "director" ? "Sales Director" : "Salesperson"}
          </span>
          <form action={signOut} data-form="signout">
            <button className="underline">Sign out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-4xl flex-1 p-6">{children}</main>
    </>
  );
}
