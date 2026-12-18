/**
 * Demo data for MOCK_MODE so every screen has something to show on first run:
 *  - admin@kilatads.local (role admin, 500 kredit) → /admin/autopilot
 *  - budi@kilatads.local, affiliate code BUDI with a few commissions → /affiliate
 *  - demo@kilatads.local with 40 kredit → /project, Cek Kredit
 * Login to any of them via OTP; in mock mode the OTP is shown on screen.
 */
import type { BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import { commissionFor, commissionRate } from "@/lib/pricing";

const DAY = 86_400_000;

export function seedIfEmpty(db: BetterSQLite3Database<typeof schema>) {
  const existing = db.select({ id: schema.users.id }).from(schema.users).limit(1).all();
  if (existing.length) return;

  const now = Date.now();
  db.transaction((tx) => {
    const admin = tx
      .insert(schema.users)
      .values({ email: "admin@kilatads.local", name: "Operator KilatAds", role: "admin", credits: 500 })
      .returning()
      .get();
    tx.insert(schema.creditLedger)
      .values({ userId: admin.id, amount: 500, reason: "admin_grant", referenceId: "seed", balanceAfter: 500 })
      .run();

    const budi = tx
      .insert(schema.users)
      .values({ email: "budi@kilatads.local", whatsapp: "081234567890", name: "Budi Santoso", credits: 0 })
      .returning()
      .get();
    const aff = tx
      .insert(schema.affiliates)
      .values({ userId: budi.id, code: "BUDI", tier: "general", payoutBank: "BCA", payoutAccount: "1234567890", payoutName: "Budi Santoso" })
      .returning()
      .get();

    const demo = tx
      .insert(schema.users)
      .values({
        email: "demo@kilatads.local",
        name: "Seller Demo",
        credits: 40,
        referredByCode: "BUDI",
        referralLockedUntil: new Date(now + 80 * DAY),
      })
      .returning()
      .get();
    tx.insert(schema.creditLedger)
      .values({ userId: demo.id, amount: 40, reason: "admin_grant", referenceId: "seed", balanceAfter: 40 })
      .run();

    // Referral clicks for the KPI card
    for (let i = 0; i < 37; i++) {
      tx.insert(schema.referralClicks)
        .values({ affiliateId: aff.id, ipHash: `seed-${i % 23}`, landingPath: "/", createdAt: new Date(now - (i % 14) * DAY) })
        .run();
    }

    // Settled referred transactions + commissions in different states
    const samples: Array<{ pkg: string; gross: number; credits: number; ageDays: number; status: string }> = [
      { pkg: "pro", gross: 99000, credits: 75, ageDays: 12, status: "paid" },
      { pkg: "starter", gross: 1188000, credits: 150, ageDays: 8, status: "available" },
      { pkg: "hemat", gross: 59000, credits: 28, ageDays: 6, status: "available" },
      { pkg: "coba", gross: 39000, credits: 16, ageDays: 2, status: "holding" },
      { pkg: "pro", gross: 99000, credits: 75, ageDays: 1, status: "holding" },
    ];
    let paidWithdrawalId: string | null = null;
    samples.forEach((s, i) => {
      const discount = Math.round(s.gross * 0.1);
      const net = s.gross - discount;
      const createdAt = new Date(now - s.ageDays * DAY);
      const trx = tx
        .insert(schema.transactions)
        .values({
          orderId: `KA-SEED-${1000 + i}`,
          userId: demo.id,
          packageCode: s.pkg,
          billingType: s.pkg === "starter" ? "annual" : "retail",
          grossAmount: s.gross,
          discountAmount: discount,
          netAmount: net,
          credits: s.credits,
          promoCode: "BUDI",
          affiliateCode: "BUDI",
          contact: "demo@kilatads.local",
          status: "settlement",
          createdAt,
          settledAt: createdAt,
        })
        .returning()
        .get();
      if (s.status === "paid" && !paidWithdrawalId) {
        paidWithdrawalId = tx
          .insert(schema.withdrawals)
          .values({
            affiliateId: aff.id,
            amount: commissionFor(net, "general", s.pkg),
            method: "BCA",
            account: "1234567890",
            accountName: "Budi Santoso",
            status: "paid",
            createdAt: new Date(now - 4 * DAY),
            paidAt: new Date(now - 3 * DAY),
          })
          .returning()
          .get().id;
      }
      tx.insert(schema.commissions)
        .values({
          affiliateId: aff.id,
          transactionId: trx.id,
          buyerUserId: demo.id,
          packageCode: s.pkg,
          netAmount: net,
          rate: Math.round(commissionRate("general", s.pkg) * 10000),
          commissionAmount: commissionFor(net, "general", s.pkg),
          status: s.status,
          availableAt: new Date(createdAt.getTime() + 5 * DAY),
          withdrawalId: s.status === "paid" ? paidWithdrawalId : null,
          createdAt,
        })
        .run();
    });
  });
}
