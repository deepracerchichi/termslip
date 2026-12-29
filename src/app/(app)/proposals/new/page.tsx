import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { today } from "@/lib/intake";
import { IntakeForm } from "./form";

export default async function NewProposal() {
  const user = await requireUser();
  if (user.role !== "salesperson") redirect("/");

  return (
    <section className="space-y-4">
      <h1 className="text-xl font-semibold">New proposal</h1>
      <IntakeForm
        defaults={{
          doc_type: "proposal",
          currency: "NGN",
          salesperson_name: user.fullName,
          date_of_call: today(),
          valid_until: today(30),
        }}
      />
    </section>
  );
}
