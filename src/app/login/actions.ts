"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const credentials = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(1).max(200),
});

export type SignInState = { error: string; email: string };

export async function signIn(_previous: SignInState, form: FormData): Promise<SignInState> {
  const email = String(form.get("email") ?? "");
  const parsed = credentials.safeParse({ email, password: form.get("password") });
  // One message for every failure, so it does not reveal which emails exist.
  const failed = { error: "Email or password is incorrect.", email };
  if (!parsed.success) return failed;

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.status === 429) return { error: "Too many attempts. Wait a minute and try again.", email };
    if (error.code === "invalid_credentials") return failed;
    if (error.code === "user_banned") return { error: "This account can no longer sign in. Ask your Sales Director.", email };
    console.error("sign-in failed", { code: error.code, status: error.status });
    return { error: "Sign-in is not working right now. Please try again.", email };
  }
  redirect("/");
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
