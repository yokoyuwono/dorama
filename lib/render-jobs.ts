/**
 * Shared render-job creation used by /api/jobs/create, /api/admin/autopilot and scripts/render-cli.ts.
 * Order of operations (PRD §4B.1): atomic credit deduction → render_jobs row (queued) → enqueue.
 */
import "server-only";
import crypto from "node:crypto";
import { getDb, schema } from "@/lib/db";
import { deductCredits, grantCredits } from "@/lib/credits";
import { enqueueRenderJob } from "@/lib/queue";
import { getAction, type ActionCode } from "@/lib/pricing";

/** Shape of render_jobs.input_data for every non-preview job. */
export type RenderInput = {
  source: "preview" | "autopilot" | "cli";
  actionCode: ActionCode;
  productName: string;
  benefits: string;
  audience: string;
  /** prompts.json style code: racun_shopee | review_jujur | problem_solution */
  style: string;
  /** original product photo (public URL, e.g. /uploads/products/...) */
  productImageUrl: string;
  /** un-watermarked composition from the free preview — step 2 reuses it when present */
  cleanImageUrl?: string | null;
  /** chosen hook text; empty → step 1 writes one */
  hook?: string | null;
  hookIndex?: number | null;
  durationSec?: number;
  resolution?: string;
  /** MOCK_MODE only: make the pipeline fail (after 1 retry) to demo the auto-refund */
  simulateFailure?: boolean;
};

export type CreateJobResult =
  | { ok: true; jobId: string; creditsCharged: number; balance: number | null }
  | { ok: false; error: "invalid_action" }
  | { ok: false; error: "insufficient_credits"; required: number; balance: number };

export async function createRenderJob(opts: {
  userId: string | null;
  input: RenderInput;
  parentId?: string | null;
  batchId?: string | null;
  ipHash?: string | null;
  /** false for admin autopilot / CLI jobs */
  chargeCredits: boolean;
}): Promise<CreateJobResult> {
  const action = getAction(opts.input.actionCode);
  if (!action || action.jobType === "free_preview") return { ok: false, error: "invalid_action" };

  const jobId = crypto.randomUUID();
  const cost = opts.chargeCredits ? action.credits : 0;
  let balance: number | null = null;

  if (cost > 0) {
    if (!opts.userId) return { ok: false, error: "insufficient_credits", required: cost, balance: 0 };
    balance = deductCredits(opts.userId, cost, action.jobType === "image_pack" ? "render_image" : "render_video", jobId);
    if (balance === null) {
      const current = getDb().$client.prepare("SELECT credits FROM users WHERE id = ?").get(opts.userId) as { credits: number } | undefined;
      return { ok: false, error: "insufficient_credits", required: cost, balance: current?.credits ?? 0 };
    }
  }

  try {
    getDb()
      .insert(schema.renderJobs)
      .values({
        id: jobId,
        userId: opts.userId,
        ipHash: opts.ipHash ?? null,
        jobType: action.jobType,
        actionCode: action.code,
        status: "queued",
        progressStep: 0,
        progressLabel: "Menunggu antrean",
        creditsCharged: cost,
        inputData: {
          ...opts.input,
          durationSec: opts.input.durationSec ?? action.durationSec,
          resolution: opts.input.resolution ?? action.resolution,
        },
        parentId: opts.parentId ?? null,
        batchId: opts.batchId ?? null,
      })
      .run();
  } catch (e) {
    if (cost > 0 && opts.userId) grantCredits(opts.userId, cost, "system_refund", jobId);
    throw e;
  }

  await enqueueRenderJob(jobId);
  return { ok: true, jobId, creditsCharged: cost, balance };
}
