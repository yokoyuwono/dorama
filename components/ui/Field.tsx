import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";
import { Icon } from "./Icon";

export const inputClass =
  "w-full rounded-md border border-light-outline bg-light-surface px-3.5 py-2.5 font-body text-body-md text-light-on-surface placeholder:text-light-muted transition-colors duration-state-change focus:outline-none focus:border-light-secondary focus:ring-2 focus:ring-light-secondary/10 disabled:bg-light-surface-container disabled:text-light-muted aria-[invalid=true]:border-light-error";

export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="font-label text-label-md text-light-on-surface">
        {label}
        {required ? <span className="text-light-error"> *</span> : null}
      </label>
      {children}
      {error ? (
        <p role="alert" className="inline-flex items-center gap-1 font-body text-body-sm text-light-error">
          <Icon name="error" className="text-[15px]" />
          {error}
        </p>
      ) : hint ? (
        <p className="font-body text-body-sm text-light-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...rest} />;
}

export function Textarea({ className, ...rest }: ComponentProps<"textarea">) {
  return <textarea className={cn(inputClass, "resize-none", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: ComponentProps<"select">) {
  return (
    <select className={cn(inputClass, "appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9", className)} {...rest}>
      {children}
    </select>
  );
}
