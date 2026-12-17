import { and, desc, eq, gt, inArray } from "drizzle-orm";
import { z } from "zod";
import { apiError, ipHash, json } from "@/lib/http";
import { getDb, schema } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { getAction, VIDEO_ACTIONS, type ActionCode } from "@/lib/pricing";
import { createRenderJob, type RenderInput } from "@/lib/render-jobs";

const Body = z.object({
  previewId: z.string().trim().min(8).max(64).optional(),
  action: z.string(),
  hookIndex: z.number().int().min(0).max(20).optional(),
  simulateFailure: z.boolean().optional(),
});

const RENDER_ACTIONS: string[] = [...VIDEO_ACTIONS, "image_ad"];
const DOUBLE_CLICK_WINDOW_MS = 15_000;

type PreviewInput = { productName?: string; benefits?: string; audience?: string; style?: string; productImageUrl?: string };

/**
 * POST /api/jobs/create { previewId, action, hookIndex?, simulateFailure? }
 * Session required → atomic credit deduction → render_jobs (queued) → enqueue (PRD §4B.1).
 * 200 { jobId, creditsCharged, balance } | 401 | 402 insufficient_credits | 403 | 404
 */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user) return apiError(401, "unauthorized", "Masuk dulu (OTP WhatsApp/email) untuk mulai render.");

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return apiError(400, "invalid_request", "Permintaan render tidak valid.");
  const { previewId, hookIndex, simulateFailure } = parsed.data;

  const action = getAction(parsed.data.action);
  if (!action || !RENDER_ACTIONS.includes(action.code)) return apiError(400, "invalid_action", "Pilihan mode render tidak dikenal.");
  if (!previewId) return apiError(400, "preview_required", "Buat preview gratis dulu sebelum render.");

  const db = getDb();
  const preview = db.select().from(schema.renderJobs).where(eq(schema.renderJobs.id, previewId)).get();
  if (!preview || preview.jobType !== "free_preview") return apiError(404, "not_found", "Preview tidak ditemukan.");
  if (preview.userId && preview.userId !== user.id) return apiError(403, "forbidden", "Preview ini milik akun lain.");
  if (!preview.userId) {
    db.update(schema.renderJobs).set({ userId: user.id }).where(eq(schema.renderJobs.id, preview.id)).run();
  }

  // Anti double-click: same preview + action still queued/processing within 15 s → same job.
  const dup = db
    .select({ id: schema.renderJobs.id })
    .from(schema.renderJobs)
    .where(
      and(
        eq(schema.renderJobs.userId, user.id),
        eq(schema.renderJobs.parentId, preview.id),
        eq(schema.renderJobs.actionCode, action.code),
        inArray(schema.renderJobs.status, ["queued", "processing"]),
        gt(schema.renderJobs.createdAt, new Date(Date.now() - DOUBLE_CLICK_WINDOW_MS)),
      ),
    )
    .orderBy(desc(schema.renderJobs.createdAt))
    .get();
  if (dup) return json({ jobId: dup.id, creditsCharged: 0, balance: user.credits, duplicate: true });

  const pIn = (preview.inputData ?? {}) as PreviewInput;
  const hooks = ((preview.scriptOutput ?? {}) as { hooks?: Array<{ text?: string }> }).hooks ?? [];
  const idx = hooks.length ? Math.min(hookIndex ?? 0, hooks.length - 1) : null;
  const cleanImageUrl = ((preview.outputUrls ?? {}) as { cleanImageUrl?: string }).cleanImageUrl ?? null;
  if (!pIn.productImageUrl) return apiError(404, "not_found", "Foto produk dari preview tidak ditemukan.");

  const input: RenderInput = {
    source: "preview",
    actionCode: action.code as ActionCode,
    productName: pIn.productName ?? "Produk",
    benefits: pIn.benefits ?? "",
    audience: pIn.audience ?? "",
    style: pIn.style ?? "racun_shopee",
    productImageUrl: pIn.productImageUrl,
    cleanImageUrl,
    hook: idx != null ? (hooks[idx]?.text ?? "") : "",
    hookIndex: idx,
    simulateFailure: env.MOCK_MODE && Boolean(simulateFailure),
  };

  const res = await createRenderJob({ userId: user.id, input, parentId: preview.id, ipHash: ipHash(req), chargeCredits: true });
  if (!res.ok) {
    if (res.error === "insufficient_credits") {
      return apiError(402, "insufficient_credits", `Kredit tidak cukup: butuh ${res.required} kredit, saldo kamu ${res.balance}.`, {
        required: res.required,
        balance: res.balance,
      });
    }
    return apiError(400, "invalid_action", "Pilihan mode render tidak dikenal.");
  }
  return json({ jobId: res.jobId, creditsCharged: res.creditsCharged, balance: res.balance });
}
