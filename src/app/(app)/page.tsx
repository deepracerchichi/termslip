import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export default async function Dashboard() {
  const user = await requireUser();
  const supabase = await createClient();
  // No owner filter: row level security decides which rows come back.
  const { data: proposals, error } = await supabase
    .from("proposals")
    .select("id, company_name, client_name, status, updated_at")
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load proposals: ${error.message}`);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{user.role === "director" ? "All proposals" : "My proposals"}</h1>
        {user.role === "salesperson" && (
          <Link className="rounded-md bg-foreground px-3 py-2 text-sm text-background" href="/proposals/new">
            New proposal
          </Link>
        )}
      </div>
      {proposals.length === 0 ? (
        <p className="opacity-70">No proposals yet.</p>
      ) : (
        <ul className="divide-y divide-foreground/10">
          {proposals.map((proposal) => (
            <li key={proposal.id} className="flex justify-between py-3">
              <span>
                {proposal.company_name} · {proposal.client_name}
              </span>
              <span className="text-sm opacity-70">{proposal.status.replaceAll("_", " ")}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
