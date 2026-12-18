"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";

export type SessionUser = {
  id: string;
  email: string | null;
  whatsapp: string | null;
  name: string | null;
  role: "user" | "admin";
  credits: number;
};

type Ctx = {
  user: SessionUser | null;
  loading: boolean;
  mockMode: boolean;
  /** "Video Pertama" offer still open for this visitor (no paid order yet). */
  firstOrderEligible: boolean;
  /** Re-fetch /api/me (call after payment, render, login, refund). */
  refresh: () => Promise<SessionUser | null>;
  setUser: (u: SessionUser | null) => void;
  logout: () => Promise<void>;
};

const SessionContext = createContext<Ctx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mockMode, setMockMode] = useState(true);
  const [firstOrderEligible, setFirstOrderEligible] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ user: SessionUser | null; mockMode: boolean; firstOrderEligible?: boolean }>("/api/me");
      setUser(r.user);
      setMockMode(r.mockMode);
      setFirstOrderEligible(r.firstOrderEligible !== false);
      return r.user;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial session fetch
    refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ user, loading, mockMode, firstOrderEligible, refresh, setUser, logout }),
    [user, loading, mockMode, firstOrderEligible, refresh, logout],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside <SessionProvider>");
  return ctx;
}
