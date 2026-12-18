-- Owner dashboard: manual credit corrections (negative) get their own ledger reason.
ALTER TABLE credit_ledger DROP CONSTRAINT IF EXISTS credit_ledger_reason_check;
ALTER TABLE credit_ledger ADD CONSTRAINT credit_ledger_reason_check
  CHECK (reason IN ('topup_qris', 'subscription_monthly', 'subscription_expire', 'render_video', 'render_image', 'system_refund', 'admin_grant', 'admin_deduct'));
