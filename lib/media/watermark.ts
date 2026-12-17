/**
 * Free-preview watermark (PRD §3.1 "watermark tipis").
 * Subtle diagonal, repeated "KilatAds AI • PREVIEW" text at low opacity plus a small corner badge.
 * Pure sharp/SVG — text rendering uses system fonts (Inter / DejaVu); the lightning-bolt marks are
 * vector paths so the watermark stays visible even on a server without fonts.
 */
import "server-only";
import sharp from "sharp";

export type WatermarkOptions = {
  text?: string;
  /** opacity of the repeated diagonal pattern (0..1) */
  opacity?: number;
  /** output format of the returned buffer */
  format?: "jpeg" | "png";
};

const FONT = "Inter, 'Inter Variable', 'DejaVu Sans', Arial, Helvetica, sans-serif";
const BOLT = "M7 0L0 10h5l-1.5 8L11 7H6z"; // ~11x18 lightning bolt

function escapeXml(s: string) {
  return s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);
}

function patternSvg(width: number, height: number, text: string, opacity: number) {
  const unit = Math.max(width, height) / 1280; // scale relative to a 720x1280 frame
  const fontSize = Math.round(26 * unit);
  const rowGap = Math.round(150 * unit);
  const colGap = Math.round(430 * unit);
  const diag = Math.ceil(Math.sqrt(width * width + height * height));
  const rows: string[] = [];
  let r = 0;
  for (let y = -diag; y < diag; y += rowGap, r++) {
    const offset = (r % 2) * (colGap / 2);
    for (let x = -diag + offset; x < diag; x += colGap) {
      rows.push(
        `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">` +
          `<path d="${BOLT}" transform="translate(0 ${(-fontSize * 0.75).toFixed(1)}) scale(${(fontSize / 18).toFixed(3)})" fill="#ffffff"/>` +
          `<text x="${Math.round(fontSize * 0.85)}" y="0" font-family="${FONT}" font-size="${fontSize}" font-weight="700" letter-spacing="1" fill="#ffffff">${escapeXml(text)}</text>` +
          `</g>`,
      );
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <g opacity="${opacity}" transform="rotate(-30 ${width / 2} ${height / 2})" style="mix-blend-mode:normal">
      <g stroke="#0F172A" stroke-opacity="0.35" stroke-width="${Math.max(1, Math.round(unit))}" paint-order="stroke">${rows.join("")}</g>
    </g>
  </svg>`;
}

function badgeSvg(width: number, height: number) {
  const unit = Math.max(width, height) / 1280;
  const h = Math.round(40 * unit);
  const w = Math.round(176 * unit);
  const m = Math.round(20 * unit);
  const fs = Math.round(16 * unit);
  const x = width - w - m;
  const y = height - h - m;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#0F172A" fill-opacity="0.82"/>
    <rect x="${x + Math.round(8 * unit)}" y="${y + Math.round(8 * unit)}" width="${h - Math.round(16 * unit)}" height="${h - Math.round(16 * unit)}" rx="${Math.round(6 * unit)}" fill="#9EFF00"/>
    <path d="${BOLT}" fill="#0F172A" transform="translate(${x + Math.round(14 * unit)} ${y + Math.round(11 * unit)}) scale(${(unit * 1.0).toFixed(3)})"/>
    <text x="${x + h + Math.round(2 * unit)}" y="${y + h / 2 + fs * 0.36}" font-family="${FONT}" font-size="${fs}" font-weight="700" fill="#FFFFFF" letter-spacing="0.5">KilatAds AI</text>
  </svg>`;
}

/** Returns the watermarked image bytes (same dimensions as the input). */
export async function applyPreviewWatermark(input: Buffer, opts: WatermarkOptions = {}): Promise<Buffer> {
  const text = opts.text ?? "KilatAds AI • PREVIEW";
  const opacity = opts.opacity ?? 0.22;
  // Bake EXIF orientation first so the overlay matches the visible frame.
  const { data, info } = await sharp(input).rotate().toBuffer({ resolveWithObject: true });
  const width = info.width;
  const height = info.height;
  const out = sharp(data).composite([
    { input: Buffer.from(patternSvg(width, height, text, opacity)), left: 0, top: 0 },
    { input: Buffer.from(badgeSvg(width, height)), left: 0, top: 0 },
  ]);
  return opts.format === "png" ? out.png().toBuffer() : out.jpeg({ quality: 84 }).toBuffer();
}
