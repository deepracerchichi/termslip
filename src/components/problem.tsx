// One look for "something is wrong" pages, readable by staff and clients alike.
export function Problem({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main className="grid min-h-[70dvh] flex-1 place-items-center p-6">
      <div className="max-w-md rounded-2xl border border-foreground/10 bg-surface px-8 py-10 text-center">
        <h1 className="font-display text-3xl font-medium tracking-[-0.03em]">{title}</h1>
        <p className="mt-3 text-foreground/70">{text}</p>
        {children && <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>}
      </div>
    </main>
  );
}
