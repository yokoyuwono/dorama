-- ============================================================================
-- KilatAds AI — Supabase / PostgreSQL schema (production)
-- Mirrors PRD §6 plus the tables the app needs beyond it (subscriptions,
-- withdrawals, referral_clicks, otp_codes). Local development uses the
-- equivalent SQLite schema in lib/db/schema.ts.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Users -------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE,
  whatsapp TEXT UNIQUE,
  name TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  credits INTEGER NOT NULL DEFAULT 0 CHECK (credits >= 0),
  referred_by_code TEXT,
  referral_locked_until TIMESTAMPTZ,
  signup_ip_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_contact_present CHECK (email IS NOT NULL OR whatsapp IS NOT NULL)
);

-- 2. Credit Ledger (audit trail wajib) ----------------------------------------
CREATE TABLE IF NOT EXISTS credit_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL, -- positif = topup/refund, negatif = pemakaian
  reason TEXT NOT NULL CHECK (reason IN ('topup_qris', 'subscription_monthly', 'render_video', 'render_image', 'system_refund', 'admin_grant')),
  reference_id TEXT,
  balance_after INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS credit_ledger_user_idx ON credit_ledger (user_id, created_at DESC);

-- 3. Transactions (Midtrans) --------------------------------------------------
CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id TEXT UNIQUE NOT NULL,
  user_id UUID NOT NULL REFERENCES users(id),
  package_code TEXT NOT NULL,
  billing_type TEXT NOT NULL DEFAULT 'retail' CHECK (billing_type IN ('retail', 'annual')),
  gross_amount INTEGER NOT NULL,
  discount_amount INTEGER NOT NULL DEFAULT 0,
  net_amount INTEGER NOT NULL,
  credits INTEGER NOT NULL,
  promo_code TEXT,
  affiliate_code TEXT,
  contact TEXT,
  buyer_ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'settlement', 'expire', 'failed')),
  qr_string TEXT,
  qr_url TEXT,
  preview_id UUID,
  midtrans_payload JSONB,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS transactions_user_idx ON transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_affiliate_idx ON transactions (affiliate_code) WHERE affiliate_code IS NOT NULL;

-- 4. Subscriptions (paket tahunan, kredit bulanan) ----------------------------
CREATE TABLE IF NOT EXISTS subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  plan_code TEXT NOT NULL,
  monthly_credits INTEGER NOT NULL,
  transaction_id UUID REFERENCES transactions(id),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled')),
  current_period_end TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS subscriptions_user_idx ON subscriptions (user_id);

-- 5. Render Jobs --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS render_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  ip_hash TEXT,
  job_type TEXT NOT NULL CHECK (job_type IN ('free_preview', 'image_pack', 'video_hemat', 'video_pro')),
  action_code TEXT,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'completed', 'failed')),
  progress_step INTEGER NOT NULL DEFAULT 0,
  progress_label TEXT,
  credits_charged INTEGER NOT NULL DEFAULT 0,
  input_data JSONB NOT NULL,
  script_output JSONB,
  output_urls JSONB,
  error_message TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  parent_id UUID REFERENCES render_jobs(id),
  batch_id UUID,
  run_after TIMESTAMPTZ,
  locked_at TIMESTAMPTZ,
  refunded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS render_jobs_status_idx ON render_jobs (status, created_at);
CREATE INDEX IF NOT EXISTS render_jobs_user_idx ON render_jobs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS render_jobs_ip_idx ON render_jobs (ip_hash, created_at DESC);
CREATE INDEX IF NOT EXISTS render_jobs_batch_idx ON render_jobs (batch_id) WHERE batch_id IS NOT NULL;

-- 6. Affiliates & Commissions -------------------------------------------------
CREATE TABLE IF NOT EXISTS affiliates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES users(id),
  code TEXT UNIQUE NOT NULL CHECK (code ~ '^[A-Z0-9_-]{3,16}$'),
  tier TEXT NOT NULL DEFAULT 'general' CHECK (tier IN ('general', 'partner')), -- general 20-25% | partner 30%
  payout_bank TEXT,
  payout_account TEXT,
  payout_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS referral_clicks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id),
  ip_hash TEXT,
  landing_path TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS referral_clicks_aff_idx ON referral_clicks (affiliate_id, created_at DESC);

