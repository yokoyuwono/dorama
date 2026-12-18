/**
 * Local SQLite schema (Drizzle). Mirrors supabase/migrations/001_init.sql
 * (PostgreSQL, production) with a few local-only helper tables.
 */
import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";
import { sql } from "drizzle-orm";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" }).notNull().default(sql`(unixepoch() * 1000)`);

export const users = sqliteTable("users", {
  id: id(),
  email: text("email").unique(),
  whatsapp: text("whatsapp").unique(),
  name: text("name"),
  role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
  credits: integer("credits").notNull().default(0),
  referredByCode: text("referred_by_code"),
  referralLockedUntil: integer("referral_locked_until", { mode: "timestamp_ms" }),
  signupIpHash: text("signup_ip_hash"),
  createdAt: createdAt(),
});

export const creditLedger = sqliteTable(
  "credit_ledger",
  {
    id: id(),
    userId: text("user_id").notNull().references(() => users.id),
    amount: integer("amount").notNull(),
    /** 'topup_qris' | 'subscription_monthly' | 'subscription_expire' | 'render_video' | 'render_image' | 'system_refund' | 'admin_grant' | 'admin_deduct' */
    reason: text("reason").notNull(),
    referenceId: text("reference_id"),
    balanceAfter: integer("balance_after"),
    createdAt: createdAt(),
  },
  (t) => [index("credit_ledger_user_idx").on(t.userId)],
);

export const transactions = sqliteTable(
  "transactions",
  {
    id: id(),
    orderId: text("order_id").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id),
    packageCode: text("package_code").notNull(),
    billingType: text("billing_type", { enum: ["retail", "annual"] }).notNull().default("retail"),
    grossAmount: integer("gross_amount").notNull(),
    discountAmount: integer("discount_amount").notNull().default(0),
    netAmount: integer("net_amount").notNull(),
    credits: integer("credits").notNull(),
    promoCode: text("promo_code"),
    affiliateCode: text("affiliate_code"),
    contact: text("contact"),
    buyerIpHash: text("buyer_ip_hash"),
    /** 'pending' | 'settlement' | 'expire' | 'failed' */
    status: text("status").notNull().default("pending"),
    qrString: text("qr_string"),
    qrUrl: text("qr_url"),
    previewId: text("preview_id"),
    midtransPayload: text("midtrans_payload", { mode: "json" }),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    settledAt: integer("settled_at", { mode: "timestamp_ms" }),
  },
  (t) => [index("transactions_user_idx").on(t.userId)],
);

export const subscriptions = sqliteTable("subscriptions", {
  id: id(),
  userId: text("user_id").notNull().references(() => users.id),
  planCode: text("plan_code").notNull(),
  monthlyCredits: integer("monthly_credits").notNull(),
  transactionId: text("transaction_id"),
  status: text("status").notNull().default("active"),
  currentPeriodEnd: integer("current_period_end", { mode: "timestamp_ms" }).notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
});

