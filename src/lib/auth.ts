import { redirect } from "next/navigation";
import { cache } from "react";
import { createClient } from "./supabase/server";

export type Role = "salesperson" | "director";
export type CurrentUser = { id: string; email: string; fullName: string; role: Role };

// Asks Supabase who this is, then reads the role from our own table.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("email, full_name, role, active")
    .eq("id", data.user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not load your profile: ${error.message}`);
  if (!profile?.active) return null;

  return { id: data.user.id, email: profile.email, fullName: profile.full_name, role: profile.role };
});

/** Call at the top of every page and server action that touches data. */
export async function requireUser(): Promise<CurrentUser> {
  return (await getCurrentUser()) ?? redirect("/login");
}
