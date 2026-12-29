import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "TermSlip", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { code } = await searchParams;
  return (
    <AuthShell title="New password">
      <ResetForm code={typeof code === "string" ? code : ""} />
      <Link href="/forgot" className="mt-auto pt-6 text-center text-sm font-semibold text-brand hover:underline">Ask for a new link</Link>
    </AuthShell>
  );
}
