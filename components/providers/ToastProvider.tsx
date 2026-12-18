"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { cn } from "@/lib/format";

type Tone = "success" | "error" | "info";
type Toast = { id: number; tone: Tone; title: string; description?: string };
type Ctx = { toast: (t: Omit<Toast, "id">) => void };

const ToastContext = createContext<Ctx | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const toast = useCallback((t: Omit<Toast, "id">) => {
    const id = Date.now() + Math.random();
    setItems((xs) => [...xs.slice(-3), { ...t, id }]);
    setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== id)), 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="fixed z-[60] bottom-4 left-1/2 -translate-x-1/2 sm:left-auto sm:right-4 sm:translate-x-0 flex flex-col gap-2 w-[calc(100%-2rem)] sm:w-[360px]">
        {items.map((t) => (
          <div
            key={t.id}
            role="status"
            className={cn(
              "flex items-start gap-3 rounded-md border bg-light-surface p-3.5 shadow-lg animate-pop-in",
              t.tone === "success" && "border-lime-hover/50",
              t.tone === "error" && "border-red-200",
              t.tone === "info" && "border-light-outline",
            )}
          >
            <span
              className={cn(
                "mt-0.5 w-6 h-6 shrink-0 rounded-full inline-flex items-center justify-center",
                t.tone === "success" && "bg-light-primary text-light-on-primary",
                t.tone === "error" && "bg-light-error text-light-on-error",
                t.tone === "info" && "bg-light-secondary text-light-on-secondary",
              )}
            >
              <Icon name={t.tone === "success" ? "check" : t.tone === "error" ? "priority_high" : "info"} className="text-[16px]" />
            </span>
            <div className="flex flex-col">
              <span className="font-label text-label-lg text-light-on-surface">{t.title}</span>
              {t.description ? <span className="font-body text-body-sm text-light-muted">{t.description}</span> : null}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx.toast;
}
