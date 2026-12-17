import { desc, eq } from "drizzle-orm";
import { json } from "@/lib/http";
import { getSessionUser, publicUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { rollSubscriptionPeriods } from "@/lib/payments";
import { getUserById } from "@/lib/users";
import { env } from "@/lib/env";

/**
 * GET /api/me → { user | null, mockMode, subscription?, ledger? }
 * Add ?include=ledger for the 20 most recent credit_ledger rows (Cek Kredit modal).
 */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) return json({ user: null, mockMode: env.MOCK_MODE });
  rollSubscriptionPeriods(sessionUser.id);
  const user = getUserById(sessionUser.id)!;
  const db = getDb();
  const include = new URL(req.url).searchParams.get("include")?.split(",") ?? [];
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
        .limit(20)
        .all()
    : undefined;
  return json({ user: publicUser(user), mockMode: env.MOCK_MODE, subscription, ledger });
}
