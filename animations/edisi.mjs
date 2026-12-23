// One seller photo in, what the magazine template needs out: a sharp copy (Real-ESRGAN x4), the dish cut
// out of it with whatever holds it (U²-Net, plus Depth Anything V2 Small for the tray or leaves under it),
// its depth, a soft shadow, and three close-up windows.
// Nothing is traced by hand. All on CPU; the models are fetched once into .cache/.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { potongUtuh } from "./potong.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, ".cache");
const DEPTH_URL = "https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx";
const DEPTH_SHA = "d2b11a11c1d4a12b47608fa65a17ee9a4c605b55ee1730c8e3b526304f2562be";
const Q = 4; // colour is 4x the photo

async function depthModel() {
  const file = path.join(dir, "depth_anything_v2_vits.onnx");
  if (fs.existsSync(file)) return file;
  const r = await fetch(DEPTH_URL); if (!r.ok) throw new Error(`Unduh model gagal: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (createHash("sha256").update(b).digest("hex") !== DEPTH_SHA) throw new Error("Model tidak cocok dengan sidik jarinya");
  fs.writeFileSync(file + ".part", b); fs.renameSync(file + ".part", file);
  return file;
}

// mean over a (2r+1) square, in constant time per pixel
function box(a, w, h, r) {
  const s = new Float64Array((w + 1) * (h + 1)), o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += a[y * w + x]; s[(y + 1) * (w + 1) + x + 1] = s[y * (w + 1) + x + 1] + row; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1), y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    o[y * w + x] = (s[y1 * (w + 1) + x1] - s[y0 * (w + 1) + x1] - s[y1 * (w + 1) + x0] + s[y0 * (w + 1) + x0]) / ((x1 - x0) * (y1 - y0));
  }
  return o;
}

// guided filter: the soft mask `p` is bent to the edges that are really in the picture `I` (both 0..1)
function guided(I, p, w, h, r, eps) {
  const mI = box(I, w, h, r), mp = box(p, w, h, r), mIp = box(I.map((v, i) => v * p[i]), w, h, r), mII = box(I.map((v) => v * v), w, h, r);
  const a = mI.map((v, i) => (mIp[i] - v * mp[i]) / (mII[i] - v * v + eps)), b = mp.map((v, i) => v - a[i] * mI[i]);
  const ma = box(a, w, h, r), mb = box(b, w, h, r);
  return I.map((v, i) => ma[i] * v + mb[i]);
}

// Food without the thing that holds it looks spilt, and U²-Net drops trays and leaves as background. The
// depth map shows them: fit the ground the scene rests on (a flat surface is linear in this kind of depth) to
// the edges of the frame, then keep what stands well above it and hangs together with the dish. If that
// runs along much of the frame it is a table top, not a tray, and the dish's own outline is kept.
function holder(d, W, H, dish) {
  const pts = [], band = Math.round(Math.min(W, H) * 0.14), step = Math.max(1, Math.round(W / 170));
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) if (dish[y * W + x] < 40 && (x < band || y < band || x >= W - band || y >= H - band)) pts.push([x / W, y / H, d[y * W + x]]);
  if (pts.length < 50) return dish;
  let seed = 1; const pick = () => pts[(((seed = (seed * 16807) % 2147483647) / 2147483647) * pts.length) | 0];
  let ground = null, best = -Infinity;
  for (let it = 0; it < 600; it++) {
    const [a, b, c] = [pick(), pick(), pick()], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], det = u[0] * v[1] - u[1] * v[0];
    if (Math.abs(det) < 1e-4) continue;
    const kx = (u[2] * v[1] - u[1] * v[2]) / det, ky = (u[0] * v[2] - u[2] * v[0]) / det, k = a[2] - kx * a[0] - ky * a[1];
    let score = 0; for (const [x, y, z] of pts) { const e = z - (k + kx * x + ky * y); if (Math.abs(e) < 12) score++; else if (e < -12) score -= 0.6; } // hardly anything lies under the ground
    if (score > best) (best = score), (ground = [k, kx, ky]);
  }
  if (!ground) return dish;
  const above = (i) => d[i] - (ground[0] + (ground[1] * (i % W)) / W + (ground[2] * ((i / W) | 0)) / H);
  const inside = [], got = new Uint8Array(W * H), todo = [];
  for (let i = 0; i < W * H; i++) if (dish[i] > 127) inside.push(above(i)), (got[i] = 1), todo.push(i);
  inside.sort((a, b) => a - b);
  const margin = Math.max(18, inside[inside.length >> 1] * 0.22);
  while (todo.length) { const i = todo.pop(), x = i % W; for (const j of [x ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (j >= 0 && j < W * H && !got[j] && above(j) > margin) (got[j] = 1), todo.push(j); }
  let rim = 0; for (let x = 0; x < W; x++) rim += got[x] + got[(H - 1) * W + x]; for (let y = 0; y < H; y++) rim += got[y * W] + got[y * W + W - 1];
  if (rim > (W + H) * 2 * 0.35) return dish;
  return Uint8Array.from(got, (v, i) => (v ? 255 : dish[i]));
}

// three portrait windows that show the most colour and texture of the dish
function windows(rgb, mask, W, H, bboxH, aspect) {
  let h = Math.round(Math.max(H * 0.4, Math.min(H * 0.6, bboxH * 0.72))), w = Math.round(h * aspect);
  if (w > W) (w = W), (h = Math.round(w / aspect));
  const gray = Float32Array.from({ length: W * H }, (_, i) => 0.3 * rgb[i * 3] + 0.59 * rgb[i * 3 + 1] + 0.11 * rgb[i * 3 + 2]);
  const sum = [new Float64Array((W + 1) * (H + 1)), new Float64Array((W + 1) * (H + 1))];
  for (let y = 0; y < H; y++) {
    const row = [0, 0];
    for (let x = 0; x < W; x++) {
      const i = y * W + x, m = mask[i] / 255, hi = Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]), lo = Math.min(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
      const edge = Math.abs(gray[i] - gray[y * W + Math.min(W - 1, x + 2)]) + Math.abs(gray[i] - gray[Math.min(H - 1, y + 2) * W + x]);
      row[0] += m * (0.15 + (hi - lo) / (hi || 1)) * (6 + Math.min(edge, 60)); row[1] += m;
      for (let k = 0; k < 2; k++) sum[k][(y + 1) * (W + 1) + x + 1] = sum[k][y * (W + 1) + x + 1] + row[k];
    }
  }
  const area = (s, x, y) => s[(y + h) * (W + 1) + x + w] - s[y * (W + 1) + x + w] - s[(y + h) * (W + 1) + x] + s[y * (W + 1) + x];
  const all = [];
  for (let y = 0; y <= H - h; y += Math.max(1, Math.round(H * 0.025))) for (let x = 0; x <= W - w; x += Math.max(1, Math.round(W * 0.025))) all.push({ x, y, w, h, score: area(sum[0], x, y) * Math.min(1, area(sum[1], x, y) / (w * h * 0.92)) ** 5 });
  all.sort((a, b) => b.score - a.score);
  const overlap = (a, b) => { const i = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); return i / (a.w * a.h + b.w * b.h - i); };
  const pick = [];
  for (const limit of [0.25, 0.45, 0.7, 1]) for (const c of all) { if (pick.length === 3) break; if (c.score > all[0].score * 0.35 && pick.every((p) => p !== c && overlap(p, c) <= limit)) pick.push(c); }
  while (pick.length < 3) pick.push(all[0]);
  return pick.map((c) => [c.x, c.y, c.w, c.h]);
}

export async function edisi(file) {
  const src = fs.readFileSync(file), id = createHash("sha256").update(src).update("edisi-v5").digest("hex").slice(0, 16);
  const out = (n) => path.join(dir, `${id}-${n}`), manifest = out("edisi.json");
  if (fs.existsSync(manifest)) return { data: manifest };
  fs.mkdirSync(dir, { recursive: true });
  const ort = await import("onnxruntime-node");
  // phone photos carry an EXIF rotation; bake it in, and keep the size the upscaler can take
  const base = await sharp(src).rotate().flatten({ background: "#fff" }).removeAlpha().resize(900, 900, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
  const { width: W, height: H } = await sharp(base).metadata(), BW = W * Q, BH = H * Q;

  // sharp colour: the upscaler blended with a plain resize, then a light clean-up. Nothing is redrawn.
  const raw = await sharp(base).raw().toBuffer(), inp = new Float32Array(3 * W * H);
  for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) inp[c * W * H + i] = raw[i * 3 + c] / 255;
  const net = await ort.InferenceSession.create(path.join(here, "model/realesr-general-x4v3.onnx")), up = (await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", inp, [1, 3, H, W]) }))[net.outputNames[0]].data;
  const lan = await sharp(base).resize(BW, BH, { kernel: "lanczos3" }).raw().toBuffer(), mix = Buffer.alloc(BW * BH * 3);
  for (let i = 0; i < BW * BH; i++) for (let c = 0; c < 3; c++) mix[i * 3 + c] = Math.max(0, Math.min(255, up[c * BW * BH + i] * 255 * 0.72 + lan[i * 3 + c] * 0.28));
  const big = await sharp(mix, { raw: { width: BW, height: BH, channels: 3 } }).normalise({ lower: 0.2, upper: 99.8 }).modulate({ brightness: 1.02, saturation: 1.05 }).sharpen({ sigma: 0.8 }).raw().toBuffer();
  const rawBig = { raw: { width: BW, height: BH, channels: 3 } };

  // how near everything is (white = near)
  const D = 518, px = await sharp(base).resize(D, D, { fit: "fill", kernel: "cubic" }).raw().toBuffer(), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], x = new Float32Array(3 * D * D);
  for (let i = 0; i < D * D; i++) for (let c = 0; c < 3; c++) x[c * D * D + i] = (px[i * 3 + c] / 255 - mean[c]) / std[c];
  const dn = await ort.InferenceSession.create(await depthModel()), dd = (await dn.run({ [dn.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, D, D]) }))[dn.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (const v of dd) (lo = Math.min(lo, v)), (hi = Math.max(hi, v));
  const d1 = await sharp(Buffer.from(Uint8Array.from(dd, (v) => ((v - lo) / (hi - lo)) * 255)), { raw: { width: D, height: D, channels: 1 } }).resize(W, H, { fit: "fill" }).toColourspace("b-w").raw().toBuffer();

  // the cut-out (the dish and what holds it), its edge refined against the picture at twice the photo size
  const dish = await potongUtuh(base), found = holder(d1, W, H, dish), W2 = W * 2, H2 = H * 2;
  const g2 = await sharp(big, rawBig).resize(W2, H2).greyscale().raw().toBuffer();
  const p2 = await sharp(Buffer.from(found), { raw: { width: W, height: H, channels: 1 } }).resize(W2, H2, { kernel: "cubic" }).toColourspace("b-w").raw().toBuffer();
  const I = Float32Array.from({ length: W2 * H2 }, (_, i) => g2[i * (g2.length / (W2 * H2))] / 255), p = Float32Array.from(p2, (v) => v / 255);
  const q = guided(I, p, W2, H2, 7, 1e-3), reach = box(p.map((v) => (v > 0.5 ? 1 : 0)), W2, H2, 7);
  const a2 = Buffer.from(Uint8Array.from(q, (v, i) => (reach[i] > 0.02 ? Math.max(0, Math.min(255, ((v - 0.52) * 2.4 + 0.5) * 255)) : 0)));
  const alpha = await sharp(a2, { raw: { width: W2, height: H2, channels: 1 } }).resize(BW, BH, { kernel: "cubic" }).toColourspace("b-w").raw().toBuffer();

  // the box around the dish, in photo pixels
  let x0 = W2, y0 = H2, x1 = 0, y1 = 0;
  for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (a2[y * W2 + x] > 127) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  const pad = 6, bx = Math.max(0, Math.floor(x0 / 2) - pad), by = Math.max(0, Math.floor(y0 / 2) - pad);
  const bbox = [bx, by, Math.min(W - bx, Math.ceil(x1 / 2) + pad - bx), Math.min(H - by, Math.ceil(y1 / 2) + pad - by)];
  const area = { left: bbox[0] * Q, top: bbox[1] * Q, width: bbox[2] * Q, height: bbox[3] * Q };
  const cutA = await sharp(alpha, { raw: { width: BW, height: BH, channels: 1 } }).extract(area).toColourspace("b-w").raw().toBuffer();
  const cutRGB = await sharp(big, rawBig).extract(area).raw().toBuffer();
  const cut = await sharp(cutRGB, { raw: { width: area.width, height: area.height, channels: 3 } }).joinChannel(cutA, { raw: { width: area.width, height: area.height, channels: 1 } }).png().toBuffer();
  await sharp(cut).resize(2200, 2200, { fit: "inside", withoutEnlargement: true }).png().toFile(out("potong.png"));

  // soft shadow of the silhouette, on a canvas 20% larger on every side
  const sw = Math.round(bbox[2] * 0.6), sh = Math.round(bbox[3] * 0.6), m = Math.round(Math.max(sw, sh) * 0.2);
  const sil = await sharp(cutA, { raw: { width: area.width, height: area.height, channels: 1 } }).resize(sw, sh, { fit: "fill" }).extend({ top: m, bottom: m, left: m, right: m, background: "#000" }).toColourspace("b-w").raw().toBuffer();
  const soft = await sharp(sil, { raw: { width: sw + 2 * m, height: sh + 2 * m, channels: 1 } }).blur(Math.max(2, m * 0.32)).toColourspace("b-w").raw().toBuffer();
  await sharp(Buffer.alloc((sw + 2 * m) * (sh + 2 * m) * 3), { raw: { width: sw + 2 * m, height: sh + 2 * m, channels: 3 } }).joinChannel(soft, { raw: { width: sw + 2 * m, height: sh + 2 * m, channels: 1 } }).png().toFile(out("bayang.png"));

  // depth of the cut-out, stretched over its own range and carried past the outline
  const inside = Float32Array.from(found, (v) => (v > 127 ? 1 : 0)), seen = [...d1].filter((_, i) => inside[i]).sort((a, b) => a - b);
  const near = seen[Math.floor(seen.length * 0.98)] ?? 255, far = seen[Math.floor(seen.length * 0.02)] ?? 0;
  const dv = Float32Array.from(d1, (v, i) => (inside[i] ? Math.max(0, Math.min(1, (v - far) / (near - far || 1))) : 0)), r = Math.round(Math.max(W, H) * 0.02), wsum = box(inside, W, H, r), vsum = box(dv.map((v, i) => v * inside[i]), W, H, r);
  const filled = dv.map((v, i) => (inside[i] ? v : wsum[i] > 1e-4 ? vsum[i] / wsum[i] : 0));
  const depth = box(filled, W, H, 3);
  await sharp(Buffer.from(Uint8Array.from(depth, (v) => v * 255)), { raw: { width: W, height: H, channels: 1 } }).extract({ left: bbox[0], top: bbox[1], width: bbox[2], height: bbox[3] }).png().toFile(out("kedalaman.png"));

  // the close-ups magnify this a lot, so it gets an extra pass of local contrast
  await sharp(big, rawBig).resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).sharpen({ sigma: 2.6, m1: 0.9, m2: 1.1 }).jpeg({ quality: 92, chromaSubsampling: "4:4:4" }).toFile(out("foto.jpg"));
  const crops = windows(raw, dish, W, H, bbox[3], 1000 / 1400); // close-ups stay on the food, not the tray
  fs.writeFileSync(manifest, JSON.stringify({ size: [W, H], bbox, shadow: { margin: m / sw, marginY: m / sh }, crops, photo: `${id}-foto.jpg`, cut: `${id}-potong.png`, soft: `${id}-bayang.png`, depth: `${id}-kedalaman.png` }));
  return { data: manifest };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(await edisi(process.argv[2]));
