import type { ComponentProps } from "react";
import { cn } from "@/lib/format";

/** Bordered surface card. tone="muted" = soft-gray #F8FAFC surface. */
export function Card({ tone = "plain", className, ...rest }: ComponentProps<"div"> & { tone?: "plain" | "muted" | "lime" }) {
  return (
    <div
      className={cn(
        "rounded-lg border",
        tone === "plain" && "bg-light-surface border-light-outline",
        tone === "muted" && "bg-light-surface-card border-light-outline",
        tone === "lime" && "bg-lime-soft border-lime-hover/40",
        className,
      )}
      {...rest}
    />
  );
}
