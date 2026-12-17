/**
 * 4-digit OTP for login / "Cek Kredit". In MOCK_MODE the code is returned to the
 * client (shown in a dev banner) instead of being sent via WhatsApp/email.
 */
import "server-only";
import crypto from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { env } from "@/lib/env";

const TTL_MS = 5 * 60_000;
const MAX_ATTEMPTS = 5;

const hash = (contact: string, code: string) =>
  crypto.createHmac("sha256", env.SESSION_SECRET).update(`${contact}:${code}`).digest("hex");

export function issueOtp(contact: string) {
  const code = String(crypto.randomInt(0, 10_000)).padStart(4, "0");
  getDb()
    .insert(schema.otpCodes)
    .values({ contact, codeHash: hash(contact, code), expiresAt: new Date(Date.now() + TTL_MS) })
    .run();
  if (!env.MOCK_MODE) {
    // TODO(production): send via WhatsApp gateway / email (Supabase Auth OTP).
  } else {
    console.log(`[mock-otp] ${contact} → ${code}`);
  }
  return { code, expiresInSec: TTL_MS / 1000 };
}

export type OtpResult = { ok: true } | { ok: false; reason: "invalid" | "expired" | "too_many_attempts" };

export function verifyOtp(contact: string, code: string): OtpResult {
  const db = getDb();
  const row = db
    .select()
    .from(schema.otpCodes)
    .where(and(eq(schema.otpCodes.contact, contact), isNull(schema.otpCodes.consumedAt), gt(schema.otpCodes.expiresAt, new Date())))
    .orderBy(desc(schema.otpCodes.createdAt))
    .get();
  if (!row) return { ok: false, reason: "expired" };
  if (row.attempts >= MAX_ATTEMPTS) return { ok: false, reason: "too_many_attempts" };
  if (row.codeHash !== hash(contact, code.trim())) {
    db.update(schema.otpCodes).set({ attempts: row.attempts + 1 }).where(eq(schema.otpCodes.id, row.id)).run();
    return { ok: false, reason: "invalid" };
  }
  db.update(schema.otpCodes).set({ consumedAt: new Date() }).where(eq(schema.otpCodes.id, row.id)).run();
  return { ok: true };
}
