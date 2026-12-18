import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { getDb, schema } from "@/lib/db";
import { getSessionUser, publicUser, setSessionCookie } from "@/lib/auth/session";
import { getUserById } from "@/lib/users";

/**
 * GET /api/checkout/:orderId → { status, credits?, user? } — polled by the QRIS modal every 2s.
 * When the order is settled and this browser created it (ka_pending_order cookie) the buyer is
 * signed in automatically, so they can start rendering right away.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await ctx.params;
  const trx = getDb().select().from(schema.transactions).where(eq(schema.transactions.orderId, orderId)).get();
  if (!trx) return apiError(404, "not_found", "Transaksi tidak ditemukan.");

  const jar = await cookies();
  const session = await getSessionUser();
  const ownsOrder = session?.id === trx.userId || jar.get("ka_pending_order")?.value === orderId;
  if (!ownsOrder) return apiError(403, "forbidden", "Transaksi ini bukan milikmu.");

  let user = null;
  if (trx.status === "settlement") {
    if (session?.id !== trx.userId) await setSessionCookie(trx.userId);
    jar.delete("ka_pending_order");
    const u = getUserById(trx.userId);
    user = u ? publicUser(u) : null;
  }
  return json({
    orderId: trx.orderId,
    status: trx.status,
    packageCode: trx.packageCode,
    netAmount: trx.netAmount,
    creditsAdded: trx.status === "settlement" ? trx.credits : 0,
    previewId: trx.previewId,
    expiresAt: trx.expiresAt,
    user,
  });
}
