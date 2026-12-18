import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";
import { Icon } from "./Icon";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "dark" | "outline" | "ghost" | "soft" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-gutter-xs rounded-full font-label transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-light-primary text-light-on-primary hover:bg-lime-hover",
  dark: "bg-light-secondary text-light-on-secondary hover:bg-light-on-surface-container",
  outline: "bg-light-surface text-light-on-surface border border-light-outline hover:border-light-outline-strong hover:bg-light-surface-card",
  ghost: "bg-transparent text-light-muted hover:text-light-on-surface hover:bg-light-surface-container",
  soft: "bg-lime-soft text-light-on-primary-container hover:bg-light-primary",
  danger: "bg-light-error text-light-on-error hover:bg-red-700",
};

const sizes: Record<ButtonSize, string> = {
  sm: "px-3 py-1.5 text-label-md",
  md: "px-gutter-lg py-2 text-label-lg",
  lg: "px-gutter-xl py-3 text-label-lg",
};

export function buttonClass(variant: ButtonVariant = "primary", size: ButtonSize = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type CommonProps = { variant?: ButtonVariant; size?: ButtonSize; icon?: string; iconRight?: string; loading?: boolean; children?: ReactNode };

export function Button({ variant, size, icon, iconRight, loading, children, className, disabled, type = "button", ...rest }: CommonProps & ComponentProps<"button">) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Spinner className="text-[1.15em]" /> : icon ? <Icon name={icon} className="text-[1.2em]" /> : null}
      {children}
      {iconRight && !loading ? <Icon name={iconRight} className="text-[1.2em]" /> : null}
    </button>
  );
}

export function ButtonLink({ variant, size, icon, iconRight, children, className, ...rest }: CommonProps & ComponentProps<typeof Link>) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {icon ? <Icon name={icon} className="text-[1.2em]" /> : null}
      {children}
      {iconRight ? <Icon name={iconRight} className="text-[1.2em]" /> : null}
    </Link>
  );
}
