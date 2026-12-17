/**
 * Render queue facade.
 *  - QUEUE_DRIVER=db (default, local): the job row itself is the queue; the polling worker
 *    in lib/queue/db-worker.ts claims `queued` rows atomically.
 *  - QUEUE_DRIVER=bullmq (production, PRD §5): pushes { jobId } to BullMQ on REDIS_URL;
 *    run `npm run worker` on the VPS.
 * The render_jobs row must already exist (status 'queued') before calling enqueueRenderJob.
 */
import "server-only";
import { env } from "@/lib/env";

export const BULL_QUEUE_NAME = "render";

export async function enqueueRenderJob(jobId: string) {
  if (env.QUEUE_DRIVER === "bullmq") {
    const { getBullQueue } = await import("./bullmq");
    await (await getBullQueue()).add("render", { jobId }, { jobId, removeOnComplete: 1000, removeOnFail: 1000 });
    return;
  }
  // db driver: nothing to push — make sure the in-process worker is running.
  if (env.WORKER_INPROCESS) {
    const { startDbWorker } = await import("./db-worker");
    startDbWorker();
  }
}
