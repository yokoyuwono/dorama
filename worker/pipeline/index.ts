/**
 * Render pipeline entry — OWNED BY AGENT B (replace this stub).
 * Must run Step 1..5 in order, call setProgress() between stages, and return the outputs.
 * Throw RetryableError for transient API/network failures; any other error fails the job
 * (lib/queue/runner.ts then refunds the credits automatically).
 */
import "server-only";
import type { RenderJob } from "@/lib/db/schema";
import { setProgress } from "@/lib/queue/progress";
import { mockDelay } from "@/lib/env";

export type PipelineResult = {
  outputUrls: Record<string, unknown>;
  scriptOutput?: Record<string, unknown>;
};

export async function runPipeline(job: RenderJob): Promise<PipelineResult> {
  for (let s = 0; s < 4; s++) {
    setProgress(job.id, s);
    await mockDelay(800);
  }
  return { outputUrls: {} };
}
