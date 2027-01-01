import Link from "next/link";
import { Hero, Page } from "@/components/hero";
import { ListFilters } from "@/components/list-filters";
import { Words } from "@/components/words";
import { ProposalList } from "@/components/proposal-list";
import { requireUser } from "@/lib/auth";
import { documentTypes, type DocumentType } from "@/lib/documents";
import { formatMoney } from "@/lib/money";
import { reference, shortDate, statusLabels } from "@/lib/status";
import { createClient } from "@/lib/supabase/server";

const PER_PAGE = 8;

const groups = [
  { show: "draft", title: "Drafts", statuses: ["draft", "changes_requested"] },
  { show: "pending_approval", title: "Waiting", statuses: ["pending_approval"] },
  { show: "approved", title: "Approved", statuses: ["approved"] },
  { show: "sent", title: "Sent", statuses: ["sent"] },
];

const tabs: Record<string, [string, string]> = {
  draft: ["Drafts", "Still being written, including any sent back for changes."],
  pending_approval: ["Waiting for approval", "These need the Sales Director's sign-off."],
  approved: ["Approved", "Signed off and ready to send."],
  sent: ["Sent", "With the client."],
  archived: ["Archived", "Put away, with every record kept. Open one to restore it."],
};

const sorts: Record<string, { column: string; ascending: boolean }> = {
  company_desc: { column: "company_name", ascending: false },
  oldest: { column: "updated_at", ascending: true },
  price_high: { column: "price_amount", ascending: false },
  price_low: { column: "price_amount", ascending: true },
  company: { column: "company_name", ascending: true },
};

