import { notFound } from "next/navigation";
import { Hero, Page } from "@/components/hero";
import { Words } from "@/components/words";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { AccessButton, AddPersonForm } from "./forms";

export default async function Team() {
  const user = await requireUser();
  if (user.role !== "director") notFound();

  // Row level security lets only a director read other people's profiles.
  const supabase = await createClient();
  const people = await supabase.from("profiles").select("id, full_name, email, role, active").order("active", { ascending: false }).order("full_name");
  if (people.error) throw new Error(`Could not load the team: ${people.error.message}`);

  return (
    <>
      <Hero>
        <h1 className="font-display text-4xl font-medium tracking-[-0.03em]"><Words text="Your team" /></h1>
        <p className="mt-2 text-foreground/60">Who can write proposals, and who can sign them off.</p>
      </Hero>
      <Page>
        <div><AddPersonForm /></div>
        <div className="h-4" />
        <ul className="divide-y divide-foreground/10 overflow-hidden rounded-xl border border-foreground/10 bg-surface">
          {people.data.map((p, i) => (
            <li key={p.id} className="stagger grid items-center gap-2 px-5 py-4 md:grid-cols-[1.2fr_1.6fr_10rem_1.4fr]" style={{ animationDelay: `${i * 55}ms` }}>
              <span className={`text-[17px] font-medium ${p.active ? "" : "text-muted line-through"}`}>{p.full_name}</span>
              <span className="truncate text-foreground/65">{p.email}</span>
              <span>{p.role === "director" ? "Sales Director" : "Salesperson"}{!p.active && " · removed"}</span>
              {p.id === user.id ? <span className="text-sm text-muted md:text-right">You</span> : <AccessButton id={p.id} name={p.full_name} active={p.active} />}
            </li>
          ))}
        </ul>
      </Page>
    </>
  );
}
