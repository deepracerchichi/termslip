import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { documentTypes, type DocumentType } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { GenerateButton } from "./generate-button";

// Generation can take a while on the host.
export const maxDuration = 120;

export default async function ProposalPage({ params }: PageProps<"/proposals/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  // Row level security returns nothing for a proposal this user may not see.
  const { data: p, error } = await supabase
    .from("proposals")
    .select("*, sections(*), flags(*), supporting_materials(id, name)")
    .eq("id", id)
    .order("position", { referencedTable: "sections" })
    .maybeSingle();
  if (error && error.code !== "22P02") throw new Error(`Could not load the proposal: ${error.message}`);
  if (!p) notFound();

  // The log has no foreign key to proposals (it outlives them), so it is read separately.
  const log = await supabase.from("events").select("ok, detail, created_at").eq("proposal_id", p.id).order("id");
  if (log.error) throw new Error(`Could not load the history: ${log.error.message}`);
  const events = log.data;

  const materialName = new Map<string, string>(p.supporting_materials.map((m: { id: string; name: string }) => [m.id, m.name]));
  const failure = events.at(-1)?.ok === false ? events.at(-1) : null;
  const cost = events.reduce((sum, e) => sum + Number(e.detail?.cost_usd ?? 0), 0);

  return (
    <article className="space-y-6">
      <header>
        <h1 className="text-xl font-semibold">{documentTypes[p.doc_type as DocumentType].label} for {p.company_name}</h1>
        <p className="text-sm opacity-70">
          {p.client_name} · {p.client_email} · {p.status.replaceAll("_", " ")} · AI cost ${cost.toFixed(4)}
        </p>
      </header>

      {failure && (
        <p role="alert" className="rounded-md border border-red-600 p-3 text-sm text-red-600">
          Last attempt failed at {new Date(failure.created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC: {failure.detail?.error}
        </p>
      )}

      {p.sections.length === 0 && user.id === p.owner_id && <GenerateButton proposalId={p.id} />}

      {p.flags.length > 0 && (
        <section className="rounded-md border border-amber-500 p-3">
          <h2 className="font-semibold">Needs confirmation ({p.flags.length})</h2>
          <ul className="list-disc pl-5 text-sm">
            {p.flags.map((f: { id: string; message: string }) => <li key={f.id}>{f.message}</li>)}
          </ul>
        </section>
      )}

      {p.sections.map((s: { id: string; title: string; body: string; material_ids: string[] }) => (
        <section key={s.id} className="space-y-1">
          <h2 className="font-semibold">{s.title}</h2>
          <p className="whitespace-pre-wrap">{s.body}</p>
          {s.material_ids.length > 0 && (
            <p className="text-xs opacity-60">
              Used supporting material: {s.material_ids.map((m: string) => materialName.get(m)).join(", ")}
            </p>
          )}
        </section>
      ))}

      {p.sections.length > 0 && (
        <>
          <section>
            <h2 className="font-semibold">Timeline</h2>
            <p>{p.proposed_timeline ?? "To be confirmed"}</p>
          </section>
          <section>
            <h2 className="font-semibold">Pricing</h2>
            <p>{p.price_amount === null ? "To be confirmed" : formatMoney(Number(p.price_amount), p.currency)}</p>
            {p.pricing_notes && <p className="whitespace-pre-wrap">{p.pricing_notes}</p>}
            <p className="text-sm opacity-70">Valid until {p.valid_until}</p>
          </section>
          <section>
            <h2 className="font-semibold">Terms</h2>
            <p>{p.terms}</p>
          </section>
        </>
      )}
    </article>
  );
}
