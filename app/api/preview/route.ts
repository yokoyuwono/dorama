import sharp from "sharp";
import { apiError, ipHash, json } from "@/lib/http";
import { rateLimit, resetRateLimit } from "@/lib/ratelimit";
import { ALLOWED_IMAGE_TYPES, randomKey, readFile, saveFile } from "@/lib/storage";
import { generatePreviewCopy } from "@/lib/services/gemini";
import { composeProductImage } from "@/lib/services/image";
import { applyPreviewWatermark } from "@/lib/media/watermark";
import { getSessionUser } from "@/lib/auth/session";
import { getDb, schema } from "@/lib/db";
import { PRICING } from "@/lib/pricing";
import { MAX_UPLOAD_BYTES, PREVIEW_RATE_KEY, PREVIEW_WINDOW_MS, PreviewFields, type PreviewInputData } from "./shared";

/**
 * POST /api/preview (multipart) — Free Preview: 5 hooks + 1 watermarked AI composition.
 * Fields: photo (jpg/png ≤ 5 MB), productName, benefits, audience, style.
 * → { previewId } | 400 invalid_input | 429 preview_limit { resetAt } | 502 generation_failed
 */
export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return apiError(400, "invalid_input", "Data form tidak valid.");
  }

  // 1) Validate text fields.
  const parsed = PreviewFields.safeParse({
    productName: form.get("productName") ?? "",
    benefits: form.get("benefits") ?? "",
    audience: form.get("audience") ?? "",
    style: form.get("style") ?? "",
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return apiError(400, "invalid_input", issue?.message ?? "Data produk belum lengkap.", { field: issue?.path?.[0] ?? null });
  }

  // 2) Validate the photo (declared type, size, and real format via sharp).
  const photo = form.get("photo");
  if (!(photo instanceof File) || photo.size === 0) {
    return apiError(400, "invalid_input", "Upload 1 foto produk (.jpg / .png).", { field: "photo" });
  }
  if (!ALLOWED_IMAGE_TYPES.includes(photo.type)) {
    return apiError(400, "invalid_file_type", "Format foto harus .jpg atau .png.", { field: "photo" });
  }
  if (photo.size > MAX_UPLOAD_BYTES) {
    return apiError(400, "file_too_large", `Ukuran foto maksimal ${PRICING.freePreview.maxUploadMb} MB.`, { field: "photo" });
  }
  const bytes = Buffer.from(await photo.arrayBuffer());
  let format: string | undefined;
  try {
    format = (await sharp(bytes).metadata()).format;
  } catch {
    format = undefined;
  }
  if (format !== "jpeg" && format !== "png") {
    return apiError(400, "invalid_file_type", "File bukan gambar .jpg / .png yang valid.", { field: "photo" });
  }

  // 3) Rate limit: 1 free preview per ip_hash per window (after validation, so typos don't burn the quota).
  const hash = ipHash(req);
  const key = PREVIEW_RATE_KEY(hash);
  const limit = await rateLimit(key, PRICING.freePreview.maxPerWindow, PREVIEW_WINDOW_MS);
  if (!limit.allowed) {
    return apiError(
      429,
      "preview_limit",
      `Jatah Free Preview (${PRICING.freePreview.maxPerWindow}x / ${PRICING.freePreview.windowHours} jam) sudah terpakai. Render video pakai kredit atau tunggu sampai kuota reset.`,
      { resetAt: limit.resetAt.toISOString() },
    );
  }
  const firstInWindow = limit.remaining === PRICING.freePreview.maxPerWindow - 1;

  try {
    const ext = format === "png" ? "png" : "jpg";
    const productImageUrl = await saveFile("uploads", randomKey(ext, "products"), bytes, format === "png" ? "image/png" : "image/jpeg");
    const brief = parsed.data;

    // 4) Hooks (Gemini) + composition (fal.ai Nano Banana 2) in parallel.
    const [copy, composed] = await Promise.all([
      generatePreviewCopy(brief),
      composeProductImage({
        productImageUrl,
        scenePrompt: `${brief.productName} — ${brief.benefits}`.slice(0, 300),
        variant: 0,
        bucket: "uploads",
      }),
    ]);
    if (!copy.hooks.length) throw new Error("Empty hooks from copy generator");

    // 5) Watermark the composition; keep the clean one for the paid render (never exposed).
    const watermarked = await applyPreviewWatermark(await readFile(composed.url));
    const imageUrl = await saveFile("uploads", randomKey("jpg", "previews"), watermarked, "image/jpeg");

    const user = await getSessionUser().catch(() => null);
    const id = crypto.randomUUID();
    const inputData: PreviewInputData = { ...brief, productImageUrl };
    getDb()
      .insert(schema.renderJobs)
      .values({
        id,
        userId: user?.id ?? null,
        ipHash: hash,
        jobType: "free_preview",
        actionCode: "free_preview",
        status: "completed",
        progressStep: 4,
        progressLabel: "Preview siap",
        creditsCharged: 0,
        inputData,
        scriptOutput: { hooks: copy.hooks, imagePrompt: copy.imagePrompt },
        outputUrls: { imageUrl, cleanImageUrl: composed.url },
        completedAt: new Date(),
      })
      .run();

    return json({ previewId: id });
  } catch (e) {
    console.error("[preview] generation failed", e);
    // Don't burn the visitor's only free preview on our own failure.
    if (firstInWindow) resetRateLimit(key);
    return apiError(502, "generation_failed", "AI sedang sibuk dan preview gagal dibuat. Coba lagi dalam beberapa saat — kuota gratismu tidak terpakai.");
  }
}
