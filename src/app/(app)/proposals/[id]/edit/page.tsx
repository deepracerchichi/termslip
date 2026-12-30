import { Words } from "@/components/words";
import { notFound, redirect } from "next/navigation";
import { Hero, Page } from "@/components/hero";
import { requireUser } from "@/lib/auth";
import { isLocked } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";
import { IntakeForm } from "../../new/form";
import { updateDetails } from "../actions";

export default async function EditDetails({ params }: PageProps<"/proposals/[id]/edit">) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from("proposals").select("*").eq("id", id).maybeSingle();
  if (!p || p.owner_id !== user.id) notFound();
  if (isLocked(p.status) || p.archived_at) redirect(`/proposals/${id}`);

  const defaults = Object.fromEntries(Object.entries(p).map(([key, value]) => [key, value === null ? "" : String(value)]));

  return (
    <>
      <Hero>
        <h1 className="font-display text-4xl font-medium tracking-[-0.03em]"><Words text="Edit details" /></h1>
        <p className="mt-1 text-foreground/60">Saving a change cancels any approval. Edit the written sections on the proposal page.</p>
      </Hero>
      <Page>
      <IntakeForm defaults={defaults} save={updateDetails} />
      </Page>
    </>
  );
}
