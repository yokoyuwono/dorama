import { z } from "zod";
import { apiError, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { getAffiliateForUser } from "@/lib/affiliate";
import { getDb, schema } from "@/lib/db";
import {
  ACCOUNT_RE,
  AFFILIATE_CODE_RE,
  PAYOUT_METHOD_CODES,
  sanitizeAccountNumber,
  sanitizeAffiliateCode,
} from "@/components/affiliate/types";
import { buildDashboard, isCodeTaken } from "../_shared";

const Body = z.object({
  code: z.string().transform((v) => sanitizeAffiliateCode(v)).pipe(z.string().regex(AFFILIATE_CODE_RE)),
  payoutBank: z.enum(PAYOUT_METHOD_CODES),
  payoutAccount: z.string().transform(sanitizeAccountNumber).pipe(z.string().regex(ACCOUNT_RE)),
  payoutName: z.string().trim().min(3).max(80),
});

/** POST /api/affiliate/join { code, payoutBank, payoutAccount, payoutName } → dashboard data. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Silakan masuk dulu untuk bergabung jadi affiliate.");

  const raw = await req.json().catch(() => ({}));
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const msg: Record<string, string> = {
      code: "Kode harus 3–16 karakter huruf besar/angka (A–Z, 0–9).",
      payoutBank: "Pilih bank atau e-wallet pencairan.",
      payoutAccount: "Nomor rekening / e-wallet harus 6–20 digit angka.",
      payoutName: "Nama pemilik rekening minimal 3 karakter.",
    };
    return apiError(400, "invalid_input", msg[field] ?? "Data belum lengkap.", { field });
  }

  if (getAffiliateForUser(user.id)) return apiError(409, "already_affiliate", "Akun ini sudah terdaftar sebagai affiliate.");
  const { code, payoutBank, payoutAccount, payoutName } = parsed.data;
  if (isCodeTaken(code)) return apiError(409, "code_taken", `Kode ${code} sudah dipakai. Coba kode lain.`, { field: "code" });

  try {
    getDb().insert(schema.affiliates).values({ userId: user.id, code, tier: "general", payoutBank, payoutAccount, payoutName }).run();
  } catch {
    // UNIQUE race (code or user_id)
    if (getAffiliateForUser(user.id)) return apiError(409, "already_affiliate", "Akun ini sudah terdaftar sebagai affiliate.");
    return apiError(409, "code_taken", `Kode ${code} sudah dipakai. Coba kode lain.`, { field: "code" });
  }
  return json(buildDashboard(user, getAffiliateForUser(user.id)), 201);
}
