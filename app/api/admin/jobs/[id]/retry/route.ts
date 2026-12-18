import { and, eq, sql } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { requireAdmin } from "@/lib/admin/guard";
import { getDb, schema } from "@/lib/db";
import { enqueueRenderJob } from "@/lib/queue";

/**
 * POST /api/admin/jobs/:id/retry → re-queues a failed paid render as is.
 * The credits were already refunded on failure (refunded_at stays set, so a second failure
 * never refunds twice): for the buyer this re-render is free. A mock `simulateFailure` flag is
 * dropped so the retry is a real attempt.
 */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const auth = await requireAdmin();
  if ("denied" in auth) return auth.denied;
  const { id } = await ctx.params;
  const t = schema.renderJobs;
  const job = getDb()
    .update(t)
    .set({ inputData: sql`json_remove(${t.inputData}, '$.simulateFailure')`, status: "queued", progressStep: 0, progressLabel: null, errorMessage: null, retryCount: 0, runAfter: null, lockedAt: null, startedAt: null, completedAt: null })
    .where(and(eq(t.id, id), eq(t.status, "failed")))
    .returning({ id: t.id, jobType: t.jobType })
    .get();
  if (!job) return apiError(409, "not_failed", "Hanya render yang gagal yang bisa diulang.");
  await enqueueRenderJob(job.id);
  return json({ ok: true, jobId: job.id });
}
