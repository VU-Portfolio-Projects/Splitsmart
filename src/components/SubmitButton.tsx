"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { cx } from "./ui";

/** A submit button that shows progress and can't be double-tapped while its form is sending. */
export function SubmitButton({ children, kind = "primary", className, pendingLabel, name, value }: { children: ReactNode; kind?: "primary" | "settle" | "secondary" | "danger" | "ghost"; className?: string; pendingLabel?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name={name} value={value} disabled={pending} aria-busy={pending} className={cx("btn", `btn-${kind}`, className)}>
      {pending && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
