"use client";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { CreditCheckModal } from "@/components/credit/CreditCheckModal";

type Ctx = { openCreditCheck: () => void; closeCreditCheck: () => void };
const UIContext = createContext<Ctx | null>(null);

/** App-wide UI state: the "Cek Kredit" modal can be opened from the header or any page. */
export function UIProvider({ children }: { children: ReactNode }) {
  const [creditOpen, setCreditOpen] = useState(false);
  const openCreditCheck = useCallback(() => setCreditOpen(true), []);
  const closeCreditCheck = useCallback(() => setCreditOpen(false), []);
  return (
    <UIContext.Provider value={{ openCreditCheck, closeCreditCheck }}>
      {children}
      <CreditCheckModal open={creditOpen} onClose={closeCreditCheck} />
    </UIContext.Provider>
  );
}

export function useUI() {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error("useUI must be used inside <UIProvider>");
  return ctx;
}
