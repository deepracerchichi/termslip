import Link from "next/link";
import { Problem } from "@/components/problem";

export default function NotFound() {
  return (
    <Problem title="Page not found" text="It may have been deleted, or your account may not have access to it.">
      <Link className="btn-primary" href="/">Back to proposals</Link>
    </Problem>
  );
}
