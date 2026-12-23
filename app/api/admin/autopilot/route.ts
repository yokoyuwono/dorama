import crypto from "node:crypto";
import { z } from "zod";
import { apiError, json } from "@/lib/http";
import { getSessionUser } from "@/lib/auth/session";
import { ALLOWED_IMAGE_TYPES, randomKey, saveFile } from "@/lib/storage";
import { createRenderJob, type RenderInput } from "@/lib/render-jobs";
import { PRICING } from "@/lib/pricing";
import { PROMPTS } from "@/lib/prompts";
import { AUTOPILOT_ACTIONS, AUTOPILOT_MAX_ITEMS } from "@/components/admin/types";
import { listAutopilotBatches } from "./_shared";

const STYLE_CODES = PROMPTS.styles.map((s) => s.code) as [string, ...string[]];

const Item = z.object({
  productName: z.string().trim().min(2).max(80),
  benefits: z.string().trim().min(3).max(400),
  audience: z.string().trim().min(2).max(160),
  style: z.enum(STYLE_CODES),
  action: z.enum(AUTOPILOT_ACTIONS),
});

async function requireAdmin() {
  const user = await getSessionUser();
  if (!user) return { error: apiError(401, "unauthorized", "Silakan masuk sebagai admin.") } as const;
  if (user.role !== "admin") return { error: apiError(403, "forbidden", "Halaman ini khusus admin.") } as const;
  return { user } as const;
}

/**
 * POST /api/admin/autopilot (multipart):
 *   items = JSON [{ productName, benefits, audience, style, action }] (1..5)
 *   photo_0 … photo_4 = jpg/png ≤ 5 MB, one per item
 * → { batchId, jobIds }. Jobs are free in credits (chargeCredits:false) but cost real API money.
 */
export async function POST(req: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;

  const form = await req.formData().catch(() => null);
  if (!form) return apiError(400, "invalid_input", "Format data tidak valid (harus multipart/form-data).");

  let rawItems: unknown;
  try {
    rawItems = JSON.parse(String(form.get("items") ?? "[]"));
  } catch {
    return apiError(400, "invalid_input", "Daftar produk tidak valid.");
  }
  const parsed = z.array(Item).min(1).max(AUTOPILOT_MAX_ITEMS).safeParse(rawItems);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const row = typeof issue?.path[0] === "number" ? issue.path[0] + 1 : null;
    const tooMany = Array.isArray(rawItems) && rawItems.length > AUTOPILOT_MAX_ITEMS;
    return apiError(
      400,
      tooMany ? "too_many_items" : "invalid_input",
      tooMany
        ? `Maksimal ${AUTOPILOT_MAX_ITEMS} produk per batch.`
        : `Data produk${row ? ` #${row}` : ""} belum lengkap (${String(issue?.path.slice(1).join(".") || "isian")}).`,
      { row },
    );
  }
  const items = parsed.data;

  const maxBytes = PRICING.freePreview.maxUploadMb * 1024 * 1024;
  const photos: File[] = [];
  for (let i = 0; i < items.length; i++) {
    const f = form.get(`photo_${i}`);
    if (!(f instanceof File) || f.size === 0) return apiError(400, "photo_required", `Foto produk #${i + 1} belum dipilih.`, { row: i + 1 });
    if (!ALLOWED_IMAGE_TYPES.includes(f.type)) return apiError(400, "invalid_photo", `Foto produk #${i + 1} harus JPG atau PNG.`, { row: i + 1 });
    if (f.size > maxBytes) return apiError(400, "photo_too_large", `Foto produk #${i + 1} lebih dari ${PRICING.freePreview.maxUploadMb} MB.`, { row: i + 1 });
    photos.push(f);
  }

  const urls: string[] = [];
  for (const f of photos) {
    const ext = f.type === "image/png" ? "png" : "jpg";
    urls.push(await saveFile("uploads", randomKey(ext, "products"), Buffer.from(await f.arrayBuffer()), f.type));
  }

  const batchId = crypto.randomUUID();
  const jobIds: string[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const input: RenderInput = {
      source: "autopilot",
      actionCode: it.action,
      productName: it.productName,
      benefits: it.benefits,
      audience: it.audience,
      style: it.style,
      productImageUrl: urls[i],
    };
    const r = await createRenderJob({ userId: auth.user.id, chargeCredits: false, batchId, input });
    if (!r.ok) return apiError(500, "job_failed", `Gagal membuat job untuk produk #${i + 1}.`, { batchId, jobIds });
    jobIds.push(r.jobId);
  }
  return json({ batchId, jobIds }, 201);
}

/** GET /api/admin/autopilot → { batches: [{ batchId, createdAt, jobs[], estCostIdr }] } (10 terbaru) */
export async function GET() {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  return json(listAutopilotBatches());
}
