"use client";
import type { ReactNode } from "react";
import { SessionProvider } from "./SessionProvider";
import { ToastProvider } from "./ToastProvider";
import { UIProvider } from "./UIProvider";

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <SessionProvider>
      <ToastProvider>
        <UIProvider>{children}</UIProvider>
      </ToastProvider>
    </SessionProvider>
  );
}
