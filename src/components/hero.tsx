import { GlyphField } from "./glyph-field";

// The sign-in page's frame, as a band across the top of each screen.
export function Hero({ children, wide = false }: { children: React.ReactNode; wide?: boolean }) {
  const node = "pointer-events-none absolute left-1/2 z-10 h-2 w-2 -translate-x-1/2 rounded-full bg-[#fdf9d6] ring-[10px] ring-ink";

  return (
    <div className="relative overflow-hidden bg-ink px-5 py-16 md:px-28">
      <div aria-hidden className="absolute inset-y-0 left-1/2 w-[1.5px] -translate-x-1/2 bg-[#fbf1a0]/40" />
      <GlyphField cardId="hero-card" />
      <div className={`relative mx-auto w-full ${wide ? "max-w-3xl" : "max-w-xl"}`}>
        <div aria-hidden className="pointer-events-none absolute -inset-[14px] rounded-[18px] border-[1.5px] border-[#fbf1a0]/55" />
        <span aria-hidden className={`${node} -top-[17px]`} />
        <span aria-hidden className={`${node} -bottom-[17px]`} />
        <div id="hero-card" className="relative animate-rise rounded-xl bg-surface px-6 py-7 text-center md:px-8">
          {children}
        </div>
      </div>
    </div>
  );
}

export const Page = ({ children }: { children: React.ReactNode }) => (
  <div className="reveal mx-auto w-full max-w-6xl px-5 pt-12 md:pl-28 md:pr-10">{children}</div>
);
