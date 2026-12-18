/**
 * Product composition image — fal.ai "Nano Banana 2" (PRD step 2).
 * Places the real product into the hand/scene of a local AI influencer, keeping the label intact.
 * MOCK_MODE: builds a 9:16 composition locally with sharp (illustrated creator + the uploaded product).
 */
import "server-only";
import sharp from "sharp";
import { env, mockDelay } from "@/lib/env";
import { falRun, FAL_MODELS } from "@/lib/fal";
import { PROMPTS, render } from "@/lib/prompts";
import { readFile, saveFile, randomKey } from "@/lib/storage";
import { PROVIDERS, recordUsage } from "@/lib/providers";

export type ComposeInput = {
  productImageUrl: string;
  scenePrompt: string;
  /** 0..2 — which influencer look (angle switcher in the preview UI) */
  variant?: number;
  /** where to store the result */
  bucket?: "uploads" | "outputs";
};
export type ComposeResult = { url: string; width: number; height: number };

const W = 720;
const H = 1280;

const PALETTES = [
  { bg1: "#ECFCCB", bg2: "#F8FAFC", skin: "#C68B59", hair: "#1F2937", top: "#0F172A", accent: "#9EFF00", hijab: "#84CC16" },
  { bg1: "#E0F2FE", bg2: "#F8FAFC", skin: "#D4A373", hair: "#3F2A1D", top: "#F97316", accent: "#9EFF00", hijab: null },
  { bg1: "#FEF3C7", bg2: "#F8FAFC", skin: "#B07D52", hair: "#111827", top: "#334155", accent: "#9EFF00", hijab: null },
];

function creatorSvg(variant: number) {
  const p = PALETTES[variant % PALETTES.length];
  const head = p.hijab
    ? `<path d="M360 250c-95 0-150 70-150 160 0 70 25 120 60 150h180c35-30 60-80 60-150 0-90-55-160-150-160z" fill="${p.hijab}"/>
       <ellipse cx="360" cy="420" rx="88" ry="104" fill="${p.skin}"/>`
    : `<ellipse cx="360" cy="400" rx="92" ry="110" fill="${p.skin}"/>
       <path d="M262 390c0-95 45-150 98-150s100 55 100 150c-20-55-55-80-100-80s-78 25-98 80z" fill="${p.hair}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.bg1}"/><stop offset="1" stop-color="${p.bg2}"/></linearGradient>
      <radialGradient id="glow" cx="0.5" cy="0.35" r="0.6"><stop offset="0" stop-color="#ffffff" stop-opacity="0.9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#bg)"/>
    <rect width="${W}" height="${H}" fill="url(#glow)"/>
    <rect x="40" y="120" width="180" height="260" rx="18" fill="#ffffff" opacity="0.55"/>
    <rect x="520" y="160" width="150" height="120" rx="16" fill="#ffffff" opacity="0.45"/>
    <path d="M150 1280c0-230 95-640 210-640s210 410 210 640z" fill="${p.top}"/>
    <rect x="320" y="500" width="80" height="90" fill="${p.skin}"/>
    ${head}
    <ellipse cx="325" cy="420" rx="9" ry="11" fill="#1F2937"/><ellipse cx="395" cy="420" rx="9" ry="11" fill="#1F2937"/>
    <path d="M330 470q30 26 60 0" stroke="#7C2D12" stroke-width="7" fill="none" stroke-linecap="round"/>
    <path d="M470 1280l60-430c8-50 70-60 90-10l-20 440z" fill="${p.top}"/>
    <ellipse cx="560" cy="860" rx="58" ry="48" fill="${p.skin}"/>
  </svg>`;
}

async function mockCompose(input: ComposeInput): Promise<ComposeResult> {
  await mockDelay(1800);
  const variant = input.variant ?? 0;
  const base = sharp(Buffer.from(creatorSvg(variant))).png();
  const productBuf = await readFile(input.productImageUrl);
  const PW = 300;
  const PH = 380;
  const product = await sharp(productBuf).rotate().resize(PW, PH, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toBuffer();
  const card = await sharp({
    create: { width: PW + 28, height: PH + 28, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0.92 } },
  })
    .composite([
      { input: Buffer.from(`<svg width="${PW + 28}" height="${PH + 28}"><rect x="0" y="0" width="${PW + 28}" height="${PH + 28}" rx="22" fill="#fff"/></svg>`), blend: "dest-in" },
      { input: product, left: 14, top: 14 },
    ])
    .png()
    .toBuffer();
  const shadow = Buffer.from(
    `<svg width="${W}" height="${H}"><rect x="${392}" y="${560}" width="${PW + 28}" height="${PH + 28}" rx="24" fill="#0F172A" opacity="0.18"/></svg>`,
  );
  const out = await base
    .composite([
      { input: shadow, left: 0, top: 0 },
      { input: card, left: 380, top: 545 },
    ])
    .jpeg({ quality: 86 })
    .toBuffer();
  const url = await saveFile(input.bucket ?? "outputs", randomKey("jpg", "images"), out, "image/jpeg");
  return { url, width: W, height: H };
}

export async function composeProductImage(input: ComposeInput): Promise<ComposeResult> {
  if (env.MOCK_MODE || !env.FAL_KEY) {
    recordUsage("fal", PROVIDERS.fal.imageUsd, { ref: "gambar", mock: true });
    return mockCompose(input);
  }
  const influencer = PROMPTS.imageComposition.influencers[(input.variant ?? 0) % PROMPTS.imageComposition.influencers.length];
  const prompt = render(PROMPTS.imageComposition.template, { influencer, scenePrompt: input.scenePrompt });
  const imageUrl = input.productImageUrl.startsWith("http") ? input.productImageUrl : `${env.APP_URL}${input.productImageUrl}`;
  const res = await falRun<{ images: Array<{ url: string; width?: number; height?: number }> }>(FAL_MODELS.image, {
    prompt,
    image_urls: [imageUrl],
    aspect_ratio: "9:16",
    num_images: 1,
    output_format: "jpeg",
  });
  recordUsage("fal", PROVIDERS.fal.imageUsd, { ref: "gambar", mock: false });
  const img = res.images?.[0];
  if (!img) throw new Error("fal.ai returned no image");
  const bytes = await readFile(img.url);
  const url = await saveFile(input.bucket ?? "outputs", randomKey("jpg", "images"), bytes, "image/jpeg");
  return { url, width: img.width ?? 1080, height: img.height ?? 1920 };
}
