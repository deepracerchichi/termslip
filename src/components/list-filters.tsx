"use client";

import { DateInput } from "./date-input";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef } from "react";

export type Filters = { q: string; type: string; currency: string; min: string; max: string; from: string; to: string };

// A plain GET form, so it works without JavaScript; with it, results update as you go.
export function ListFilters({ values, show, sort, active }: { values: Filters; show: string; sort: string; active: boolean }) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const apply = (form: HTMLFormElement, wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const chosen = [...new FormData(form)].filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "");
      router.replace(`/?${new URLSearchParams(chosen)}`, { scroll: false });
    }, wait);
  };

  const input = "block w-full min-w-0 bg-transparent text-[15px] !outline-none";
  const field = (name: keyof Filters, label: string, props: React.InputHTMLAttributes<HTMLInputElement>, width = "") => (
    <label className={`box ${width}`}>
      <span className="label">{label}</span>
      {props.type === "date" ? (
        <DateInput name={name} defaultValue={values[name]} onChange={(e) => apply(e.currentTarget.form!, 500)} className={input} />
      ) : (
        <input name={name} defaultValue={values[name]} onChange={(e) => apply(e.currentTarget.form!, 500)} className={input} {...props} />
      )}
    </label>
  );

  return (
    <form action="/" onSubmit={(e) => { e.preventDefault(); apply(e.currentTarget, 0); }} className="mb-4">
      {/* Status is chosen with the tiles above; it is carried along here. */}
      <input type="hidden" name="show" value={show} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_6.5rem_repeat(2,minmax(0,1fr))]">
        {field("q", "Search", { type: "search", placeholder: "Company or client" }, "col-span-2 md:col-span-2 lg:col-span-1")}
        <label className="box">
          <span className="label">Type</span>
          <select name="type" defaultValue={values.type} onChange={(e) => apply(e.currentTarget.form!, 0)} className={input}>
            <option value="">All types</option>
            <option value="proposal">Proposal</option>
            <option value="statement_of_work">Statement of work</option>
            <option value="quote">Quote</option>
          </select>
        </label>
        <label className="box">
          <span className="label">Currency</span>
          <select name="currency" defaultValue={values.currency} onChange={(e) => apply(e.currentTarget.form!, 0)} className={input}>
            <option value="">Any</option>
            {["NGN", "USD", "GBP", "EUR"].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </label>
        {field("min", "Min price", { inputMode: "numeric", placeholder: "0" })}
        {field("max", "Max price", { inputMode: "numeric", placeholder: "Any" })}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {field("from", "Updated from", { type: "date" }, "w-44")}
        {field("to", "Updated to", { type: "date" }, "w-44")}
        {/* On narrow screens there are no column headings to sort by. */}
        <label className="box w-44 lg:hidden">
          <span className="label">Sort</span>
          <select name="sort" defaultValue={sort} onChange={(e) => apply(e.currentTarget.form!, 0)} className={input}>
            <option value="">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="price_high">Price, high to low</option>
            <option value="price_low">Price, low to high</option>
            <option value="company">Company, A to Z</option>
          </select>
        </label>
        <Link href={show === "archived" ? "/?show=all" : "/?show=archived"} className="ml-auto text-sm text-foreground/60 underline-offset-4 hover:text-brand hover:underline">{show === "archived" ? "Back to proposals" : "View archived"}</Link>
        {active && <Link href={show ? `/?show=${show}` : "/"} scroll={false} className="text-sm text-brand underline-offset-4 hover:underline">Clear filters</Link>}
      </div>
    </form>
  );
}
