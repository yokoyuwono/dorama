/** Server helpers for /api/admin/autopilot (not a route). */
import "server-only";
import { desc, inArray, isNotNull } from "drizzle-orm";
import { getDb, schema } from "@/lib/db";
import { getAction } from "@/lib/pricing";
import type { RenderInput } from "@/lib/render-jobs";
import type { AutopilotBatch, AutopilotJob, AutopilotResponse } from "@/components/admin/types";

/** 10 most recent autopilot batches with their jobs (oldest job first). */
export function listAutopilotBatches(limit = 10): AutopilotResponse {
  const db = getDb();
  const recent = db
    .select({ batchId: schema.renderJobs.batchId })
    .from(schema.renderJobs)
    .where(isNotNull(schema.renderJobs.batchId))
    .orderBy(desc(schema.renderJobs.createdAt))
    .limit(200)
    .all();
  const batchIds = [...new Set(recent.map((r) => r.batchId!))].slice(0, limit);
  if (!batchIds.length) return { batches: [] };

  const jobs = db.select().from(schema.renderJobs).where(inArray(schema.renderJobs.batchId, batchIds)).all();
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  const batches: AutopilotBatch[] = batchIds.map((batchId) => {
    const js = jobs
      .filter((j) => j.batchId === batchId)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
      .map((j): AutopilotJob => {
        const input = (j.inputData ?? {}) as Partial<RenderInput>;
        const out = (j.outputUrls ?? {}) as Record<string, unknown>;
        return {
          id: j.id,
          status: j.status as AutopilotJob["status"],
          progressStep: j.progressStep,
          progressLabel: j.progressLabel,
          actionCode: j.actionCode ?? "",
          productName: input.productName ?? "Produk",
          style: input.style ?? "",
          productImageUrl: input.productImageUrl ?? null,
          outputs: { videoUrl: str(out.videoUrl), imageUrl: str(out.imageUrl), posterUrl: str(out.posterUrl) },
          errorMessage: j.errorMessage,
          createdAt: j.createdAt.toISOString(),
          completedAt: j.completedAt ? j.completedAt.toISOString() : null,
        };
      });
    return {
      batchId,
      createdAt: js[0]?.createdAt ?? new Date().toISOString(),
      jobs: js,
      estCostIdr: js.reduce((s, j) => s + (getAction(j.actionCode)?.estCostIdr ?? 0), 0),
    };
  });
  return { batches };
}
