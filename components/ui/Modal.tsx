"use client";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/format";
import { Icon } from "./Icon";

/**
 * Accessible modal: portal, dimmed backdrop, Esc / backdrop click to close, focus returned on close,
 * body scroll locked. On mobile it becomes a bottom sheet.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  size = "md",
  dismissible = true,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  dismissible?: boolean;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const t = setTimeout(() => {
      const panel = panelRef.current;
      const el =
        panel?.querySelector<HTMLElement>("[data-autofocus]") ??
        panel?.querySelector<HTMLElement>("input, textarea, select, button:not([data-close])");
      (el ?? panelRef.current)?.focus();
    }, 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && dismissible) onClose();
      if (e.key === "Tab" && panelRef.current) {
        const f = panelRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled]), textarea, select, [tabindex]:not([tabindex="-1"])');
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
  }, [open, dismissible, onClose]);

  if (!open || typeof document === "undefined") return null;

  const widths = { sm: "sm:max-w-[420px]", md: "sm:max-w-[520px]", lg: "sm:max-w-[760px]", xl: "sm:max-w-[960px]" };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-gutter-lg">
      <div className="absolute inset-0 bg-light-secondary/50 backdrop-blur-[2px] animate-fade-in" onClick={dismissible ? onClose : undefined} aria-hidden="true" />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={cn(
          "relative w-full max-h-[92dvh] overflow-y-auto bg-light-surface border border-light-outline shadow-2xl rounded-t-xl sm:rounded-xl animate-pop-in focus:outline-none",
          widths[size],
          className,
        )}
      >
        {title || dismissible ? (
          <div className="sticky top-0 z-10 flex items-start justify-between gap-gutter-md bg-light-surface/95 backdrop-blur px-gutter-lg pt-gutter-lg pb-gutter-sm">
            <div className="flex flex-col gap-1">
              {title ? (
                <h2 id={titleId} className="font-headline text-headline-md text-light-on-surface">
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p id={descId} className="font-body text-body-md text-light-muted">
                  {description}
                </p>
              ) : null}
            </div>
            {dismissible ? (
              <button
                type="button"
                data-close
                onClick={onClose}
                aria-label="Tutup"
                className="shrink-0 w-9 h-9 rounded-full inline-flex items-center justify-center text-light-muted hover:text-light-on-surface hover:bg-light-surface-container transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-secondary"
              >
                <Icon name="close" className="text-[20px]" />
              </button>
            ) : null}
          </div>
        ) : null}
        <div className="px-gutter-lg pb-gutter-lg">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
