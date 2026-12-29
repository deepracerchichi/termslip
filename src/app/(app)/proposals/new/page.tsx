import { Words } from "@/components/words";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Hero, Page } from "@/components/hero";
import { today } from "@/lib/intake";
import { IntakeForm } from "./form";

// Creating also writes the draft, which can take a while on the host.
export const maxDuration = 120;

export default async function NewProposal() {
  const user = await requireUser();
  if (user.role !== "salesperson") redirect("/");

  return (
    <>
      <Hero>
        <h1 className="font-display text-4xl font-medium tracking-[-0.03em]"><Words text="New proposal" /></h1>
        <p className="mt-1 text-foreground/60">Four short steps. Nothing is sent to anyone yet.</p>
      </Hero>
      <Page>
      <IntakeForm
        defaults={{
          doc_type: "proposal",
          currency: "NGN",
          salesperson_name: user.fullName,
          date_of_call: today(),
          valid_until: today(30),
        }}
      />
      </Page>
    </>
  );
}
