/**
 * Runs one render job through the pipeline with retry + auto-refund semantics:
 *  success           → status 'completed', output_urls saved
 *  RetryableError    → back to 'queued' (retry_count+1, delayed 3s) while retry_count < MAX_AUTO_RETRY
 *  any other failure → status 'failed' + credits refunded once (reason 'system_refund')
 */
import "server-only";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { refundJob } from "@/lib/credits";
import { isRetryable, MAX_AUTO_RETRY } from "./errors";
import { runPipeline } from "@/worker/pipeline";

export async function runJobById(jobId: string) {
  const db = getDb();
  const job = db.select().from(schema.renderJobs).where(eq(schema.renderJobs.id, jobId)).get();
  if (!job || job.status === "completed" || job.status === "failed") return;

  if (job.status !== "processing") {
    db.update(schema.renderJobs)
      .set({ status: "processing", startedAt: job.startedAt ?? new Date(), lockedAt: new Date() })
      .where(eq(schema.renderJobs.id, jobId))
      .run();
  }

  try {
    const result = await runPipeline({ ...job, status: "processing" });
    db.update(schema.renderJobs)
      .set({
        status: "completed",
        progressStep: 4,
        progressLabel: "Selesai",
        outputUrls: result.outputUrls,
        scriptOutput: result.scriptOutput ?? job.scriptOutput,
        errorMessage: null,
        completedAt: new Date(),
        lockedAt: null,
      })
      .where(eq(schema.renderJobs.id, jobId))
      .run();
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[worker] job ${jobId} failed (attempt ${job.retryCount + 1}):`, message);
    if (isRetryable(err) && job.retryCount < MAX_AUTO_RETRY) {
      db.update(schema.renderJobs)
        .set({
          status: "queued",
          retryCount: job.retryCount + 1,
          errorMessage: `Retry otomatis: ${message}`,
          runAfter: new Date(Date.now() + 3000),
          lockedAt: null,
        })
        .where(eq(schema.renderJobs.id, jobId))
        .run();
      return;
    }
    db.update(schema.renderJobs)
      .set({ status: "failed", errorMessage: message, completedAt: new Date(), lockedAt: null })
      .where(eq(schema.renderJobs.id, jobId))
      .run();
    const refunded = refundJob(jobId);
    if (refunded) console.log(`[worker] job ${jobId}: refunded ${refunded} kredit`);
  }
}
