/**
 * Remaining balance per AI provider + low-balance alerts.
 *
 * Gemini and fal.ai expose no balance API for an API key, so the owner enters the balance shown on the
 * provider's billing page at each top-up and every call made from here counts it down (estimated cost from
 * config/providers.json). ElevenLabs is read live from its subscription endpoint when a key is set.
 * In MOCK_MODE only simulated calls count; outside it only real calls do.
 */
import { and, eq, gte, sql } from "drizzle-orm";
import cfg from "@/config/providers.json";
import { env } from "@/lib/env";
import { getDb, schema } from "@/lib/db";

export type ProviderId = "gemini" | "fal" | "elevenlabs";
export const PROVIDER_IDS: ProviderId[] = ["gemini", "fal", "elevenlabs"];
export const PROVIDERS = cfg.providers;
export type Level = "ok" | "low" | "critical" | "unset";

const DAY = 86_400_000;

/** Whether calls to this provider are real (key set, not mock) — mock rows then do not count. */
export function isLive(p: ProviderId) {
  if (env.MOCK_MODE) return false;
  return Boolean({ gemini: env.GEMINI_API_KEY, fal: env.FAL_KEY, elevenlabs: env.ELEVENLABS_API_KEY }[p]);
}

/** Records one AI call. Never throws: a bookkeeping failure must not fail a render. */
export function recordUsage(p: ProviderId, amount: number, opts: { ref?: string; mock: boolean }) {
  try {
    const costUsd = p === "elevenlabs" ? amount * PROVIDERS.elevenlabs.usdPerChar : amount;
    getDb()
      .insert(schema.providerUsage)
      .values({ provider: p, amount, costUsd, ref: opts.ref ?? null, mock: opts.mock, createdAt: new Date() }) // ms precision, compared with setAt
      .run();
    void checkAlert(p).catch((e) => console.error(`[providers] alert check ${p} failed`, e));
  } catch (e) {
    console.error(`[providers] could not record ${p} usage`, e);
  }
}

export const geminiCostUsd = (inputTokens: number, outputTokens: number) =>
  (inputTokens * PROVIDERS.gemini.inputUsdPerMTok + outputTokens * PROVIDERS.gemini.outputUsdPerMTok) / 1_000_000;

export const falVideoCostUsd = (quality: "hemat" | "pro", sec: number) => PROVIDERS.fal.videoUsdPerSec[quality] * sec;

type Live = { remaining: number; limit: number; resetsAt: number | null; at: number } | { error: string; at: number };
let elevenCache: Live | null = null;

