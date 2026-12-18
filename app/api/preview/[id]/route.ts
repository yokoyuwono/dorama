import { eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { getDb, schema } from "@/lib/db";
import { getStyle } from "@/lib/prompts";
import type { Hook } from "@/lib/services/gemini";
import type { PreviewInputData } from "../shared";

/**
 * GET /api/preview/:id → { id, status, input, hooks, imageUrl (watermarked), productImageUrl, createdAt }.
 * The clean (un-watermarked) composition is never exposed.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return apiError(404, "not_found", "Preview tidak ditemukan.");
  const row = getDb().select().from(schema.renderJobs).where(eq(schema.renderJobs.id, id)).get();
  if (!row || row.jobType !== "free_preview") return apiError(404, "not_found", "Preview tidak ditemukan.");

  const input = row.inputData as Partial<PreviewInputData>;
  const script = (row.scriptOutput ?? {}) as { hooks?: Hook[] };
  const outputs = (row.outputUrls ?? {}) as { imageUrl?: string };
  const style = getStyle(String(input.style ?? ""));

  return json({
    id: row.id,
    status: row.status,
    input: {
      productName: input.productName ?? "",
      benefits: input.benefits ?? "",
      audience: input.audience ?? "",
      style: style.code,
      styleLabel: style.label,
    },
    hooks: (script.hooks ?? []).map((h) => ({ text: h.text, angle: h.angle ?? "" })),
    imageUrl: outputs.imageUrl ?? null,
    productImageUrl: input.productImageUrl ?? null,
    createdAt: row.createdAt,
  });
}
