/**
 * Standalone worker process: `npm run worker`.
 * QUEUE_DRIVER=db     → polls SQLite render_jobs (use WORKER_INPROCESS=false in the web app)
 * QUEUE_DRIVER=bullmq → consumes the BullMQ "render" queue on REDIS_URL (production VPS)
 */
import { env } from "@/lib/env";

async function main() {
  if (env.QUEUE_DRIVER === "bullmq") {
    const { startBullWorker } = await import("@/lib/queue/bullmq");
    await startBullWorker();
    console.log("[worker] BullMQ worker started");
  } else {
    const { startDbWorker } = await import("@/lib/queue/db-worker");
    startDbWorker();
  }
  // keep the process alive
  setInterval(() => {}, 1 << 30);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
