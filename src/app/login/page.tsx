import { AuthShell } from "@/components/auth-shell";
import { SignInForm } from "./form";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reset } = await searchParams;

  return (
    <AuthShell title="Welcome">
      {reset && <p role="status" className="mb-4 text-sm text-foreground/80">Password changed. Sign in with the new one.</p>}
      <SignInForm />
    </AuthShell>
  );
}
