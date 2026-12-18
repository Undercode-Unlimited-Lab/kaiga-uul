import * as React from "react";
import { cn } from "@/lib/utils";

export function Badge({
  className,
  variant = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { variant?: "neutral" | "accent" | "success" }) {
  const styles =
    variant === "accent"
      ? "border-[var(--accent-text)] text-[var(--accent-text)] bg-[var(--surface)]"
      : variant === "success"
        ? "border-[var(--ok-ink)] text-[var(--ok-ink)] bg-[var(--ok-bg)]"
        : "border-[var(--border)] text-[var(--ink)] bg-[var(--surface-alt)]";

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-sm border px-2 py-0.5 text-xs font-semibold tabular-nums",
        styles,
        className
      )}
      {...props}
    />
  );
}
