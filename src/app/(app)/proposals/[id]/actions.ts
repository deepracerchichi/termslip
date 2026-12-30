"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { documentTypes } from "@/lib/documents";
import { dbMessage } from "@/lib/errors";
import { logEvent } from "@/lib/events";
import { byField, intake, missingFlags } from "@/lib/intake";
import { notify } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";
import type { FormState } from "../actions";

export type ActionState = { error: string };
const done = (proposalId: string) => {
  revalidatePath(`/proposals/${proposalId}`);
  return { error: "" };
};

// Every rule about who may do what is enforced again inside these database functions.
export async function saveSection(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const { error } = await createAdminClient().rpc("save_section", {
    section: String(form.get("sectionId")),
    actor: user.id,
    new_body: String(form.get("body") ?? "").replaceAll("\r\n", "\n").trim().slice(0, 20_000),
    seen_version: Number(form.get("version")),
  });
  return error ? { error: dbMessage(error, "Your changes were not saved. Please try again.") } : done(proposalId);
}

export async function closeFlag(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const { error } = await createAdminClient().rpc("close_flag", {
    flag: String(form.get("flagId")),
    actor: user.id,
    note: String(form.get("note") ?? "").slice(0, 1000),
  });
  return error ? { error: dbMessage(error, "The item was not closed. Please try again.") } : done(proposalId);
}

export async function submitForApproval(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const { error } = await createAdminClient().rpc("submit_proposal", { p: proposalId, actor: user.id });
  if (error) return { error: dbMessage(error, "It was not submitted. Please try again.") };
  await notify(proposalId, user.id, "submitted");
  return done(proposalId);
}

export async function decide(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const decision = form.get("decision") === "approved" ? "approved" : "returned";
  const note = String(form.get("note") ?? "").trim().slice(0, 2000);
  const { error } = await createAdminClient().rpc("decide_proposal", {
    p: proposalId,
    actor: user.id,
    decision,
    reviewed_hash: String(form.get("reviewedHash")),
    note: note || null,
  });
  if (error) return { error: dbMessage(error, "Your decision was not saved. Please try again.") };
  await notify(proposalId, user.id, decision, note);
  return done(proposalId);
}

export async function setArchived(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const proposalId = String(form.get("proposalId"));
  const { error } = await createAdminClient().rpc("set_archived", { p: proposalId, actor: user.id, archived: form.get("archived") === "yes" });
  return error ? { error: dbMessage(error, "That did not work. Please try again.") } : done(proposalId);
}

export async function deleteDraft(_state: ActionState, form: FormData) {
  const user = await requireUser();
  const { error } = await createAdminClient().rpc("delete_draft", { p: String(form.get("proposalId")), actor: user.id });
  if (error) return { error: dbMessage(error, "The draft was not deleted. Please try again.") };
  redirect("/");
}

export async function updateDetails(previous: FormState, form: FormData): Promise<FormState> {
  const user = await requireUser();
  const proposalId = String(form.get("proposal_id"));
  const values = Object.fromEntries(
    [...form.entries()].filter((e): e is [string, string] => typeof e[1] === "string" && !e[0].startsWith("$")),
  );
  const fail = (errors: string[], fields?: Record<string, string>) => ({ errors, fields, values, attempt: previous.attempt + 1 });
  const parsed = intake.safeParse(values);
  if (!parsed.success) return fail(parsed.error.issues.map((issue) => issue.message), byField(parsed.error.issues));

  // The document type decides the sections, so it cannot change after creation.
  const { doc_type, ...fields } = parsed.data;
  const admin = createAdminClient();
  // Kept so we can tell whether the written text still uses the old wording.
  const before = await admin.from("proposals")
    .select("company_name, client_name, proposed_timeline, client_needs_summary, project_scope, goals_and_objectives, recommended_services, sections(body)")
    .eq("id", proposalId).eq("owner_id", user.id).maybeSingle();
  const updated = await admin
    .from("proposals")
    .update({ ...fields, terms: documentTypes[doc_type].terms })
    .eq("id", proposalId)
    .eq("owner_id", user.id)
    .eq("doc_type", doc_type)
    .select("id, sections(id)")
    .maybeSingle();
  // The database says why when the document is locked.
  if (updated.error?.code === "P0001") return fail([updated.error.message]);
  if (updated.error || !updated.data) return fail(["The changes could not be saved."]);

  // Re-run the code checks, so a flag disappears once its field is filled in.
  const automatic = missingFlags({
    price_amount: null,
    proposed_timeline: null,
    goals_and_objectives: null,
    recommended_services: null,
  }).map((f) => f.message);
  if (updated.data.sections.length) {
    await admin.from("flags").delete().eq("proposal_id", proposalId).eq("status", "open").in("message", automatic);
    const closed = await admin.from("flags").select("message").eq("proposal_id", proposalId).neq("status", "open");
    const known = new Set(closed.data?.map((f) => f.message));
    // Changing a detail does not rewrite the text, so point out where the old value remains.
    const text = (before.data?.sections ?? []).map((s) => s.body).join("\n");
    const stale = (["company_name", "client_name", "proposed_timeline"] as const).flatMap((key) => {
      const old = before.data?.[key];
      const now = fields[key];
      if (!old || old === now) return [];
      // "Acme" to "Acme Ltd": ignore the new wording, which contains the old.
      const rest = now?.includes(old) ? text.replaceAll(now, "") : text;
      if (!rest.includes(old)) return [];
      return [{ section_key: null, kind: "unsupported" as const, message: `The written sections still say "${old}". Update them to match the details.` }];
    });
    const missing = [...missingFlags(fields), ...stale].filter((f) => !known.has(f.message));
    if (missing.length) {
      const added = await admin.from("flags").insert(missing.map((f) => ({ ...f, proposal_id: proposalId })));
      if (added.error) return fail(["Saved, but the missing-information checks failed. Save again."]);
    }
    // These answers shape the writing, which is never rewritten behind your back.
    const written = {
      client_needs_summary: "summary of needs",
      project_scope: "project scope",
      goals_and_objectives: "goals",
      recommended_services: "services",
    } as const;
    const plain = (value: string | null | undefined) => (value ?? "").replaceAll("\r\n", "\n");
    const changed = (Object.keys(written) as (keyof typeof written)[])
      .filter((key) => before.data && plain(before.data[key]) !== plain(fields[key]))
      .map((key) => written[key]);
    if (changed.length) {
      const message = `You changed the ${changed.join(", ")} after the draft was written. The text has not changed, so edit or rewrite the sections that use it.`;
      await admin.from("flags").delete().eq("proposal_id", proposalId).eq("status", "open").eq("message", message);
      const added = await admin.from("flags").insert({ proposal_id: proposalId, section_key: null, kind: "unsupported", message });
      if (added.error) return fail(["Saved, but the check on the written text failed. Save again."]);
    }
  }
  await logEvent({ proposalId, actorId: user.id, action: "details_edited" });
  redirect(`/proposals/${proposalId}`);
}
