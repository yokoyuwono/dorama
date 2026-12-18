"use client";
import { useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";

export type ProviderLevel = "ok" | "low" | "critical" | "unset";
export type ProviderStatus = {
  id: "gemini" | "fal" | "elevenlabs";
  label: string;
  role: string;
  unit: "usd" | "chars";
  live: boolean;
  source: "live" | "manual" | "none";
  liveError: string | null;
  balance: number | null;
  setAt: number | null;
  usedSinceSet: number;
  remaining: number | null;
  lowThreshold: number;
  level: ProviderLevel;
  perDay: number;
  daysLeft: number | null;
  videosLeft: number | null;
  used30d: number;
  cost30dUsd: number;
  calls30d: number;
  resetsAt: number | null;
  billingUrl: string;
};
export type ProvidersResp = { providers: ProviderStatus[]; mock: boolean; webhook: boolean };

/**
 * One shared poll of /api/admin/providers (every 5 minutes) for the admin banner, the menu dots and the
 * "Saldo API" page, so they never disagree and the endpoint is hit once per tab.
 */
let state: { data: ProvidersResp | null; error: string | null } = { data: null, error: null };
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let inflight: Promise<void> | null = null;

export function refreshProviders(opts: { live?: boolean } = {}) {
  inflight ??= api<ProvidersResp>(`/api/admin/providers${opts.live ? "?refresh=1" : ""}`)
    .then((data) => void (state = { data, error: null }))
    .catch((e: unknown) => void (state = { ...state, error: e instanceof Error ? e.message : "Gagal memuat" }))
    .finally(() => {
      inflight = null;
      subs.forEach((f) => f());
    });
  return inflight;
}

function subscribe(f: () => void) {
  subs.add(f);
  if (subs.size === 1) {
    if (!state.data) void refreshProviders();
    timer = setInterval(() => void refreshProviders(), 5 * 60_000);
  }
  return () => {
    subs.delete(f);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

const noSubscribe = () => () => {};

/** Pass enabled=false (non-admin) to skip fetching entirely. */
export function useProviders(enabled = true) {
  const snap = useSyncExternalStore(
    enabled ? subscribe : noSubscribe,
    () => state,
    () => state,
  );
  return enabled ? snap : { data: null, error: null };
}

/** Worst level among providers that have a balance: drives the banner and the menu dot. */
export function worstLevel(list: ProviderStatus[] | undefined): "low" | "critical" | null {
  if (!list) return null;
  if (list.some((p) => p.level === "critical")) return "critical";
  if (list.some((p) => p.level === "low")) return "low";
  return null;
}

export function fmtAmount(unit: "usd" | "chars", v: number) {
  if (unit === "usd" && v > 0 && v < 0.01) return "< $0.01";
  return unit === "usd"
    ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : `${Math.round(v).toLocaleString("id-ID")} karakter`;
}
