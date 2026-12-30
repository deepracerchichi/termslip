"use client";

import { useState } from "react";

// A boxed input with its label inside. Password fields get a show/hide button.
export function Field({ label, type, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  const password = type === "password";

  return (
    <div className="box relative h-[59px]">
      <label className="block cursor-text">
        <span className="block text-[10.5px] font-medium uppercase leading-4 tracking-[0.945px] text-muted">{label}</span>
        <input {...input} type={password && shown ? "text" : type} className={`mt-0.5 block h-[21px] w-full bg-transparent text-[15px] !outline-none ${password ? "pr-12" : ""}`} />
      </label>
      {password && (
        <button type="button" onClick={() => setShown(!shown)} aria-pressed={shown} className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-muted hover:text-brand">
          {shown ? "Hide" : "Show"}
        </button>
      )}
    </div>
  );
}

export const authButton = "btn-primary h-[49px] w-full";
