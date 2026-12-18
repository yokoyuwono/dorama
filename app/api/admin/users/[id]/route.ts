import { desc, eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { getDb, schema } from "@/lib/db";
import { getPackage } from "@/lib/pricing";

/** GET /api/admin/users/:id → profile, subscription, transactions, credit ledger and recent renders. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const { id } = await ctx.params;
  const db = getDb();
  const user = db.select().from(schema.users).where(eq(schema.users.id, id)).get();
  if (!user) return apiError(404, "not_found", "Pengguna tidak ditemukan.");
  const subscription =
    db.select().from(schema.subscriptions).where(eq(schema.subscriptions.userId, id)).orderBy(desc(schema.subscriptions.createdAt)).get() ?? null;
  const transactions = db
    .select({
      orderId: schema.transactions.orderId,
      packageCode: schema.transactions.packageCode,
      net: schema.transactions.netAmount,
      credits: schema.transactions.credits,
      status: schema.transactions.status,
      createdAt: schema.transactions.createdAt,
    })
    .from(schema.transactions)
    .where(eq(schema.transactions.userId, id))
    .orderBy(desc(schema.transactions.createdAt))
    .limit(50)
    .all()
    .map((t) => ({ ...t, packageName: getPackage(t.packageCode)?.name ?? t.packageCode }));
  const ledger = db
    .select()
    .from(schema.creditLedger)
    .where(eq(schema.creditLedger.userId, id))
    .orderBy(desc(schema.creditLedger.createdAt))
    .limit(50)
    .all();
  const jobs = db
    .select({
      id: schema.renderJobs.id,
      jobType: schema.renderJobs.jobType,
      actionCode: schema.renderJobs.actionCode,
      status: schema.renderJobs.status,
      creditsCharged: schema.renderJobs.creditsCharged,
      errorMessage: schema.renderJobs.errorMessage,
      createdAt: schema.renderJobs.createdAt,
    })
    .from(schema.renderJobs)
    .where(eq(schema.renderJobs.userId, id))
    .orderBy(desc(schema.renderJobs.createdAt))
    .limit(20)
    .all();
  return json({
    user: { id: user.id, email: user.email, whatsapp: user.whatsapp, name: user.name, role: user.role, credits: user.credits, createdAt: user.createdAt, referredBy: user.referredByCode },
    subscription,
    transactions,
    ledger,
    jobs,
  });
}
