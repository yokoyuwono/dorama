// One photo of a drink in a clear cup → what the 3D cup needs: outline, fill level, drink colours and the printed logo.
// A see-through cup cannot be lifted out of a photo (its background shows through), so the cup is rebuilt from these measurements.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import sharp from "sharp"; import { potong } from "./potong.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, ".cache");
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1] ?? 0;

export async function gelas(file) {
  const src = fs.readFileSync(file), id = createHash("sha256").update(src).update("gelas-v1").digest("hex").slice(0, 16), out = { data: path.join(dir, id + "-gelas.json"), logo: path.join(dir, id + "-logo.png") };
  if (fs.existsSync(out.data)) return out;
  const cut = await potong(file), { width: W, height: H } = await sharp(cut).metadata(), mask = await sharp(cut).extractChannel(3).raw().toBuffer();
  const rgb = await sharp(src).rotate().flatten({ background: "#fff" }).removeAlpha().resize(W, H, { fit: "fill" }).raw().toBuffer();
  // outline: left and right edge of every row, turned into a radius around a (possibly leaning) axis
  let rows = []; for (let y = 0; y < H; y++) { let a = -1, b = -1; for (let x = 0; x < W; x++) if (mask[y * W + x] > 128) { if (a < 0) a = x; b = x; } if (b - a > W * 0.03) rows.push([y, a, b]); }
  const wide = med(rows.map((r) => r[2] - r[1])); rows = rows.filter((r) => r[2] - r[1] > wide * 0.5);
  const y0 = rows[0][0], y1 = rows.at(-1)[0], N = 40, prof = Array.from({ length: N + 1 }, (_, i) => { const y = y1 - ((y1 - y0) * i) / N, near = rows.filter((r) => Math.abs(r[0] - y) <= Math.max(1.5, (y1 - y0) / 60)); return { y, c: med(near.map((r) => (r[1] + r[2]) / 2)), r: med(near.map((r) => (r[2] - r[1]) / 2)) }; });
  // straight wall fitted through the middle: robust against ruffled seals above and the rounded front of the foot below
  const midp = prof.slice(Math.round(N * 0.2), Math.round(N * 0.8)), mx = midp.reduce((s, p) => s + p.y, 0) / midp.length, mr = midp.reduce((s, p) => s + p.r, 0) / midp.length, slope = midp.reduce((s, p) => s + (p.y - mx) * (p.r - mr), 0) / midp.reduce((s, p) => s + (p.y - mx) ** 2, 0), wall = (y) => mr + slope * (y - mx), axis = (y) => med(midp.map((p) => p.c)) + 0 * y;
  // colour: middle of each row, ignoring dark print and glare
  const lum = (i) => 0.3 * rgb[i] + 0.59 * rgb[i + 1] + 0.11 * rgb[i + 2], strip = Array.from({ length: 24 }, (_, k) => { const y = Math.round(y1 - ((y1 - y0) * (k + 0.5)) / 24), px = []; for (let yy = y - 1; yy <= y + 1; yy++) for (let x = Math.round(axis(y) - wall(y) * 0.72); x < axis(y) + wall(y) * 0.72; x++) px.push((yy * W + x) * 3); const m = med(px.map(lum)), ok = px.filter((i) => Math.abs(lum(i) - m) < 34); return [0, 1, 2].map((c) => med(ok.map((i) => rgb[i + c]))); });
  // the drink starts where the colour becomes that of the middle of the cup
  const sat = (c) => (Math.max(...c) - Math.min(...c)) / (Math.max(...c) + 1), ref = med(strip.slice(6, 16).map(sat)); let top = 23; while (top > 12 && sat(strip[top]) < ref * 0.62) top--;
  // logo: ink much darker than the drink around it, away from the edges
  const inX = (y) => [axis(y) - wall(y) * 0.8, axis(y) + wall(y) * 0.8], ink = new Uint8Array(W * H), id2 = new Int32Array(W * H), blobs = []; for (let y = Math.round(y0 + (y1 - y0) * 0.18); y < y0 + (y1 - y0) * 0.86; y++) { const [a, b] = inX(y), c = strip[Math.max(0, Math.min(23, Math.floor(((y1 - y) / (y1 - y0)) * 24)))], L = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]; for (let x = Math.round(a); x < b; x++) if (lum((y * W + x) * 3) < L * 0.55) ink[y * W + x] = 1; }
  for (let s = 0; s < W * H; s++) { if (!ink[s] || id2[s]) continue; const st = [s], b = { n: 0, x0: W, x1: 0, y0: H, y1: 0 }; id2[s] = 1; while (st.length) { const i = st.pop(), x = i % W, y = (i / W) | 0; b.n++; b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * W + dx; if (ink[j] && !id2[j]) { id2[j] = 1; st.push(j); } } } blobs.push(b); }
  let logo = null; if (blobs.length) { blobs.sort((a, b) => b.n - a.n); const B = { ...blobs[0] }; for (let k = 0; k < 4; k++) for (const b of blobs) { const g = (y1 - y0) * 0.07; if (b.x0 < B.x1 + g && b.x1 > B.x0 - g && b.y0 < B.y1 + g && b.y1 > B.y0 - g) { B.x0 = Math.min(B.x0, b.x0); B.x1 = Math.max(B.x1, b.x1); B.y0 = Math.min(B.y0, b.y0); B.y1 = Math.max(B.y1, b.y1); } } if (B.n > 60) logo = B; }
  const S = 0.6 / wall(y0 + (y1 - y0) * 0.06), Y = (y) => (y1 - y) * S; // rim radius 0.6
  const res = { tinggi: +Y(y0).toFixed(3), kaki: +(wall(y1 - (y1 - y0) * 0.05) * S).toFixed(3), isi: +(((top + 1) / 24) * Y(y0)).toFixed(3), warna: strip, logo: null };
  if (logo) {
    const p = 5, x = logo.x0 - p, y = logo.y0 - p, w = logo.x1 - logo.x0 + 2 * p, h = logo.y1 - logo.y0 + 2 * p, Q = 4, ort = await import("onnxruntime-node"), crop = await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).extract({ left: x, top: y, width: w, height: h }).raw().toBuffer(), inp = new Float32Array(3 * w * h); for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) inp[c * w * h + i] = crop[i * 3 + c] / 255;
    const net = await ort.InferenceSession.create(path.join(here, "model", "realesr-general-x4v3.onnx")), o = (await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", inp, [1, 3, h, w]) }))[net.outputNames[0]].data, n = w * h * Q * Q, g = new Float32Array(n); for (let i = 0; i < n; i++) g[i] = 0.3 * o[i] + 0.59 * o[n + i] + 0.11 * o[2 * n + i];
    // ink = how far below the local drink brightness; the paper level is the bright end of a wide neighbourhood
    const ww = w * Q, hh = h * Q, cell = 24, gw = Math.ceil(ww / cell), gh = Math.ceil(hh / cell), hi = Array.from({ length: gw * gh }, (_, k) => { const cx = (k % gw) * cell, cy = Math.floor(k / gw) * cell, a = []; for (let yy = Math.max(0, cy - 40); yy < Math.min(hh, cy + 64); yy += 3) for (let xx = Math.max(0, cx - 40); xx < Math.min(ww, cx + 64); xx += 3) a.push(g[yy * ww + xx]); a.sort((q, r) => q - r); return a[Math.floor(a.length * 0.8)]; });
    const a = Buffer.alloc(n * 4); for (let i = 0; i < n; i++) { const xx = i % ww, yy = (i / ww) | 0, fx = Math.min(gw - 1.001, xx / cell), fy = Math.min(gh - 1.001, yy / cell), i0 = Math.floor(fx), j0 = Math.floor(fy), u = fx - i0, v = fy - j0, at = (q, r) => hi[Math.min(gh - 1, r) * gw + Math.min(gw - 1, q)], P = (at(i0, j0) * (1 - u) + at(i0 + 1, j0) * u) * (1 - v) + (at(i0, j0 + 1) * (1 - u) + at(i0 + 1, j0 + 1) * u) * v; const e = Math.max(0, Math.min(1, ((1 - g[i] / P) - 0.3) / 0.28)); a[i * 4 + 3] = Math.round(e * e * (3 - 2 * e) * 255); }
    await sharp(a, { raw: { width: ww, height: hh, channels: 4 } }).resize({ width: ww * 2, kernel: "cubic" }).png().toFile(out.logo);
    const cy = y + h / 2; res.logo = { y0: +Y(y + h).toFixed(3), y1: +Y(y).toFixed(3), x0: +(((x - axis(cy)) / wall(cy))).toFixed(3), x1: +(((x + w - axis(cy)) / wall(cy))).toFixed(3) };
  }
  fs.writeFileSync(out.data, JSON.stringify(res)); return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const o = await gelas(process.argv[2]); console.log(o, fs.readFileSync(o.data, "utf8")); }
