-- AI provider balance tracking for the owner dashboard (/admin/api).
-- provider_usage: one row per AI call (estimated cost); provider_balances: balance entered at the last top-up.
-- remaining = balance - SUM(amount) since set_at (ElevenLabs is read live from its API when a key is set).

CREATE TABLE IF NOT EXISTS provider_usage (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('gemini', 'fal', 'elevenlabs')),
  amount DOUBLE PRECISION NOT NULL,          -- USD for gemini/fal, characters for elevenlabs
  cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
  ref TEXT,
  mock BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS provider_usage_idx ON provider_usage (provider, created_at);

CREATE TABLE IF NOT EXISTS provider_balances (
  provider TEXT PRIMARY KEY,
  balance DOUBLE PRECISION NOT NULL,
  low_threshold DOUBLE PRECISION,
  set_at TIMESTAMPTZ NOT NULL,
  set_by TEXT,
  alert_level TEXT CHECK (alert_level IN ('low', 'critical')),
  alerted_at TIMESTAMPTZ
);

-- Server-only tables (service role); no client access.
ALTER TABLE provider_usage ENABLE ROW LEVEL SECURITY;
ALTER TABLE provider_balances ENABLE ROW LEVEL SECURITY;
