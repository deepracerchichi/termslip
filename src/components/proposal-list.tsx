import Link from "next/link";

export type Row = { ref: string; id: string; company: string; client: string; type: string; status: string; label: string; amount: string; updated: string; owner: string };

const tones: Record<string, string> = {
  draft: "bg-foreground/25",
  changes_requested: "bg-red-500",
  pending_approval: "bg-amber-400",
  approved: "bg-emerald-600",
  sent: "bg-foreground",
};

// One template for the headings and every row, so the columns line up.
const columns = "lg:grid lg:grid-cols-[minmax(0,2.2fr)_minmax(0,1.3fr)_minmax(0,1.2fr)_8.5rem_11rem_7rem_1.5rem] lg:items-center lg:gap-4";

export type Heading = { href: string; arrow: string };

export type Empty = { title: string; hint: string; action?: { label: string; href: string } };

export function ProposalList({ rows, empty, sort }: { rows: Row[]; empty: Empty; sort: Record<"company" | "price" | "updated", Heading> }) {
  const heading = (key: keyof typeof sort, text: string, align = "") => (
    <Link href={sort[key].href} scroll={false} className={`uppercase transition hover:text-brand ${align}`}>
      {text} <span aria-hidden className="text-brand">{sort[key].arrow}</span>
    </Link>
  );

  if (!rows.length) {
    return (
      <div className="rounded-xl border border-dashed border-foreground/20 px-6 py-12 text-center">
        <h2 className="font-display text-xl font-medium">{empty.title}</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-foreground/60">{empty.hint}</p>
        {empty.action && <Link href={empty.action.href} className="btn-secondary mt-5 inline-flex !px-4 !py-2 !text-xs">{empty.action.label}</Link>}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-[0_14px_36px_rgba(27,21,18,0.10)]">
      <div className={`band label hidden px-5 py-3.5 ${columns}`}>
        {heading("company", "Company")}<span>Client</span><span>Type</span>{heading("price", "Price", "text-right")}<span>Status</span>{heading("updated", "Updated")}<span />
      </div>
      <ul className="divide-y divide-foreground/[0.07]">
        {rows.map((r, i) => (
          <li key={r.id} className="stagger" style={{ animationDelay: `${i * 55}ms` }}>
            <Link href={`/proposals/${r.id}`} className={`group flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 text-[15.5px] transition-colors hover:bg-brand/[0.04] ${columns}`}>
              <span className="basis-full truncate text-[17px] font-medium group-hover:text-brand">{r.company}<span className="block text-[13px] font-normal tabular-nums text-foreground/45">Ref {r.ref}</span></span>
              <span className="truncate text-foreground/65">{r.client}{r.owner && <span className="block truncate text-[13px] text-foreground/45">by {r.owner}</span>}</span>
              <span className="text-foreground/65">{r.type}</span>
              <span className="tabular-nums transition-transform duration-300 ease-glide group-hover:-translate-x-1 lg:text-right">{r.amount}</span>
              <span className="flex items-center gap-2"><span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${tones[r.status] ?? tones.draft}`} />{r.label}</span>
              <span className="text-foreground/50">{r.updated}</span>
              <svg aria-hidden viewBox="0 0 16 16" className="ml-auto h-4 w-4 text-foreground/25 transition group-hover:translate-x-0.5 group-hover:text-brand" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3l5 5-5 5" /></svg>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
