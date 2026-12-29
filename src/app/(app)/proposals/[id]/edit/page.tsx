import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { IntakeForm } from "../../new/form";
import { updateDetails } from "../actions";

export default async function EditDetails({ params }: PageProps<"/proposals/[id]/edit">) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const { data: p } = await supabase.from("proposals").select("*").eq("id", id).maybeSingle();
  if (!p || p.owner_id !== user.id) notFound();

  const defaults = Object.fromEntries(Object.entries(p).map(([key, value]) => [key, value === null ? "" : String(value)]));

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">Edit details</h1>
      <p className="text-sm opacity-70">
        Saving a change cancels any approval. The written sections are not rewritten: edit those on the proposal page.
      </p>
      <IntakeForm defaults={defaults} save={updateDetails} />
    </section>
  );
}
