/**
 * Central, typed access to environment variables.
 * MOCK_MODE=true (default when unset) keeps every external integration local.
 */
function bool(v: string | undefined, fallback: boolean) {
  if (v === undefined || v === "") return fallback;
  return ["1", "true", "yes", "on"].includes(v.toLowerCase());
}

export const env = {
  MOCK_MODE: bool(process.env.MOCK_MODE, true),
  APP_URL: process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000",
  DATABASE_PATH: process.env.DATABASE_PATH || "./data/kilatads.db",
  SESSION_SECRET: process.env.SESSION_SECRET || "dev-insecure-session-secret-change-me",
  IP_HASH_SALT: process.env.IP_HASH_SALT || "dev-ip-salt",
  ADMIN_EMAILS: (process.env.ADMIN_EMAILS || "admin@kilatads.local")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean),

  STORAGE_DRIVER: (process.env.STORAGE_DRIVER || "local") as "local" | "r2",
  QUEUE_DRIVER: (process.env.QUEUE_DRIVER || "db") as "db" | "bullmq",
  RATE_LIMIT_DRIVER: (process.env.RATE_LIMIT_DRIVER || "db") as "db" | "redis",
  WORKER_INPROCESS: bool(process.env.WORKER_INPROCESS, true),
  WORKER_CONCURRENCY: Number(process.env.WORKER_CONCURRENCY || 2),
  /** Multiplies every simulated delay in mock mode (0 = instant, 1 = realistic). */
  MOCK_DELAY_FACTOR: Number(process.env.MOCK_DELAY_FACTOR ?? 1),

  REDIS_URL: process.env.REDIS_URL || "redis://localhost:6379",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  FAL_KEY: process.env.FAL_KEY || "",
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY || "",
  /** Optional: Slack/Discord webhook or Telegram sendMessage URL (with chat_id) for low-balance alerts. */
  ALERT_WEBHOOK_URL: process.env.ALERT_WEBHOOK_URL || "",
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID || "",
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID || "",
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY || "",
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || "",
  MIDTRANS_SERVER_KEY: process.env.MIDTRANS_SERVER_KEY || "",
  MIDTRANS_IS_PRODUCTION: bool(process.env.MIDTRANS_IS_PRODUCTION, false),
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || "",
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
};

/** Server key used to sign/verify Midtrans webhooks. Mock mode uses a fixed local key. */
export function midtransServerKey() {
  return env.MIDTRANS_SERVER_KEY || (env.MOCK_MODE ? "mock-midtrans-server-key" : "");
}

/** Sleep scaled by MOCK_DELAY_FACTOR, used to simulate API latency in mock mode. */
export function mockDelay(ms: number) {
  const scaled = Math.max(0, Math.round(ms * env.MOCK_DELAY_FACTOR));
  return new Promise<void>((r) => setTimeout(r, scaled));
}
