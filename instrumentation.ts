/** Starts the in-process render worker when the Next.js Node server boots (local / Docker). */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const inprocess = !["0", "false", "no", "off"].includes((process.env.WORKER_INPROCESS ?? "true").toLowerCase());
  const driver = process.env.QUEUE_DRIVER || "db";
  if (!inprocess || driver !== "db") return;
  const { startDbWorker } = await import("./lib/queue/db-worker");
  startDbWorker();
}
