"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { dbMessage, explainAiError } from "@/lib/errors";
import { requireUser } from "@/lib/auth";
import { documentTypes, type DocumentType } from "@/lib/documents";
import { logEvent } from "@/lib/events";
import { generateDraft, PROMPT_VERSION } from "@/lib/generation";
import { byField, intake, missingFlags } from "@/lib/intake";
import { manualDraft } from "@/lib/manual-draft";
import { isLocked } from "@/lib/status";
import { createAdminClient } from "@/lib/supabase/admin";

const MATERIAL_LIMIT = 50_000;
const DAILY_GENERATIONS = 30;

export type FormState = {
  errors: string[];
  /** Messages for particular fields, shown beside them. */
  fields?: Record<string, string>;
  values: Record<string, string>;
  attempt: number;
  /** A proposal this person already has for the same company and document type. */
  duplicate?: { id: string; status: string };
};

export async function createProposal(previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const values = Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$")),
  );
  const fail = (errors: string[], fields?: Record<string, string>) => ({ errors, fields, values, attempt: previous.attempt + 1 });
  if (user.role !== "salesperson") return fail(["Only a salesperson can create proposals."]);

  const parsed = intake.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues.map((issue) => issue.message), byField(parsed.error.issues));

  const materials: { name: string; content: string }[] = [];
  const notes = (values.notes ?? "").trim();
  if (notes) materials.push({ name: "Pasted notes", content: notes });
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    if (!/\.(txt|md)$/i.test(file.name)) return fail(["Upload a .txt or .md file."]);
    if (file.size > MATERIAL_LIMIT * 4) return fail(["The file is too large."]);
    materials.push({ name: file.name, content: await file.text() });
  }
  if (materials.some((m) => m.content.length > MATERIAL_LIMIT)) {
    return fail([`Supporting material is limited to ${MATERIAL_LIMIT.toLocaleString("en")} characters each.`]);
  }

  const admin = createAdminClient();
  // A warning, not a rule: one company can fairly have two projects. Only their own
  // proposals are compared, so nobody learns what a colleague is working on.
  if (values.anyway !== "yes") {
    const mine = await admin.from("proposals").select("id, company_name, status")
      .eq("owner_id", user.id).eq("doc_type", parsed.data.doc_type).is("archived_at", null)
      .order("updated_at", { ascending: false });
    if (mine.error) console.error("duplicate check failed", mine.error.message);
    const same = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
    const existing = mine.data?.find((p) => same(p.company_name) === same(parsed.data.company_name));
    if (existing) return { ...fail([]), duplicate: { id: existing.id, status: existing.status } };
  }
  const { data, error } = await admin
    .from("proposals")
    .insert({ ...parsed.data, owner_id: user.id, terms: documentTypes[parsed.data.doc_type].terms })
    .select("id")
    .single();
  if (error) {
    console.error("create proposal failed", error.message);
    return fail(["The proposal could not be saved. Please try again."]);
  }
  if (materials.length) {
    const saved = await admin
      .from("supporting_materials")
      .insert(materials.map((m) => ({ ...m, proposal_id: data.id })));
    if (saved.error) {
      // Better no proposal than one that silently lost its material.
      await admin.from("proposals").delete().eq("id", data.id);
      console.error("save material failed", saved.error.message);
      return fail(["The supporting material could not be saved. Please try again."]);
    }
  }
  await logEvent({ proposalId: data.id, actorId: user.id, action: "created" });
  // The draft is written straight away, the way they chose. If it fails, the proposal is
  // already saved and its page shows why, with both options still there.
  const draftNow = new FormData();
  draftNow.set("proposalId", data.id);
  if (values.drafter === "claude") await generate({ error: "" }, draftNow);
  if (values.drafter === "manual") await writeWithoutAi({ error: "" }, draftNow);
  redirect(`/proposals/${data.id}`);
}

