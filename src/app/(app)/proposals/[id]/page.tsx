import { Words } from "@/components/words";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Hero, Page } from "@/components/hero";
import { explainFailure } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { documentTypes, type DocumentType } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { isLocked, reference, shortDate, statusLabels } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { DeliveryPanel } from "./delivery-panel";
import { DecisionForm, FlagForm, ProposalTidy, RegenerateForm, SectionEditor, SubmitButton } from "./forms";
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
  // Read together: each is a round trip to the database. Row level security returns
  // nothing for a proposal this user may not see.
  const [proposal, log, reviews, deliveries] = await Promise.all([
    supabase
      .from("proposals")
      .select("*, sections(*), flags(*), supporting_materials(id, name)")
      .eq("id", id)
      .order("position", { referencedTable: "sections" })
      .maybeSingle(),
    // The log has no foreign key to proposals (it outlives them), so it is read separately.
    supabase.from("events").select("ok, action, detail, created_at").eq("proposal_id", id).order("id"),
    supabase.from("approvals").select("decision, comment").eq("proposal_id", id).order("created_at"),
    supabase.from("deliveries")
      .select("id, recipient, status, error, created_at, revoked_at, content_hash")
      .eq("proposal_id", id).order("created_at", { ascending: false }),
  ]);
  const { data: p, error } = proposal;
  if (error && error.code !== "22P02") throw new Error(`Could not load the proposal: ${error.message}`);
  if (!p) notFound();
  if (log.error) throw new Error(`Could not load the history: ${log.error.message}`);
  if (reviews.error) throw new Error(`Could not load the reviews: ${reviews.error.message}`);
  if (deliveries.error) throw new Error(`Could not load deliveries: ${deliveries.error.message}`);
  const events = log.data;

  const materialName = new Map<string, string>(p.supporting_materials.map((m: { id: string; name: string }) => [m.id, m.name]));
  const failure = events.at(-1)?.ok === false ? events.at(-1) : null;
  const archived = Boolean(p.archived_at);
  // Archived proposals are read-only until restored.
  const isOwner = user.id === p.owner_id && !archived;
  const mayTidy = user.id === p.owner_id || user.role === "director";
  const isReviewer = user.role === "director" && user.id !== p.owner_id && !archived;
  const openFlags = p.flags.filter((f: Flag) => f.status === "open");
  const latest = reviews.data.at(-1);
  const inFlight = deliveries.data.some((d) => d.content_hash === version.data && d.status !== "failed" && !d.revoked_at);
  const locked = isLocked(p.status);
  const canEdit = isOwner && !locked;
  const canDelete = isOwner && p.status === "draft" && !deliveries.data.length && !events.some((e) => e.action === "submitted");
  const canSend = (p.status === "approved" || p.status === "sent") && (isOwner || isReviewer) && !inFlight;
  const cost = events.reduce((sum, e) => sum + Number(e.detail?.cost_usd ?? 0), 0);

  const hasDraft = p.sections.length > 0;
  const editable = p.status === "draft" || p.status === "changes_requested";
  const canSubmit = isOwner && hasDraft && editable;
  const canDecide = isReviewer && p.status === "pending_approval" && Boolean(version.data);
  const stages = ["Draft", "Approval", "Approved", "Sent"];
  const stage = { pending_approval: 1, approved: 2, sent: 3 }[p.status as string] ?? 0;
  const open = openFlags.length;
  const nextStep = archived ? "Archived. Restore it to work on it again."
    : !hasDraft
    ? isOwner ? "Create the draft to get started." : "No draft has been written yet."
    : canDecide ? "Read it through, then approve it or send it back."
    : p.status === "pending_approval" ? "Waiting for the Sales Director. It is locked until they decide."
    : p.status === "approved" ? canSend ? "Approved and ready to send." : "Approved."
    : p.status === "sent" ? canSend ? "The link was revoked. You can send a new one." : "Sent to the client."
    : !isOwner ? "Still being written."
    : p.sections.some((s: { body: string }) => s.body.includes("[TO COMPLETE")) ? "Fill in the parts marked TO COMPLETE."
    : open ? `Close ${open} open ${open === 1 ? "item" : "items"}, then submit it.`
    : p.status === "changes_requested" ? "Make the changes, then submit it again."
    : "Read it through, then submit it for approval.";
  const heading = "font-display text-xl font-medium";
  const card = "rounded-xl border border-foreground/10 bg-surface p-5";
  const when = (value: string) => `${new Date(value).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" })} UTC`;

  return (
    <article>
      <Hero wide>
        <p className="label !text-brand">{documentTypes[p.doc_type as DocumentType].label}</p>
        <h1 className="mt-1 break-words font-display text-4xl font-medium leading-none tracking-[-0.03em] md:text-5xl"><Words text={p.company_name} /></h1>
        <p className="mt-1 break-words text-sm text-foreground/60">{p.client_name} · {p.client_email} · Ref {reference(p.id)}</p>
        <ol aria-label={`Status: ${statusLabels[p.status] ?? p.status}`} className="mt-6 flex gap-2 text-left">
          {stages.map((name, i) => (
            <li key={name} className="flex-1" aria-current={i === stage ? "step" : undefined}>
              <span className={`block h-1 rounded-full ${i <= stage ? "bg-brand" : "bg-foreground/10"}`} />
              <span className={`label mt-2 ${i === stage ? "!text-foreground" : ""}`}>{name}</span>
            </li>
          ))}
        </ol>
      </Hero>

      <Page>
        <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <aside className="space-y-4 lg:order-2">
            <section className={`${card} space-y-4`}>
              <div>
                <h2 className="label">Next step</h2>
                <p className="mt-1 font-display text-xl leading-snug">{nextStep}</p>
                {canEdit && p.status === "approved" && <p className="mt-2 text-sm text-foreground/60">Any edit cancels the approval.</p>}
              </div>
              {canSubmit && <SubmitButton proposalId={p.id} />}
              {canDecide && <DecisionForm proposalId={p.id} hash={version.data} />}
              <DeliveryPanel proposalId={p.id} recipient={p.client_email} canSend={canSend} deliveries={deliveries.data} />
              <div className="flex flex-wrap gap-2">
                {canEdit && <Link className="btn-secondary !px-3 !py-2 !text-xs" href={`/proposals/${p.id}/edit`}>Edit details</Link>}
                {hasDraft && <a className="btn-secondary !px-3 !py-2 !text-xs" href={`/proposals/${p.id}/pdf`} target="_blank">Preview PDF</a>}
              </div>
              {mayTidy && <ProposalTidy proposalId={p.id} company={p.company_name} archived={archived} canDelete={canDelete} />}
            </section>

            {p.flags.length > 0 && (
              <section className={`rounded-xl border p-5 ${open ? "border-amber-400 bg-amber-50" : "border-foreground/10 bg-surface"}`}>
                <h2 className="label">Needs confirmation · {open} open</h2>
                <ul className="mt-3 space-y-4 text-sm">
                  {p.flags.map((f: Flag) => (
                    <li key={f.id}>
                      <p className={f.status === "open" ? "" : "text-foreground/45 line-through"}>{f.message}</p>
                      {f.status === "open" ? (
                        (canEdit || (isReviewer && p.status !== "sent")) && <FlagForm proposalId={p.id} flagId={f.id} isOwner={isOwner} />
                      ) : (
                        <p className="mt-1 text-foreground/55">{f.status === "resolved" ? "Resolved" : "Accepted"}: {f.resolution_note}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <details className={`${card} text-sm`}>
              <summary className="label cursor-pointer">History</summary>
              <ul className="mt-3 space-y-2">
                {events.map((e, i) => (
                  <li key={i} className={e.ok ? "" : "text-red-700"}>
                    <span className="block">{e.action.replaceAll("_", " ")}{e.detail?.error ? `: ${explainFailure(e.action, String(e.detail.error))}` : ""}</span>
                    {!e.ok && e.detail?.error && (
                      <span className="block break-words text-xs text-foreground/55">Technical detail: {e.detail.technical ?? e.detail.error}</span>
                    )}
                    <span className="text-xs text-foreground/45">{when(e.created_at)}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 border-t border-foreground/10 pt-3 text-xs text-foreground/45">AI cost ${cost.toFixed(4)}</p>
            </details>
          </aside>

          <div className="min-w-0 space-y-4">
            {failure && (
              <div role="alert" className="flex gap-3 rounded-xl border border-foreground/10 border-l-4 border-l-red-600 bg-surface p-4">
                <svg aria-hidden viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-red-600" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4l9 16H3zM12 10v4M12 17h.01" /></svg>
                <div className="min-w-0">
                  <p className="font-medium">Last attempt failed</p>
                  <p className="mt-0.5 text-sm text-foreground/70">{explainFailure(failure.action, String(failure.detail?.error ?? ""))}</p>
                  <p className="mt-1.5 text-xs text-foreground/45">{when(failure.created_at)}</p>
                </div>
              </div>
            )}
            {latest?.decision === "returned" && editable && (
              <p className="rounded-xl border border-amber-400 bg-amber-50 p-4 text-sm"><span className="label">Director comment</span>{latest.comment}</p>
            )}

            {!hasDraft ? (
              <section className="rounded-xl border border-dashed border-foreground/20 bg-surface px-5 py-12 text-center">
                <h2 className={heading}>No draft yet</h2>
                <p className="mx-auto mb-6 mt-1 max-w-sm text-sm text-foreground/60">Let AI write a first version from the form, or start from your own answers.</p>
                {isOwner && <GenerateButton proposalId={p.id} />}
              </section>
            ) : (
              <div>
                <div className="space-y-8 rounded-t-xl border border-b-0 border-foreground/10 bg-surface p-6 md:p-10">
                  {p.sections.map((s: { id: string; key: string; title: string; body: string; material_ids: string[]; lock_version: number }) => (
                    <section key={s.id} className="space-y-2">
                      <h2 className={heading}>{s.title}</h2>
                      <p className="whitespace-pre-wrap leading-relaxed">{s.body}</p>
                      {s.material_ids.length > 0 && (
                        <p className="text-xs text-foreground/45">From supporting material: {s.material_ids.map((m: string) => materialName.get(m)).join(", ")}</p>
                      )}
                      {canEdit && (
                        <div className="flex flex-wrap items-start gap-x-3 gap-y-2 has-[details[open]]:flex-col has-[details[open]]:items-stretch">
                          <SectionEditor proposalId={p.id} id={s.id} section={s.key} body={s.body} version={s.lock_version} />
                          <RegenerateForm proposalId={p.id} id={s.id} version={s.lock_version} />
                        </div>
                      )}
                    </section>
                  ))}
                  <section className="grid gap-4 border-y border-dashed border-foreground/20 py-6 sm:grid-cols-3">
                    <div><h2 className="label">Price</h2><p className="mt-1 font-display text-2xl">{p.price_amount === null ? "To be confirmed" : formatMoney(Number(p.price_amount), p.currency)}</p></div>
                    <div><h2 className="label">Timeline</h2><p className="mt-1 font-display text-2xl">{p.proposed_timeline ?? "To be confirmed"}</p></div>
                    <div><h2 className="label">Valid until</h2><p className="mt-1 font-display text-2xl">{shortDate(p.valid_until)}</p></div>
                    {p.pricing_notes && <p className="whitespace-pre-wrap text-sm text-foreground/60 sm:col-span-3">{p.pricing_notes}</p>}
                  </section>
                  <section className="space-y-2">
                    <h2 className={heading}>Terms</h2>
                    <p className="leading-relaxed">{p.terms}</p>
                  </section>
                </div>
                <div aria-hidden className="h-3 bg-surface [mask:conic-gradient(from_-45deg_at_bottom,#0000,#000_1deg_89deg,#0000_90deg)_50%/16px_100%]" />
              </div>
            )}
          </div>
        </div>
      </Page>
    </article>
  );
}
