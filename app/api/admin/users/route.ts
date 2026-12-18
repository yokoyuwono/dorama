import { json } from "@/lib/http";
import { paging, requireAdmin } from "@/lib/admin/guard";
import { getDb } from "@/lib/db";

/** GET /api/admin/users?q=&page= → { rows, total, page, limit } (q: WhatsApp, email or name). */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const params = new URL(req.url).searchParams;
  const { page, limit, offset } = paging(params);
  const q = params.get("q")?.trim();
  const w = q ? "WHERE (u.email LIKE ? OR u.whatsapp LIKE ? OR u.name LIKE ?)" : "";
  const args = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];
  const sql = getDb().$client;
  const total = (sql.prepare(`SELECT count(*) n FROM users u ${w}`).get(...args) as { n: number }).n;
  const rows = sql
    .prepare(
      `SELECT u.id, u.email, u.whatsapp, u.name, u.role, u.credits, u.created_at createdAt, u.referred_by_code referredBy,
              (SELECT count(*) FROM transactions t WHERE t.user_id = u.id AND t.status = 'settlement') orders,
              (SELECT coalesce(sum(net_amount), 0) FROM transactions t WHERE t.user_id = u.id AND t.status = 'settlement') spent,
              (SELECT count(*) FROM render_jobs j WHERE j.user_id = u.id AND j.job_type <> 'free_preview') renders,
              (SELECT max(created_at) FROM credit_ledger l WHERE l.user_id = u.id) lastActivity
       FROM users u ${w} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
    )
    .all(...args, limit, offset);
  return json({ rows, total, page, limit });
}
