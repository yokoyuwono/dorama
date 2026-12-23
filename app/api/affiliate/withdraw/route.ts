import { z } from "zod";
import { apiError, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { getAffiliateForUser } from "@/lib/affiliate";
import { ACCOUNT_RE, PAYOUT_METHOD_CODES, sanitizeAccountNumber } from "@/components/affiliate/types";
import { requestWithdrawal, toWithdrawalRow } from "../_shared";

const Body = z.object({
  method: z.enum(PAYOUT_METHOD_CODES).optional(),
  account: z.string().transform(sanitizeAccountNumber).pipe(z.string().regex(ACCOUNT_RE)).optional(),
  accountName: z.string().trim().min(3).max(80).optional(),
});

/** POST /api/affiliate/withdraw { method?, account?, accountName? } → { ok, withdrawal } */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Silakan masuk dulu.");
  const aff = getAffiliateForUser(user.id);
  if (!aff) return apiError(403, "not_affiliate", "Akun ini belum terdaftar sebagai affiliate.");

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    const field = String(parsed.error.issues[0]?.path[0] ?? "");
    const msg: Record<string, string> = {
      method: "Pilih bank atau e-wallet pencairan.",
      account: "Nomor rekening / e-wallet harus 6–20 digit angka.",
      accountName: "Nama pemilik rekening minimal 3 karakter.",
    };
    return apiError(400, "invalid_input", msg[field] ?? "Data penarikan tidak valid.", { field });
  }

  const res = requestWithdrawal(aff.id, parsed.data);
  if (!res.ok) return apiError(res.status, res.error, res.message, res.extra);
  return json({ ok: true, withdrawal: toWithdrawalRow(res.withdrawal) }, 201);
}
