import { json } from "@/lib/http";
import { paging, requireAdmin } from "@/lib/admin/guard";
import { getDb } from "@/lib/db";
import { getAction } from "@/lib/pricing";

const STATUSES = ["queued", "processing", "completed", "failed"];

/**
 * GET /api/admin/jobs?status=&kind=paid|preview|all&page= → { rows, total, page, limit, counts }
 * Default kind=paid (paid renders and autopilot), newest first.
 */
export async function GET(req: Request) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const params = new URL(req.url).searchParams;
  const { page, limit, offset } = paging(params);
  const where: string[] = [];
  const args: unknown[] = [];
  const kind = params.get("kind") ?? "paid";
  if (kind === "paid") where.push("j.job_type <> 'free_preview'");
  if (kind === "preview") where.push("j.job_type = 'free_preview'");
  const kindWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const status = params.get("status");
  if (status && STATUSES.includes(status)) {
    where.push("j.status = ?");
    args.push(status);
  }
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const sql = getDb().$client;
  const total = (sql.prepare(`SELECT count(*) n FROM render_jobs j ${w}`).get(...args) as { n: number }).n;
  const counts = Object.fromEntries(
    (sql.prepare(`SELECT j.status s, count(*) n FROM render_jobs j ${kindWhere} GROUP BY j.status`).all() as Array<{ s: string; n: number }>).map((r) => [r.s, r.n]),
  );
  const rows = (
    sql
      .prepare(
        `SELECT j.id, j.job_type jobType, j.action_code actionCode, j.status, j.progress_step progressStep, j.credits_charged creditsCharged,
                j.error_message errorMessage, j.retry_count retryCount, j.refunded_at refundedAt, j.batch_id batchId, j.parent_id parentId,
                j.created_at createdAt, j.started_at startedAt, j.completed_at completedAt,
                json_extract(j.input_data, '$.productName') productName, coalesce(u.whatsapp, u.email) contact, j.user_id userId
         FROM render_jobs j LEFT JOIN users u ON u.id = j.user_id ${w}
         ORDER BY j.created_at DESC LIMIT ? OFFSET ?`,
      )
      .all(...args, limit, offset) as Array<Record<string, unknown> & { actionCode: string | null; jobType: string }>
  ).map((r) => ({ ...r, actionLabel: r.jobType === "free_preview" ? "Preview Gratis" : (getAction(r.actionCode ?? "")?.label ?? r.jobType) }));
  return json({ rows, total, page, limit, counts });
}
