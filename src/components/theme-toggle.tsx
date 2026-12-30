"use client";

// The icon is chosen by CSS, so the server and browser always render the same markup.
export function ThemeToggle({ className = "" }: { className?: string }) {
  const toggle = () => {
    const dark = document.documentElement.classList.toggle("dark");
    localStorage.setItem("theme", dark ? "dark" : "light");
  };

  return (
    <button type="button" onClick={toggle} aria-label="Switch between light and dark" title="Light / dark" className={`group grid h-10 w-10 place-items-center rounded-lg border border-current/25 transition hover:border-brand hover:text-brand ${className}`}>
      <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5 transition duration-500 ease-glide group-hover:rotate-45 [.dark_&]:hidden" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.500 4 8 8 0 1 0 20 14.500z" /></svg>
      <svg aria-hidden viewBox="0 0 24 24" className="hidden h-5 w-5 transition duration-500 ease-glide group-hover:rotate-45 [.dark_&]:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="4.200" /><path d="M12 2.500v2M12 19.500v2M2.500 12h2M19.500 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400" /></svg>
    </button>
  );
}