export default async function Dashboard({ searchParams }: PageProps<"/">) {
  const user = await requireUser();
  const params = await searchParams;
  const one = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : "");
  const supabase = await createClient();
  const director = user.role === "director";

  // No owner filter anywhere here: row level security decides which rows come back.
  const statuses = ["draft", "changes_requested", "pending_approval", "approved", "sent"];
  const totals = await Promise.all(
    statuses.map((status) => supabase.from("proposals").select("id", { count: "exact", head: true }).eq("status", status).is("archived_at", null)),
  );
  const count = (...wanted: string[]) => wanted.reduce((sum, s) => sum + (totals[statuses.indexOf(s)].count ?? 0), 0);

  // A director lands on what is waiting for them.
  const show = one("show") || (director && count("pending_approval") ? "pending_approval" : "all");
  const q = one("q").trim().slice(0, 100);
  const type = one("type") in documentTypes ? one("type") : "";
  const sort = one("sort") in sorts ? one("sort") : "";
  const amount = (key: string) => (/^\d{1,12}(\.\d{1,2})?$/.test(one(key).replaceAll(",", "")) ? one(key).replaceAll(",", "") : "");
  const day = (key: string) => (/^\d{4}-\d{2}-\d{2}$/.test(one(key)) && !Number.isNaN(Date.parse(one(key))) ? one(key) : "");
  const min = amount("min");
  const max = amount("max");
  const from = day("from");
  const to = day("to");
  // Prices in different currencies cannot be compared, so a price range needs one.
  const currency = ["NGN", "USD", "GBP", "EUR"].includes(one("currency")) ? one("currency") : min || max ? "NGN" : "";
  const filters = { q, type, currency, min, max, from, to };
  const group = groups.find((g) => g.show === show);
  const wanted = Math.max(1, Math.floor(Number(one("page"))) || 1);

  const find = (page: number) => {
    let query = supabase
      .from("proposals")
      .select("id, doc_type, company_name, client_name, status, updated_at, price_amount, currency, salesperson_name", { count: "exact" });
    query = show === "archived" ? query.not("archived_at", "is", null) : query.is("archived_at", null);
    if (group) query = query.in("status", group.statuses);
    if (type) query = query.eq("doc_type", type);
    if (currency) query = query.eq("currency", currency);
    if (min) query = query.gte("price_amount", Number(min));
    if (max) query = query.lte("price_amount", Number(max));
    // Days are whole days in Lagos (UTC+1), and the end date is included.
    if (from) query = query.gte("updated_at", `${from}T00:00:00+01:00`);
    if (to) query = query.lte("updated_at", `${to}T23:59:59.999+01:00`);
    // Characters that mean something to the filter syntax are dropped from the search.
    const term = q.replace(/[,()"\\%*]/g, " ").trim();
    if (term) query = query.or(`company_name.ilike.%${term}%,client_name.ilike.%${term}%`);
    const order = sorts[sort] ?? { column: "updated_at", ascending: false };
    return query
      .order(order.column, { ascending: order.ascending, nullsFirst: false })
      .order("id")
      .range((page - 1) * PER_PAGE, page * PER_PAGE - 1);
  };

  let page = wanted;
  let found = await find(page);
  // Past the last page (an old link, or filters changed): go back to the first.
  if (found.error?.code === "PGRST103") found = await find((page = 1));
  if (found.error) throw new Error(`Could not load proposals: ${found.error.message}`);
  const total = found.count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const url = (change: Record<string, string>) =>
    `/?${new URLSearchParams(Object.entries({ ...filters, show, sort, ...change }).filter(([, v]) => v))}`;
  const link = (to: number) => url({ page: String(to) });
  // Clicking a heading sorts by it; clicking again reverses the order.
  const heading = (first: string, second: string, up: string) => ({
    href: url({ sort: sort === first ? second : first }),
    arrow: sort === first ? (up === first ? "↑" : "↓") : sort === second ? (up === second ? "↑" : "↓") : "",
  });
  const headings = {
    company: heading("company", "company_desc", "company"),
    price: heading("price_high", "price_low", "price_low"),
    updated: sort === "" ? { href: url({ sort: "oldest" }), arrow: "↓" } : { href: url({ sort: "" }), arrow: sort === "oldest" ? "↑" : "" },
  };
  const filtered = Object.values(filters).some(Boolean);

  // An empty list says why: there is nothing here at all, or the filters hid it.
  const clear = { label: "Clear filters", href: show ? `/?show=${show}` : "/" };
  const blank: Record<string, [string, string]> = {
    all: ["No proposals yet", director ? "They appear here as your team creates them." : "Turn your call notes into your first one."],
    draft: ["No drafts", director ? "Proposals your team is still writing appear here." : "Proposals you are writing, or that come back for changes, appear here."],
    pending_approval: director ? ["You're all caught up", "Nothing is waiting for your approval."] : ["Nothing waiting for approval", "Proposals you submit stay here until the director decides."],
    approved: ["Nothing ready to send", "Approved proposals stay here until they are sent."],
    sent: ["Nothing sent yet", "Proposals appear here once they have gone to the client."],
    archived: ["Nothing archived", "Archived proposals are kept here and can be restored."],
  };
  // The archive has no running count, so there it depends on whether anything is filtering.
  const nothingHere = show === "archived" ? !filtered : count(...(group?.statuses ?? statuses)) === 0;
  const [emptyTitle, emptyHint] = nothingHere ? blank[show] ?? blank.all : ["No matching proposals", "Try a different search, or clear the filters."];
  const empty = {
    title: emptyTitle,
    hint: emptyHint,
    action: !nothingHere ? clear : !director && (show === "all" || show === "draft") ? { label: "New proposal", href: "/proposals/new" } : undefined,
  };

  // One sentence that says what needs doing next.
  const some = (n: number, rest: [string, string]) => `${n} ${n === 1 ? `proposal ${rest[0]}` : `proposals ${rest[1]}`}.`;
  const waiting = count("pending_approval");
  const returned = count("changes_requested");
  const ready = count("approved");
  const drafts = count("draft");
  const next = director
    ? waiting ? some(waiting, ["is waiting on your sign-off", "are waiting on your sign-off"]) : "Nothing is waiting on you."
    : returned ? some(returned, ["came back for changes", "came back for changes"])
    : ready ? some(ready, ["is approved and ready to send", "are approved and ready to send"])
    : drafts ? some(drafts, ["is still in draft", "are still in draft"])
    : "Your next proposal starts here.";

  // The main page greets; each tab is named after what it lists.
  const tab = tabs[one("show")];
  const title = tab ? tab[0] : `Welcome, ${user.fullName.split(" ")[0]}`;

  const pager = "btn-secondary !px-4 !py-2 !text-xs";

  return (
    <>
      <Hero wide>
        <h1 className="font-display text-4xl font-medium leading-none tracking-[-0.03em] md:text-5xl"><Words key={title} text={title} /></h1>
        <p className="mt-3 text-foreground/60">{tab ? tab[1] : next}</p>
        {/* A tab is about one status only, so the other counts belong to the main page. */}
        {!tab && <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {groups.map((g) => (
            <Link
              key={g.show}
              href={group?.show === g.show ? "/?show=all" : `/?show=${g.show}`}
              aria-current={group?.show === g.show ? "true" : undefined}
              className="stat rounded-lg border border-line px-3 py-3 transition hover:border-brand aria-[current=true]:border-brand aria-[current=true]:bg-brand/5"
            >
              <span className="block font-display text-3xl font-light tabular-nums">{count(...g.statuses)}</span>
              <span className="label">{g.title}</span>
            </Link>
          ))}
        </div>}
      </Hero>
      <Page>
        {/* The key resets the boxes when a tile or the menu changes the filters. */}
        <ListFilters key={`${show}|${sort}|${filtered}`} values={filters} show={show} sort={sort} active={filtered} />
        <ProposalList
          sort={headings}
          empty={empty}
          rows={found.data.map((p) => ({
            id: p.id,
            ref: reference(p.id),
            company: p.company_name,
            client: p.client_name,
            type: documentTypes[p.doc_type as DocumentType].label,
            status: p.status,
            label: statusLabels[p.status] ?? p.status,
            amount: p.price_amount === null ? "—" : formatMoney(Number(p.price_amount), p.currency),
            updated: shortDate(p.updated_at),
            owner: director ? p.salesperson_name : "",
          }))}
        />
        {total > 0 && (
          <nav aria-label="Pages" className="mt-4 flex items-center justify-between gap-3 text-sm text-foreground/55">
            <p>{(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, total)} of {total}</p>
            <div className="flex items-center gap-3">
              {page > 1 ? <Link className={pager} href={link(page - 1)} scroll={false}>Previous</Link> : <span className={`${pager} opacity-40`}>Previous</span>}
              <span>Page {page} of {pages}</span>
              {page < pages ? <Link className={pager} href={link(page + 1)} scroll={false}>Next</Link> : <span className={`${pager} opacity-40`}>Next</span>}
            </div>
          </nav>
        )}
      </Page>
    </>
  );
}
