/** Helpers shared by the /api/preview route handlers (server-only). */
import "server-only";
import { z } from "zod";
import { PRICING } from "@/lib/pricing";
import { PROMPTS } from "@/lib/prompts";

export const PREVIEW_RATE_KEY = (hash: string) => `preview:${hash}`;
export const PREVIEW_WINDOW_MS = PRICING.freePreview.windowHours * 3600_000;
export const MAX_UPLOAD_BYTES = PRICING.freePreview.maxUploadMb * 1024 * 1024;

const STYLE_CODES = PROMPTS.styles.map((s) => s.code) as [string, ...string[]];

export const PreviewFields = z.object({
  productName: z
    .string()
    .trim()
    .min(2, "Nama produk minimal 2 karakter.")
    .max(80, "Nama produk maksimal 80 karakter."),
  benefits: z
    .string()
    .trim()
    .min(8, "Ceritakan keunggulan produk minimal 8 karakter.")
    .max(400, "Keunggulan maksimal 400 karakter."),
  audience: z
    .string()
    .trim()
    .min(3, "Target audiens minimal 3 karakter.")
    .max(120, "Target audiens maksimal 120 karakter."),
  style: z.enum(STYLE_CODES, { message: "Pilih gaya bahasa iklan." }),
});
export type PreviewFieldsInput = z.infer<typeof PreviewFields>;

/** Shape stored in render_jobs.input_data for free previews. */
export type PreviewInputData = PreviewFieldsInput & { productImageUrl: string };
