import { z } from "zod";
import { cookies } from "next/headers";
import { apiError, json, ipHash } from "@/lib/http";
import { parseContact } from "@/lib/contact";
import { getDb, schema } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { findOrCreateUserByContact } from "@/lib/users";
import { FIRST_ORDER, getPackage, isPromoCodeFromConfig, quote } from "@/lib/pricing";
import { firstOrderEligible } from "@/lib/first-order";
import { REF_COOKIE, findAffiliateByCode, isSelfReferral, normalizeCode, resolveAttribution } from "@/lib/affiliate";
import { createQrisCharge, newOrderId } from "@/lib/midtrans";
import { env } from "@/lib/env";

const PENDING_ORDER_COOKIE = "ka_pending_order";

const Body = z.object({
  packageCode: z.string(),
  contact: z.string().min(3),
  promoCode: z.string().max(40).optional().nullable(),
  previewId: z.string().optional().nullable(),
  /** true = only validate & price, do not create a transaction (promo "Pakai" button) */
  dryRun: z.boolean().optional(),
});

/**
 * POST /api/checkout → creates a pending QRIS transaction.
 * Response: { orderId, qrImage, qrString, expiresAt, pricing: {gross, discount, net, discountPct}, promo: {...}, mockMode }
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return apiError(400, "invalid_input", "Data checkout tidak lengkap.");
  const { packageCode, promoCode, previewId, dryRun } = parsed.data;

  const pkg = getPackage(packageCode);
  if (!pkg) return apiError(400, "invalid_package", "Paket tidak ditemukan.");
  const contact = parseContact(parsed.data.contact);
  if (!contact) return apiError(400, "invalid_contact", "Masukkan WhatsApp (08xx) atau email yang valid untuk menerima link download.");

  const hash = ipHash(req);
  const jar = await cookies();
  const session = await getSessionUser();

  if (pkg.code === FIRST_ORDER.code && !firstOrderEligible({ userId: session?.id, contact })) {
    return apiError(409, "first_order_used", `Promo ${FIRST_ORDER.name} hanya untuk order pertama. Pilih paket lain ya.`);
  }

  // Buyer: logged-in user, or find/create by contact (dry runs never create users).
  let buyer = session;
  if (!buyer && !dryRun) buyer = findOrCreateUserByContact(contact, hash);

  // --- Promo / referral code -------------------------------------------------
  const typed = promoCode ? normalizeCode(promoCode) : "";
  const cookieRef = jar.get(REF_COOKIE)?.value ? normalizeCode(jar.get(REF_COOKIE)!.value) : "";
  let promoStatus: { code: string; valid: boolean; kind: "promo" | "referral" | null; message: string } | null = null;
  let discountApplies = false;
  let affiliateCode: string | null = null;

  if (typed) {
    if (isPromoCodeFromConfig(typed)) {
      discountApplies = true;
      promoStatus = { code: typed, valid: true, kind: "promo", message: "Kode promo aktif: diskon 10%." };
    } else {
      const aff = findAffiliateByCode(typed);
      if (!aff) promoStatus = { code: typed, valid: false, kind: null, message: "Kode tidak ditemukan." };
      else if (isSelfReferral(aff, { userId: buyer?.id, contact: contact.value, ipHash: hash })) {
        promoStatus = { code: typed, valid: false, kind: "referral", message: "Kode referral milikmu sendiri tidak bisa dipakai." };
      } else {
        discountApplies = true;
        affiliateCode = aff.code;
        promoStatus = { code: typed, valid: true, kind: "referral", message: `Kode referral ${aff.code} aktif: diskon 10%.` };
      }
    }
    if (promoStatus?.valid && !pkg.promoEligible) {
      discountApplies = false;
      promoStatus = { ...promoStatus, valid: false, message: "Paket ini sudah harga spesial, tidak bisa digabung kode promo." };
    }
  } else if (cookieRef) {
    // Visitor arrived via ?ref= — apply automatically when valid & not self-referral.
    const aff = findAffiliateByCode(cookieRef);
    if (aff && !isSelfReferral(aff, { userId: buyer?.id, contact: contact.value, ipHash: hash })) {
      affiliateCode = aff.code;
      if (pkg.promoEligible) {
        discountApplies = true;
        promoStatus = { code: aff.code, valid: true, kind: "referral", message: `Diskon 10% dari link referral ${aff.code}.` };
      }
    }
  }

  // 90-day locked attribution overrides cookie/typed codes for commission (not for the discount).
  if (buyer) affiliateCode = resolveAttribution(buyer, affiliateCode);
  if (affiliateCode) {
    const aff = findAffiliateByCode(affiliateCode);
    if (!aff || isSelfReferral(aff, { userId: buyer?.id, contact: contact.value, ipHash: hash })) affiliateCode = null;
  }

  const q = quote(packageCode, discountApplies)!;
  const pricing = { gross: q.pkg.grossAmount, discount: q.discountAmount, net: q.netAmount, discountPct: q.discountPct };
  if (dryRun) return json({ ok: true, pricing, promo: promoStatus, package: q.pkg });

  const orderId = newOrderId();
  let charge;
  try {
    charge = await createQrisCharge(orderId, q.netAmount, {
      email: contact.kind === "email" ? contact.value : null,
      phone: contact.kind === "whatsapp" ? contact.value : null,
    });
  } catch (e) {
    console.error(e);
    return apiError(502, "payment_gateway_error", "Gagal membuat QRIS. Coba lagi sebentar.");
  }

  getDb()
    .insert(schema.transactions)
    .values({
      orderId,
      userId: buyer!.id,
      packageCode: pkg.code,
      billingType: pkg.billingType,
      grossAmount: q.pkg.grossAmount,
      discountAmount: q.discountAmount,
      netAmount: q.netAmount,
      credits: pkg.credits,
      promoCode: typed || (discountApplies ? cookieRef : null) || null,
      affiliateCode,
      contact: contact.value,
      buyerIpHash: hash,
      status: "pending",
      qrString: charge.qrString,
      qrUrl: charge.qrUrl,
      previewId: previewId ?? null,
      expiresAt: charge.expiresAt,
    })
    .run();

  // Bind this browser to the order so it can be logged in automatically once paid.
  jar.set(PENDING_ORDER_COOKIE, orderId, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 });

  return json({
    ok: true,
    orderId,
    qrImage: charge.qrImage,
    qrString: charge.qrString,
    expiresAt: charge.expiresAt.toISOString(),
    pricing,
    promo: promoStatus,
    package: q.pkg,
    mockMode: env.MOCK_MODE,
  });
}
