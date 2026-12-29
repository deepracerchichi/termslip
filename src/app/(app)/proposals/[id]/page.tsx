import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { documentTypes, type DocumentType } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DeliveryPanel } from "./delivery-panel";
import { DecisionForm, FlagForm, SectionEditor, SubmitButton } from "./forms";
import { GenerateButton } from "./generate-button";

type Flag = { id: string; message: string; status: string; resolution_note: string | null };

// Generation can take a while on the host.
export const maxDuration = 120;

export default async function ProposalPage({ params }: PageProps<"/proposals/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  // Taken before the content is read: if anything changes in between, approval is refused.
  const version = await createAdminClient().rpc("proposal_hash", { p: id });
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
  const log = await supabase.from("events").select("ok, action, detail, created_at").eq("proposal_id", p.id).order("id");
  if (log.error) throw new Error(`Could not load the history: ${log.error.message}`);
  const events = log.data;

  const materialName = new Map<string, string>(p.supporting_materials.map((m: { id: string; name: string }) => [m.id, m.name]));
  const failure = events.at(-1)?.ok === false ? events.at(-1) : null;
  const reviews = await supabase.from("approvals").select("decision, comment").eq("proposal_id", p.id).order("created_at");
  if (reviews.error) throw new Error(`Could not load the reviews: ${reviews.error.message}`);
  const isOwner = user.id === p.owner_id;
  const isReviewer = user.role === "director" && !isOwner;
  const openFlags = p.flags.filter((f: Flag) => f.status === "open");
  const latest = reviews.data.at(-1);
  const deliveries = await supabase.from("deliveries")
    .select("id, recipient, status, error, created_at, revoked_at, content_hash")
    .eq("proposal_id", p.id).order("created_at", { ascending: false });
  if (deliveries.error) throw new Error(`Could not load deliveries: ${deliveries.error.message}`);
  const inFlight = deliveries.data.some((d) => d.content_hash === version.data && d.status !== "failed");
  const canSend = p.status === "approved" && (isOwner || isReviewer) && !inFlight;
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

      {latest?.decision === "returned" && p.status !== "approved" && p.status !== "sent" && (
        <p className="rounded-md border border-amber-500 p-3 text-sm">Director comment: {latest.comment}</p>
      )}

      {isOwner && <Link className="text-sm underline" href={`/proposals/${p.id}/edit`}>Edit details, price or recipient</Link>}
      {p.sections.length === 0 && isOwner && <GenerateButton proposalId={p.id} />}

      {p.flags.length > 0 && (
        <section className="rounded-md border border-amber-500 p-3">
          <h2 className="font-semibold">Needs confirmation ({openFlags.length} open)</h2>
          <ul className="space-y-2 text-sm">
            {p.flags.map((f: Flag) => (
              <li key={f.id}>
                <p className={f.status === "open" ? "" : "line-through opacity-60"}>{f.message}</p>
                {f.status === "open" ? (
                  (isOwner || isReviewer) && <FlagForm proposalId={p.id} flagId={f.id} isOwner={isOwner} />
                ) : (
                  <p className="opacity-60">{f.status}: {f.resolution_note}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {p.sections.map((s: { id: string; title: string; body: string; material_ids: string[]; lock_version: number }) => (
        <section key={s.id} className="space-y-1">
          <h2 className="font-semibold">{s.title}</h2>
          <p className="whitespace-pre-wrap">{s.body}</p>
          {isOwner && <SectionEditor proposalId={p.id} id={s.id} body={s.body} version={s.lock_version} />}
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
      {isOwner && p.sections.length > 0 && (p.status === "draft" || p.status === "changes_requested") && (
        <SubmitButton proposalId={p.id} />
      )}
      {isReviewer && p.status === "pending_approval" && version.data && <DecisionForm proposalId={p.id} hash={version.data} />}

      <DeliveryPanel proposalId={p.id} recipient={p.client_email} canSend={canSend} deliveries={deliveries.data} />
      {p.sections.length > 0 && (
        <a className="text-sm underline" href={`/proposals/${p.id}/pdf`} target="_blank">Preview PDF</a>
      )}

      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">History</summary>
        <ul className="mt-2 space-y-1">
          {events.map((e, i) => (
            <li key={i} className={e.ok ? "" : "text-red-600"}>
              {new Date(e.created_at).toLocaleString("en-GB", { timeZone: "UTC" })} UTC · {e.action.replaceAll("_", " ")}
              {e.detail?.error ? `: ${e.detail.error}` : ""}
            </li>
          ))}
        </ul>
      </details>
    </article>
  );
}
