-- Annual subscriptions reset monthly: unused subscription credits expire at the end of
-- each 30-day period (no roll-over) before the next month's credits are granted.
-- The expiry is written to the ledger with the new reason 'subscription_expire'.

ALTER TABLE credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_reason_check;
ALTER TABLE credit_ledger
  ADD CONSTRAINT credit_ledger_reason_check
  CHECK (reason IN ('topup_qris', 'subscription_monthly', 'subscription_expire', 'render_video', 'render_image', 'system_refund', 'admin_grant'));
