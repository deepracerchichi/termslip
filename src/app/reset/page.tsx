import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ResetForm } from "./form";

export const metadata: Metadata = { title: "KoyaSlip", referrer: "no-referrer" };

export default async function ResetPage({ searchParams }: PageProps<"/reset">) {
  const { code } = await searchParams;
  return (
    <AuthShell title="New password">
      {typeof code === "string" && code ? (
        <ResetForm code={code} />
      ) : (
        <p role="alert" className="text-center text-sm">This link is incomplete. Open the whole link from your email, or ask for a new one.</p>
      )}
      <Link href="/forgot" className="mt-auto pt-6 text-center text-sm font-semibold text-brand hover:underline">Ask for a new link</Link>
    </AuthShell>
  );
}
