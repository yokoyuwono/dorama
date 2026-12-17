/** Step 2 — product composition image (reuses the free preview's clean image when available). */
import "server-only";
import sharp from "sharp";
import { composeProductImage } from "@/lib/services/image";
import { readFile, saveFile, randomKey } from "@/lib/storage";
import type { VideoScript } from "@/lib/services/gemini";
import type { PipelineCtx } from "./types";

export async function stepImage(ctx: PipelineCtx, script: VideoScript): Promise<string> {
  const prev = ctx.intermediate.compositionUrl;
  if (typeof prev === "string" && prev) return prev;
  // Cost guardrail: the preview already paid for a clean composition — never generate it twice.
  const clean = ctx.input.cleanImageUrl;
  const url =
    clean ||
    (
      await composeProductImage({
        productImageUrl: ctx.input.productImageUrl,
        scenePrompt: script.scene_1_image_prompt,
        bucket: "outputs",
      })
    ).url;
  ctx.persistIntermediate({ compositionUrl: url });
  return url;
}

function xmlEscape(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wrap(text: string, maxChars: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, "") + "…";
    return kept;
  }
  return lines;
}

/**
 * image_ad final asset: 1080x1920 JPEG — composition fitted on a blurred fill of itself,
 * with the hook in a neon-lime box near the top (TikTok/Shopee feed-ready).
 */
export async function finalizeImageAd(compositionUrl: string, hook: string): Promise<string> {
  const W = 1080;
  const H = 1920;
  const src = await readFile(compositionUrl);
  const bg = await sharp(src).rotate().resize(W, H, { fit: "cover" }).blur(30).modulate({ brightness: 0.9 }).toBuffer();
  const fg = await sharp(src).rotate().resize(W, H, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();

  const layers: Parameters<ReturnType<typeof sharp>["composite"]>[0] = [{ input: fg, left: 0, top: 0 }];
  const lines = hook ? wrap(hook, 26, 3) : [];
  if (lines.length) {
    const fontSize = 58;
    const lh = 74;
    const padX = 44;
    const boxW = Math.min(W - 120, Math.max(...lines.map((l) => l.length)) * fontSize * 0.58 + padX * 2);
    const boxH = lines.length * lh + 52;
    const x = (W - boxW) / 2;
    const y = 190;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
      <rect x="${x}" y="${y}" width="${boxW}" height="${boxH}" rx="26" fill="#9EFF00"/>
      ${lines
        .map(
          (l, i) =>
            `<text x="${W / 2}" y="${y + 26 + lh * (i + 1) - 18}" text-anchor="middle" font-family="DejaVu Sans, Inter, Arial, sans-serif" font-weight="700" font-size="${fontSize}" fill="#0F172A">${xmlEscape(l)}</text>`,
        )
        .join("")}
    </svg>`;
    layers.push({ input: Buffer.from(svg), left: 0, top: 0 });
  }
  const out = await sharp(bg).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  return saveFile("outputs", randomKey("jpg", "ads"), out, "image/jpeg");
}
