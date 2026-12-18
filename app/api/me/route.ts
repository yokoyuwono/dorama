import { desc, eq } from "drizzle-orm";
import { json } from "@/lib/http";
import { getSessionUser, publicUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { rollSubscriptionPeriods } from "@/lib/payments";
import { getUserById } from "@/lib/users";
import { env } from "@/lib/env";
import { firstOrderEligible } from "@/lib/first-order";

/**
 * GET /api/me → { user | null, mockMode, firstOrderEligible, subscription?, ledger? }
 * Add ?include=ledger for the most recent credit_ledger rows (Cek Kredit modal); ?ledgerLimit=1..200 (default 50).
 */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return json({ user: null, mockMode: env.MOCK_MODE, firstOrderEligible: true });
  rollSubscriptionPeriods(sessionUser.id);
  const user = getUserById(sessionUser.id)!;
  const db = getDb();
  const params = new URL(req.url).searchParams;
  const include = params.get("include")?.split(",") ?? [];
  const ledgerLimit = Math.min(200, Math.max(1, Number(params.get("ledgerLimit")) || 50));
  const subscription =
    db
      .select()
      .from(schema.subscriptions)
      .where(eq(schema.subscriptions.userId, user.id))
      .orderBy(desc(schema.subscriptions.createdAt))
      .get() ?? null;
  const ledger = include.includes("ledger")
    ? db
        .select()
        .from(schema.creditLedger)
        .where(eq(schema.creditLedger.userId, user.id))
        .orderBy(desc(schema.creditLedger.createdAt))
        .limit(ledgerLimit)
        .all()
    : undefined;
  return json({ user: publicUser(user), mockMode: env.MOCK_MODE, firstOrderEligible: firstOrderEligible({ userId: user.id }), subscription, ledger });
}
