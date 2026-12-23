import { eq } from "drizzle-orm";
import { apiError, json } from "@/lib/http";
import { getDb, schema } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { serializeJob } from "../serialize";

/**
 * GET /api/jobs/:id — render job status for /project/[id] (polled every 2 s).
 * Owner or admin only. Never exposes the preview's clean (un-watermarked) image.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Masuk dulu untuk melihat proyek ini.");
  if (!/^[0-9a-f-]{8,64}$/i.test(id)) return apiError(404, "not_found", "Proyek tidak ditemukan.");

  const job = getDb().select().from(schema.renderJobs).where(eq(schema.renderJobs.id, id)).get();
  if (!job || job.jobType === "free_preview") return apiError(404, "not_found", "Proyek tidak ditemukan.");
  if (job.userId !== user.id && user.role !== "admin") return apiError(403, "forbidden", "Proyek ini milik akun lain.");

  return json(serializeJob(job), { headers: { "Cache-Control": "no-store" } });
}
