import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";
import { ForgotForm } from "./form";

export default function ForgotPage() {
  return (
    <AuthShell title="Reset password">
      <ForgotForm />
      <Link href="/login" className="mt-auto pt-6 text-center text-sm font-semibold text-brand hover:underline">Back to sign in</Link>
    </AuthShell>
  );
}
