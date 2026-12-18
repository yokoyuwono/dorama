import { json } from "@/lib/http";
import { paging, requireAdmin } from "@/lib/admin/guard";
import { getDb } from "@/lib/db";
import { getPackage } from "@/lib/pricing";

const STATUSES = ["pending", "settlement", "expire", "failed"];

/**
 * GET /api/admin/transactions?status=&package=&q=&page= → { rows, total, page, limit }
 * q matches the order ID, the buyer's WhatsApp/email or the affiliate/promo code.
 */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const params = new URL(req.url).searchParams;
  const { page, limit, offset } = paging(params);
  const where: string[] = [];
  const args: unknown[] = [];
  const status = params.get("status");
  if (status && STATUSES.includes(status)) {
    where.push("t.status = ?");
    args.push(status);
  }
  const pkg = params.get("package");
  if (pkg) {
    where.push("t.package_code = ?");
    args.push(pkg);
  }
  const q = params.get("q")?.trim();
  if (q) {
    where.push("(t.order_id LIKE ? OR t.contact LIKE ? OR u.email LIKE ? OR u.whatsapp LIKE ? OR t.affiliate_code LIKE ? OR t.promo_code LIKE ?)");
    const like = `%${q}%`;
    args.push(like, like, like, like, like, like);
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = getDb().$client;
  const total = (sql.prepare(`SELECT count(*) n FROM transactions t JOIN users u ON u.id = t.user_id ${w}`).get(...args) as { n: number }).n;
  const rows = sql
    .prepare(
      `SELECT t.id, t.order_id orderId, t.package_code packageCode, t.billing_type billingType, t.gross_amount gross, t.discount_amount discount,
              t.net_amount net, t.credits, t.promo_code promoCode, t.affiliate_code affiliateCode, t.status, t.created_at createdAt,
              t.settled_at settledAt, t.user_id userId, coalesce(t.contact, u.whatsapp, u.email) contact
       FROM transactions t JOIN users u ON u.id = t.user_id ${w}
       ORDER BY t.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, limit, offset) as Array<Record<string, unknown> & { packageCode: string }>;
  return json({
    rows: rows.map((r) => ({ ...r, packageName: getPackage(r.packageCode)?.name ?? r.packageCode })),
    total,
    page,
    limit,
  });
}
