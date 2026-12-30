"use client";

import "./globals.css";

// Only used if the outermost layout itself fails.
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <h1 className="text-2xl font-medium">Something went wrong</h1>
          <p className="mt-2">Anything already saved is safe.</p>
          <button className="btn-primary mt-5" onClick={() => retry()}>Try again</button>
        </div>
      </body>
    </html>
  );
}
