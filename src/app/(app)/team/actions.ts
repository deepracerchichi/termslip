"use server";

import { revalidatePath } from "next/cache";
import { notFound } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { sendMail } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";

export type TeamState = { error?: string; done?: string };

// Hiding the page is not the check: every action asks again who is calling.
async function requireDirector() {
  const user = await requireUser();
  if (user.role !== "director") notFound();
  return user;
}

const invite = z.object({
  full_name: z.string().trim().min(2, "Enter their full name.").max(80),
  email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")),
  role: z.enum(["salesperson", "director"]),
});

export async function addPerson(_state: TeamState, form: FormData): Promise<TeamState> {
  const director = await requireDirector();
  const parsed = invite.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { full_name, email, role } = parsed.data;
  const admin = createAdminClient();

  // No password is chosen here, so the director never knows it.
  const created = await admin.auth.admin.createUser({ email, email_confirm: true });
  if (created.error) {
    if (created.error.code === "email_exists") return { error: "Someone with that email already has an account." };
    console.error("add person failed", created.error.message);
    return { error: `${full_name} was not added. Please try again.` };
  }
  const profile = await admin.from("profiles").insert({ id: created.data.user.id, email, full_name, role });
  if (profile.error) {
    await admin.auth.admin.deleteUser(created.data.user.id);
    console.error("add profile failed", profile.error.message);
    return { error: `${full_name} was not added. Please try again.` };
  }
  await admin.from("events").insert({ actor_id: director.id, action: "user_added", detail: { user_id: created.data.user.id, role } });
  revalidatePath("/team");

  try {
    const link = await admin.auth.admin.generateLink({ type: "recovery", email });
    if (link.error) throw new Error(link.error.message);
    await sendMail({
      to: email,
      subject: "Your KoyaSlip account",
      action: { label: "Choose your password", url: `${process.env.APP_URL}/reset?code=${link.data.properties.hashed_token}` },
      text: `Hi ${full_name},\n\n${director.fullName} added you to KoyaSlip as ${role === "director" ? "a Sales Director" : "a salesperson"}.\n\nChoose your password here:\n${process.env.APP_URL}/reset?code=${link.data.properties.hashed_token}\n\nThe link works once and is valid for 1 hour. If it has expired, use "Forgot / Reset Password" on the sign-in page.\n\nBest regards,\nKoyaSlip, for Koya Talent`,
    });
  } catch (error) {
    console.error("invite email failed", (error as Error).message);
    return { error: `${full_name} was added, but the email did not send. Ask them to use "Forgot / Reset Password".` };
  }
  return { done: `${full_name} was added and emailed a link to choose a password.` };
}

export async function setAccess(_state: TeamState, form: FormData): Promise<TeamState> {
  const director = await requireDirector();
  const id = z.uuid().safeParse(form.get("id"));
  const active = form.get("active") === "true";
  if (!id.success) return { error: "Unknown person." };
  // You cannot lock yourself out, so there is always at least one director.
  if (id.data === director.id) return { error: "You cannot remove your own access." };

  const admin = createAdminClient();
  // The profile flag closes the database to them at once; the ban stops new sign-ins.
  const profile = await admin.from("profiles").update({ active }).eq("id", id.data).select("id");
  if (profile.error || !profile.data.length) return { error: "Could not change their access." };
  const ban = await admin.auth.admin.updateUserById(id.data, { ban_duration: active ? "none" : "876000h" });
  await admin.from("events").insert({ actor_id: director.id, action: active ? "user_restored" : "user_removed", ok: !ban.error, detail: { user_id: id.data } });
  revalidatePath("/team");
  if (ban.error) console.error("ban update failed", ban.error.message);
  return ban.error ? { error: "Saved, but their sign-in setting did not update. Try again." } : { done: active ? "Access restored." : "Access removed." };
}
