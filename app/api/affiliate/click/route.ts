import { z } from "zod";
import { apiError, ipHash, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { REF_COOKIE, findAffiliateByCode } from "@/lib/affiliate";
import { PRICING } from "@/lib/pricing";
import { env } from "@/lib/env";
import { recordReferralClick } from "../_shared";

const Body = z.object({ code: z.string().min(1).max(40), path: z.string().max(300).optional() });

/**
 * POST /api/affiliate/click { code, path } — called by <RefTracker/> when a page has ?ref=KODE.
 * Valid code → 30-day ref cookie (last click wins) + one referral_clicks row per ip_hash / 24 h.
 * The affiliate owner's own visits are neither counted nor cookied (self-referral).
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "Kode referral tidak valid.");
  const aff = findAffiliateByCode(parsed.data.code);
  if (!aff) return apiError(404, "invalid_ref", "Kode referral tidak ditemukan.");

  const user = await getSessionUser();
  const path = (parsed.data.path || "/").startsWith("/") ? (parsed.data.path || "/").slice(0, 300) : "/";
  const { self, counted } = recordReferralClick(aff, { userId: user?.id ?? null, ipHash: ipHash(req) }, path);

  const res = json({ ok: true, code: aff.code, self, counted, discountPct: PRICING.affiliate.buyerDiscountPct });
  if (!self) {
    res.cookies.set(REF_COOKIE, aff.code, {
      httpOnly: true,
      sameSite: "lax",
      secure: env.APP_URL.startsWith("https://"),
      path: "/",
      maxAge: PRICING.affiliate.cookieDays * 86_400,
    });
  }
  return res;
}
