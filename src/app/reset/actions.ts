"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export async function choosePassword(_state: { error: string }, form: FormData) {
  const password = String(form.get("password") ?? "");
  if (password.length < 12) return { error: "Use at least 12 characters." };
  if (password !== String(form.get("confirm") ?? "")) return { error: "The two passwords do not match." };

  const supabase = await createClient();
  // The token is used only when this form is submitted, so email scanners cannot spend it.
  const verified = await supabase.auth.verifyOtp({ type: "recovery", token_hash: String(form.get("code") ?? "") });
  if (verified.error) return { error: "This link has expired or was already used. Ask for a new one." };
  const changed = await supabase.auth.updateUser({ password });
  await supabase.auth.signOut();
  if (changed.error) {
    console.error("password change failed", changed.error.code, changed.error.message);
    const reason = changed.error.code === "same_password" ? "That is your current password."
      : changed.error.code === "weak_password" ? "That password is too easy to guess."
      : "Your password was not changed.";
    // The link is used up by now, so a new one is needed.
    return { error: `${reason} Ask for a new link and try again.` };
  }
  redirect("/login?reset=1");
}
