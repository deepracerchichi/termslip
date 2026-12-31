import { AuthShell } from "@/components/auth-shell";
import { SignInForm } from "./form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reset, removed } = await searchParams;

  return (
    <AuthShell title="Welcome">
      {reset && <p role="status" className="mb-4 text-sm text-foreground/80">Password changed. Sign in with the new one.</p>}
      {removed && <p role="alert" className="mb-4 text-sm text-red-700">Your access to KoyaSlip has been removed. Ask your Sales Director if this is a mistake.</p>}
      <SignInForm />
    </AuthShell>
  );
}