export async function generate(_state: { error: string }, form: FormData): Promise<{ error: string }> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const admin = createAdminClient();

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const used = await admin
    .from("events")
    .select("id", { count: "exact", head: true })
    .eq("actor_id", user.id)
    .in("action", ["generated", "section_regenerated", "generation_failed"])
    .gte("created_at", since);
  if (used.error) return { error: "Could not check your daily limit. Please try again." };
  if ((used.count ?? 0) >= DAILY_GENERATIONS) return { error: "Daily generation limit reached." };

  // Claim the proposal so a double click cannot start two paid calls.
  const stale = new Date(Date.now() - 5 * 60_000).toISOString();
  const claim = await admin
    .from("proposals")
    .update({ generating_since: new Date().toISOString() })
    .eq("id", proposalId)
    .eq("owner_id", user.id)
    .or(`generating_since.is.null,generating_since.lt.${stale}`)
    .select("*, sections(id), supporting_materials(id, name, content)")
    .maybeSingle();
  if (claim.error) return { error: "Could not start generation. Please try again." };
  if (!claim.data) return { error: "A draft is already being generated, or this is not your proposal." };

  const p = claim.data;
  try {
    if (p.sections.length) return { error: "This proposal already has content." };
    const draft = await generateDraft({
      docType: p.doc_type as DocumentType,
      facts: {
        client_name: p.client_name,
        company_name: p.company_name,
        client_needs_summary: p.client_needs_summary,
        project_scope: p.project_scope,
        goals_and_objectives: p.goals_and_objectives,
        recommended_services: p.recommended_services,
      },
      materials: p.supporting_materials,
    });
    const saved = await admin.rpc("save_generation", {
      p: proposalId,
      actor: user.id,
      new_sections: draft.sections,
      new_flags: [...missingFlags(p), ...draft.gaps],
      used_model: draft.model,
      used_prompt: PROMPT_VERSION,
      usage: draft.usage,
    });
    if (saved.error) throw new Error(`The draft could not be saved: ${saved.error.message}`);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    await logEvent({ proposalId, actorId: user.id, action: "generation_failed", ok: false, detail: { error: message } });
    console.error("generation failed", message);
    return { error: `No draft was written. ${explainAiError(message)}` };
  } finally {
    const released = await admin.from("proposals").update({ generating_since: null }).eq("id", proposalId);
    if (released.error) console.error("release lock failed", released.error.message);
    revalidatePath(`/proposals/${proposalId}`);
  }
  return { error: "" };
}

export async function regenerateSection(
  _state: { error: string; previous?: string },
  form: FormData,
): Promise<{ error: string; previous?: string }> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const sectionId = String(form.get("sectionId"));
  const admin = createAdminClient();

  const since = new Date(Date.now() - 86_400_000).toISOString();
  const used = await admin.from("events").select("id", { count: "exact", head: true })
    .eq("actor_id", user.id).in("action", ["generated", "section_regenerated", "generation_failed"]).gte("created_at", since);
  if (used.error) return { error: "Could not check your daily limit. Please try again." };
  if ((used.count ?? 0) >= DAILY_GENERATIONS) return { error: "Daily generation limit reached." };

  const found = await admin.from("proposals").select("*, sections(*), supporting_materials(id, name, content)")
    .eq("id", proposalId).eq("owner_id", user.id).order("position", { referencedTable: "sections" }).maybeSingle();
  const p = found.data;
  const section = p?.sections.find((s: { id: string }) => s.id === sectionId);
  if (!p || !section) return { error: "This is not your proposal." };
  // Checked before the paid call. The database would refuse the save anyway.
  if (isLocked(p.status)) return { error: "This document is locked." };

  try {
    const draft = await generateDraft({
      docType: p.doc_type as DocumentType,
      facts: {
        client_name: p.client_name,
        company_name: p.company_name,
        client_needs_summary: p.client_needs_summary,
        project_scope: p.project_scope,
        goals_and_objectives: p.goals_and_objectives,
        recommended_services: p.recommended_services,
      },
      materials: p.supporting_materials,
      revise: {
        key: section.key,
        instruction: String(form.get("instruction") ?? "").trim().slice(0, 500),
        document: p.sections.map((s: { title: string; body: string }) => ({ title: s.title, body: s.body })),
      },
    });
    const saved = await admin.rpc("regenerate_section", {
      section: sectionId,
      actor: user.id,
      new_body: draft.sections[0].body,
      new_material_ids: draft.sections[0].material_ids,
      new_flags: draft.gaps,
      seen_version: Number(form.get("version")),
      used_model: draft.model,
      used_prompt: PROMPT_VERSION,
      usage: draft.usage,
    });
    if (saved.error) throw new Error(saved.error.message);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    await logEvent({ proposalId, actorId: user.id, action: "generation_failed", ok: false, detail: { error: message, section: section.key } });
    revalidatePath(`/proposals/${proposalId}`);
    console.error("rewrite failed", message);
    return { error: `Your text is unchanged. ${explainAiError(message)}` };
  }
  revalidatePath(`/proposals/${proposalId}`);
  return { error: "", previous: section.body };
}

export async function writeWithoutAi(_state: { error: string }, form: FormData): Promise<{ error: string }> {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const admin = createAdminClient();
  const proposal = await admin.from("proposals").select("*").eq("id", proposalId).eq("owner_id", user.id).maybeSingle();
  if (!proposal.data) return { error: "This is not your proposal." };

  const p = proposal.data;
  const saved = await admin.rpc("save_generation", {
    p: proposalId,
    actor: user.id,
    new_sections: manualDraft(p.doc_type as DocumentType, p),
    new_flags: missingFlags(p),
    used_model: null,
    used_prompt: null,
    usage: {},
  });
  revalidatePath(`/proposals/${proposalId}`);
  return { error: saved.error ? dbMessage(saved.error, "The draft was not created. Please try again.") : "" };
}
