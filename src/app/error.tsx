"use client";

import { useEffect } from "react";
import { Problem } from "@/components/problem";

export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <Problem
      title="Something went wrong"
      // The digest matches the entry in the server log.
      text={`This page could not be loaded. Anything already saved is safe. Check your connection and try again.${error.digest ? ` Error reference: ${error.digest}` : ""}`}
    >
      <button className="btn-primary" onClick={() => retry()}>Try again</button>
    </Problem>
  );
}