CREATE TABLE IF NOT EXISTS withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id),
  amount INTEGER NOT NULL CHECK (amount >= 50000),
  method TEXT NOT NULL,
  account TEXT NOT NULL,
  account_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'paid', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  paid_at TIMESTAMPTZ
);
-- Satu pengajuan aktif per affiliate.
CREATE UNIQUE INDEX IF NOT EXISTS withdrawals_one_pending ON withdrawals (affiliate_id) WHERE status = 'requested';

CREATE TABLE IF NOT EXISTS commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id UUID NOT NULL REFERENCES affiliates(id),
  transaction_id UUID UNIQUE NOT NULL REFERENCES transactions(id),
  buyer_user_id UUID REFERENCES users(id),
  package_code TEXT,
  net_amount INTEGER NOT NULL DEFAULT 0,
  rate_bps INTEGER NOT NULL DEFAULT 0, -- 2000 = 20%
  commission_amount INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'holding' CHECK (status IN ('holding', 'available', 'requested', 'paid')), -- holding 5 hari
  available_at TIMESTAMPTZ NOT NULL,
  withdrawal_id UUID REFERENCES withdrawals(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS commissions_aff_idx ON commissions (affiliate_id, status);

-- 7. OTP codes (jika tidak memakai Supabase Auth OTP bawaan) -------------------
CREATE TABLE IF NOT EXISTS otp_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  contact TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS otp_contact_idx ON otp_codes (contact, created_at DESC);

-- ============================================================================
-- Atomic credit helpers (dipanggil via supabase.rpc dari API/Worker)
-- ============================================================================

-- Potong kredit secara atomik; NULL jika saldo tidak cukup (anti double-click / race).
CREATE OR REPLACE FUNCTION deduct_credits(p_user_id UUID, p_cost INTEGER, p_reason TEXT, p_reference TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  UPDATE users SET credits = credits - p_cost
  WHERE id = p_user_id AND credits >= p_cost
  RETURNING credits INTO v_balance;

  IF v_balance IS NULL THEN
    RETURN NULL;
  END IF;

  INSERT INTO credit_ledger (user_id, amount, reason, reference_id, balance_after)
  VALUES (p_user_id, -p_cost, p_reason, p_reference, v_balance);
  RETURN v_balance;
END;
$$;

-- Refund render gagal tepat satu kali (dijaga oleh render_jobs.refunded_at).
CREATE OR REPLACE FUNCTION refund_render_job(p_job_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_job render_jobs%ROWTYPE;
  v_balance INTEGER;
BEGIN
  UPDATE render_jobs SET refunded_at = NOW()
  WHERE id = p_job_id AND refunded_at IS NULL
  RETURNING * INTO v_job;

  IF v_job.id IS NULL OR v_job.user_id IS NULL OR v_job.credits_charged <= 0 THEN
    RETURN 0;
  END IF;

  UPDATE users SET credits = credits + v_job.credits_charged
  WHERE id = v_job.user_id
  RETURNING credits INTO v_balance;

  INSERT INTO credit_ledger (user_id, amount, reason, reference_id, balance_after)
  VALUES (v_job.user_id, v_job.credits_charged, 'system_refund', p_job_id::TEXT, v_balance);
  RETURN v_job.credits_charged;
END;
$$;

-- Ambil job berikutnya untuk worker (FOR UPDATE SKIP LOCKED) — dipakai bila tanpa BullMQ.
CREATE OR REPLACE FUNCTION claim_next_render_job()
RETURNS SETOF render_jobs
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE render_jobs SET status = 'processing', locked_at = NOW(), started_at = COALESCE(started_at, NOW())
  WHERE id = (
    SELECT id FROM render_jobs
    WHERE status = 'queued' AND (run_after IS NULL OR run_after <= NOW())
    ORDER BY created_at
    FOR UPDATE SKIP LOCKED
    LIMIT 1
  )
  RETURNING *;
$$;

-- ============================================================================
-- Row Level Security: semua tabel hanya diakses lewat service role (API/Worker).
-- Klien browser tidak membaca tabel secara langsung.
-- ============================================================================
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE render_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE affiliates ENABLE ROW LEVEL SECURITY;
ALTER TABLE referral_clicks ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION deduct_credits(UUID, INTEGER, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION refund_render_job(UUID) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION claim_next_render_job() FROM PUBLIC, anon, authenticated;