export const renderJobs = sqliteTable(
  "render_jobs",
  {
    id: id(),
    userId: text("user_id").references(() => users.id),
    ipHash: text("ip_hash"),
    /** 'free_preview' | 'image_pack' | 'video_hemat' | 'video_pro' */
    jobType: text("job_type").notNull(),
    /** pricing action code, e.g. video_hemat_10 */
    actionCode: text("action_code"),
    /** 'queued' | 'processing' | 'completed' | 'failed' */
    status: text("status").notNull().default("queued"),
    /** 0..4 — index of the current pipeline stage shown in the UI */
    progressStep: integer("progress_step").notNull().default(0),
    progressLabel: text("progress_label"),
    creditsCharged: integer("credits_charged").notNull().default(0),
    inputData: text("input_data", { mode: "json" }).notNull().$type<Record<string, unknown>>(),
    scriptOutput: text("script_output", { mode: "json" }).$type<Record<string, unknown>>(),
    outputUrls: text("output_urls", { mode: "json" }).$type<Record<string, unknown>>(),
    errorMessage: text("error_message"),
    retryCount: integer("retry_count").notNull().default(0),
    /** free preview this render was created from */
    parentId: text("parent_id"),
    /** admin autopilot batch id */
    batchId: text("batch_id"),
    runAfter: integer("run_after", { mode: "timestamp_ms" }),
    lockedAt: integer("locked_at", { mode: "timestamp_ms" }),
    refundedAt: integer("refunded_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
    startedAt: integer("started_at", { mode: "timestamp_ms" }),
    completedAt: integer("completed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("render_jobs_status_idx").on(t.status),
    index("render_jobs_user_idx").on(t.userId),
    index("render_jobs_batch_idx").on(t.batchId),
  ],
);

export const affiliates = sqliteTable("affiliates", {
  id: id(),
  userId: text("user_id").notNull().unique().references(() => users.id),
  code: text("code").notNull().unique(),
  /** 'general' | 'partner' */
  tier: text("tier").notNull().default("general"),
  payoutBank: text("payout_bank"),
  payoutAccount: text("payout_account"),
  payoutName: text("payout_name"),
  createdAt: createdAt(),
});

export const referralClicks = sqliteTable(
  "referral_clicks",
  {
    id: id(),
    affiliateId: text("affiliate_id").notNull().references(() => affiliates.id),
    ipHash: text("ip_hash"),
    landingPath: text("landing_path"),
    createdAt: createdAt(),
  },
  (t) => [index("referral_clicks_aff_idx").on(t.affiliateId)],
);

export const commissions = sqliteTable(
  "commissions",
  {
    id: id(),
    affiliateId: text("affiliate_id").notNull().references(() => affiliates.id),
    transactionId: text("transaction_id").notNull().unique().references(() => transactions.id),
    buyerUserId: text("buyer_user_id"),
    packageCode: text("package_code"),
    netAmount: integer("net_amount").notNull().default(0),
    rate: integer("rate_bps").notNull().default(0),
    commissionAmount: integer("commission_amount").notNull(),
    /** 'holding' | 'available' | 'requested' | 'paid' */
    status: text("status").notNull().default("holding"),
    availableAt: integer("available_at", { mode: "timestamp_ms" }).notNull(),
    withdrawalId: text("withdrawal_id"),
    createdAt: createdAt(),
  },
  (t) => [index("commissions_aff_idx").on(t.affiliateId)],
);

export const withdrawals = sqliteTable("withdrawals", {
  id: id(),
  affiliateId: text("affiliate_id").notNull().references(() => affiliates.id),
  amount: integer("amount").notNull(),
  /** bank / e-wallet name, e.g. BCA, DANA */
  method: text("method").notNull(),
  account: text("account").notNull(),
  accountName: text("account_name").notNull(),
  /** 'requested' | 'paid' | 'rejected' */
  status: text("status").notNull().default("requested"),
  createdAt: createdAt(),
  paidAt: integer("paid_at", { mode: "timestamp_ms" }),
});

export const otpCodes = sqliteTable(
  "otp_codes",
  {
    id: id(),
    contact: text("contact").notNull(),
    codeHash: text("code_hash").notNull(),
    attempts: integer("attempts").notNull().default(0),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    consumedAt: integer("consumed_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [index("otp_contact_idx").on(t.contact)],
);

export const rateLimits = sqliteTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull().default(0),
    resetAt: integer("reset_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [uniqueIndex("rate_limits_key_idx").on(t.key)],
);

/** One row per paid AI call (real or mock), the source for "remaining balance" per provider. */
export const providerUsage = sqliteTable(
  "provider_usage",
  {
    id: id(),
    provider: text("provider", { enum: ["gemini", "fal", "elevenlabs"] }).notNull(),
    /** In the provider's unit: USD for gemini/fal, characters for elevenlabs. */
    amount: real("amount").notNull(),
    /** Estimated USD, for every provider (characters converted with config). */
    costUsd: real("cost_usd").notNull().default(0),
    ref: text("ref"),
    mock: integer("mock", { mode: "boolean" }).notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("provider_usage_idx").on(t.provider, t.createdAt)],
);

/** Balance the owner entered at the last top-up; remaining = balance - usage since setAt. */
export const providerBalances = sqliteTable("provider_balances", {
  provider: text("provider").primaryKey(),
  balance: real("balance").notNull(),
  lowThreshold: real("low_threshold"),
  setAt: integer("set_at", { mode: "timestamp_ms" }).notNull(),
  setBy: text("set_by"),
  /** Last level a notification was sent for ("low" | "critical"), reset by a top-up. */
  alertLevel: text("alert_level"),
  alertedAt: integer("alerted_at", { mode: "timestamp_ms" }),
});

export type User = typeof users.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
export type RenderJob = typeof renderJobs.$inferSelect;
export type Affiliate = typeof affiliates.$inferSelect;
export type Commission = typeof commissions.$inferSelect;
export type Withdrawal = typeof withdrawals.$inferSelect;
