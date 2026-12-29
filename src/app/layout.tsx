import type { Metadata } from "next";
import { Inter_Tight, Outfit } from "next/font/google";
import "./globals.css";

const sans = Inter_Tight({ variable: "--font-body", subsets: ["latin"] });
const display = Outfit({ variable: "--font-heading", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "TermSlip",
  description: "AI proposals with approval built in",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html suppressHydrationWarning lang="en" className={`${sans.variable} ${display.variable} h-full antialiased`}>
      <head>
        {/* Runs before anything is painted, so a dark-mode user never sees a white flash. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))document.documentElement.classList.add("dark")}catch(e){}` }} />
      </head>
      <body suppressHydrationWarning className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
