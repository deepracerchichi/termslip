import { SignInForm } from "./form";

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">TermSlip</h1>
        <p className="text-sm opacity-70">AI proposals with approval built in</p>
      </div>
      <SignInForm />
    </main>
  );
}
