import { z } from "zod";

export const currencies = ["NGN", "USD", "GBP", "EUR"] as const;

const required = (label: string, max = 4000) =>
  z.string().trim().min(1, `${label} is required`).max(max, `${label} is too long`);
const optional = z.string().trim().max(4000, "Too long").transform((v) => v || null);
const date = (label: string) => z.string().regex(/^\d{4}-\d{2}-\d{2}$/, `${label} is required`);

export function today(offsetDays = 0) {
  return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export const intake = z.object({
  doc_type: z.enum(["proposal", "statement_of_work", "quote"]),
  client_name: required("Client name", 200),
  client_email: z.string().trim().toLowerCase().pipe(z.email("Enter a valid client email")),
  company_name: required("Company name", 200),
  salesperson_name: required("Salesperson name", 200),
  // One day of slack covers time zones ahead of the server.
  date_of_call: date("Date of call").refine((d) => d <= today(1), "Date of call cannot be in the future"),
  client_needs_summary: required("Summary of needs"),
  project_scope: required("Project scope"),
  goals_and_objectives: optional,
  recommended_services: optional,
  proposed_timeline: optional,
  currency: z.enum(currencies),
  price_amount: z
    .string()
    .trim()
    .transform((v) => v.replaceAll(",", ""))
    .refine((v) => v === "" || /^\d{1,12}(\.\d{1,2})?$/.test(v), "Price must be a number")
    .transform((v) => (v === "" ? null : Number(v))),
  pricing_notes: optional,
  valid_until: date("Valid until").refine((d) => d >= today(), "Valid until cannot be in the past"),
});

export const byField = (issues: { path: PropertyKey[]; message: string }[]) =>
  Object.fromEntries(issues.map((issue) => [String(issue.path[0]), issue.message]));

export type Intake = z.infer<typeof intake>;

/** Gaps that code can see for itself, without asking a model. */
export function missingFlags(p: {
  price_amount: number | null;
  proposed_timeline: string | null;
  goals_and_objectives: string | null;
  recommended_services: string | null;
}) {
  return [
    p.price_amount === null && "No price was given. The pricing section will have no amount.",
    !p.proposed_timeline && "No timeline was given.",
    !p.goals_and_objectives && "No goals or objectives were given.",
    !p.recommended_services && "No services or deliverables were suggested. Check the generated list.",
  ]
    .filter((m): m is string => Boolean(m))
    .map((message) => ({ section_key: null, kind: "missing" as const, message }));
}