/** ElevenLabs GET /v1/user/subscription → character_limit - character_count (cached 5 minutes). */
async function elevenLabsLive(force = false): Promise<Live | null> {
  if (!isLive("elevenlabs")) return null;
  if (!force && elevenCache && Date.now() - elevenCache.at < 5 * 60_000) return elevenCache;
  try {
    const res = await fetch("https://api.elevenlabs.io/v1/user/subscription", {
      headers: { "xi-api-key": env.ELEVENLABS_API_KEY },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const d = (await res.json()) as { character_count: number; character_limit: number; next_character_count_reset_unix?: number };
    elevenCache = {
      remaining: Math.max(0, d.character_limit - d.character_count),
      limit: d.character_limit,
      resetsAt: d.next_character_count_reset_unix ? d.next_character_count_reset_unix * 1000 : null,
      at: Date.now(),
    };
  } catch (e) {
    elevenCache = { error: e instanceof Error ? e.message : String(e), at: Date.now() };
  }
  return elevenCache;
}

export type ProviderStatus = {
  id: ProviderId;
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
  level: Level;
  /** Average use per day over the last 7 days (provider unit). */
  perDay: number;
  daysLeft: number | null;
  videosLeft: number | null;
  used30d: number;
  cost30dUsd: number;
  calls30d: number;
  resetsAt: number | null;
  billingUrl: string;
};

function levelFor(remaining: number | null, threshold: number): Level {
  if (remaining === null) return "unset";
  if (remaining <= threshold * 0.25) return "critical";
  if (remaining <= threshold) return "low";
  return "ok";
}

function sumUsage(p: ProviderId, since: Date) {
  const t = schema.providerUsage;
  const row = getDb()
    .select({ amount: sql<number>`coalesce(sum(${t.amount}), 0)`, cost: sql<number>`coalesce(sum(${t.costUsd}), 0)`, calls: sql<number>`count(*)` })
    .from(t)
    .where(and(eq(t.provider, p), eq(t.mock, !isLive(p)), gte(t.createdAt, since)))
    .get();
  return { amount: Number(row?.amount ?? 0), cost: Number(row?.cost ?? 0), calls: Number(row?.calls ?? 0) };
}

export async function getProviderStatus(p: ProviderId, opts: { refreshLive?: boolean } = {}): Promise<ProviderStatus> {
  const c = PROVIDERS[p];
  const row = getDb().select().from(schema.providerBalances).where(eq(schema.providerBalances.provider, p)).get();
  const threshold = row?.lowThreshold ?? c.lowThreshold;
  const now = Date.now();
  const last7 = sumUsage(p, new Date(now - 7 * DAY));
  const last30 = sumUsage(p, new Date(now - 30 * DAY));

  let source: ProviderStatus["source"] = "none";
  let balance: number | null = null;
  let remaining: number | null = null;
  let used = 0;
  let liveError: string | null = null;
  let resetsAt: number | null = null;

  const live = p === "elevenlabs" ? await elevenLabsLive(opts.refreshLive) : null;
  if (live && "remaining" in live) {
    source = "live";
    balance = live.limit;
    remaining = live.remaining;
    resetsAt = live.resetsAt;
  } else {
    if (live && "error" in live) liveError = live.error;
    if (row) {
      source = "manual";
      balance = row.balance;
      used = sumUsage(p, row.setAt).amount;
      remaining = row.balance - used;
    }
  }

  const perDay = last7.amount / 7;
  return {
    id: p,
    label: c.label,
    role: c.role,
    unit: c.unit as "usd" | "chars",
    live: isLive(p),
    source,
    liveError,
    balance,
    setAt: row?.setAt ? row.setAt.getTime() : null,
    usedSinceSet: used,
    remaining,
    lowThreshold: threshold,
    level: levelFor(remaining, threshold),
    perDay,
    daysLeft: remaining !== null && perDay > 0 ? Math.max(0, remaining / perDay) : null,
    videosLeft: remaining !== null ? Math.max(0, Math.floor(remaining / c.perVideo)) : null,
    used30d: last30.amount,
    cost30dUsd: last30.cost,
    calls30d: last30.calls,
    resetsAt,
    billingUrl: c.billingUrl,
  };
}

export async function getAllProviderStatus(opts: { refreshLive?: boolean } = {}) {
  return Promise.all(PROVIDER_IDS.map((p) => getProviderStatus(p, opts)));
}

/** Top-up: the owner enters the balance now shown on the provider's billing page. Resets the alert. */
export function setProviderBalance(p: ProviderId, balance: number, lowThreshold: number | null, by: string) {
  const values = { balance, lowThreshold, setAt: new Date(), setBy: by, alertLevel: null, alertedAt: null };
  getDb()
    .insert(schema.providerBalances)
    .values({ provider: p, ...values })
    .onConflictDoUpdate({ target: schema.providerBalances.provider, set: values })
    .run();
}

export function formatAmount(unit: "usd" | "chars", v: number) {
  if (unit === "usd" && v > 0 && v < 0.01) return "< $0.01";
  return unit === "usd" ? `$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : `${Math.round(v).toLocaleString("id-ID")} karakter`;
}

const RANK: Record<string, number> = { low: 1, critical: 2 };

/**
 * Sends one webhook message when a provider drops to a worse level than last alerted (low → critical),
 * and remembers it so the next calls stay quiet until a top-up resets the level.
 */
export async function checkAlert(p: ProviderId) {
  const s = await getProviderStatus(p);
  let row = getDb().select().from(schema.providerBalances).where(eq(schema.providerBalances.provider, p)).get();
  if (!row && s.source === "live" && s.balance !== null) {
    // live-read provider: keep a row only to remember the last alert level
    setProviderBalance(p, s.balance, null, "live");
    row = getDb().select().from(schema.providerBalances).where(eq(schema.providerBalances.provider, p)).get();
  }
  if (!row) return; // nothing entered yet: shown as "unset" in the dashboard, never alerted
  const lvl = s.level === "low" || s.level === "critical" ? s.level : null;
  if (!lvl) {
    if (row.alertLevel) getDb().update(schema.providerBalances).set({ alertLevel: null }).where(eq(schema.providerBalances.provider, p)).run();
    return;
  }
  if ((RANK[row.alertLevel ?? ""] ?? 0) >= RANK[lvl]) return;
  getDb().update(schema.providerBalances).set({ alertLevel: lvl, alertedAt: new Date() }).where(eq(schema.providerBalances.provider, p)).run();
  const text =
    `${lvl === "critical" ? "🔴 KRITIS" : "🟡 Menipis"}: saldo ${s.label} tinggal ${formatAmount(s.unit, s.remaining ?? 0)}` +
    (s.videosLeft !== null ? ` (±${s.videosLeft} video)` : "") +
    (s.daysLeft !== null && s.daysLeft <= 365 ? `, habis dalam ±${s.daysLeft < 1 ? "<1" : Math.floor(s.daysLeft)} hari` : "") +
    `. Top up: ${s.billingUrl} lalu perbarui di ${env.APP_URL}/admin/api`;
  console.warn(`[providers] ${text}`);
  await sendAlert(text);
}

export async function sendAlert(text: string) {
  if (!env.ALERT_WEBHOOK_URL) return { sent: false as const, reason: "ALERT_WEBHOOK_URL kosong" };
  try {
    // `text` for Slack/Telegram, `content` for Discord; each ignores the other field.
    const res = await fetch(env.ALERT_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return { sent: true as const };
  } catch (e) {
    console.error("[providers] alert webhook failed", e);
    return { sent: false as const, reason: e instanceof Error ? e.message : String(e) };
  }
}
