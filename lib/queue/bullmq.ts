/** BullMQ wiring, prepared for production (QUEUE_DRIVER=bullmq). */
import "server-only";
import { env } from "@/lib/env";
import { BULL_QUEUE_NAME } from "./index";

type BullQueue = import("bullmq").Queue;
const g = globalThis as unknown as { __kilatBullQueue?: BullQueue };

export async function getBullQueue(): Promise<BullQueue> {
  if (g.__kilatBullQueue) return g.__kilatBullQueue;
  const { Queue } = await import("bullmq");
  const { default: IORedis } = await import("ioredis");
  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  g.__kilatBullQueue = new Queue(BULL_QUEUE_NAME, { connection });
  return g.__kilatBullQueue;
}

/** Start a BullMQ worker that runs the same pipeline as the db worker. */
export async function startBullWorker() {
  const { Worker } = await import("bullmq");
  const { default: IORedis } = await import("ioredis");
  const { runJobById } = await import("./runner");
  const connection = new IORedis(env.REDIS_URL, { maxRetriesPerRequest: null });
  // Retries are handled inside runJobById (1x auto-retry + refund), so BullMQ attempts = 1.
  return new Worker(BULL_QUEUE_NAME, async (job) => runJobById(job.data.jobId as string), {
    connection,
    concurrency: env.WORKER_CONCURRENCY,
  });
}
