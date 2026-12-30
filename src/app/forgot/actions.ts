"use server";

import { after } from "next/server";
import { z } from "zod";
import { sendMail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

const PER_HOUR = 3;

async function sendResetLink(email: string) {
  const admin = createAdminClient();
  const person = await admin.from("profiles").select("id").eq("email", email).eq("active", true).maybeSingle();
  if (!person.data) return;

  const since = new Date(Date.now() - 3_600_000).toISOString();
  const recent = await admin.from("events").select("id", { count: "exact", head: true })
    .eq("actor_id", person.data.id).eq("action", "password_reset_requested").gte("created_at", since);
  if (recent.error || (recent.count ?? 0) >= PER_HOUR) return;
  await admin.from("events").insert({ actor_id: person.data.id, action: "password_reset_requested" });

  // Supabase makes the one-time token; we send it through our own mailbox.
  const link = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (link.error) throw new Error(link.error.message);
  await sendMail({
    to: email,
    subject: "Reset your TermSlip password",
    action: { label: "Choose a new password", url: `${process.env.APP_URL}/reset?code=${link.data.properties.hashed_token}` },
    text: `Use this link to choose a new password. It works once and is valid for 1 hour.\n\n${process.env.APP_URL}/reset?code=${link.data.properties.hashed_token}\n\nIf you did not ask for this, ignore this email.`,
  });
}

export async function requestReset(_state: { sent: boolean }, form: FormData) {
  const email = z.email().safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  // Done after replying, so the response is the same, and as fast, for unknown emails.
  if (email.success) {
    after(() => sendResetLink(email.data).catch((error) => console.error("reset email failed", error.message)));
  }
  return { sent: true };
}
