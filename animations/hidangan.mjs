// One dish photo in, the layers a 2.5D shot needs out: sharp colour (Real-ESRGAN x4), depth
// (Depth Anything V2 Small), the tray without its side bowls, each bowl on its own, and a grass plate behind.
// `parts` holds hand-traced outlines in photo pixels (see buka-bungkus/betutu.json).
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { tambal } from "./tambal.mjs";

const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, ".cache");
const DEPTH_URL = "https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx";
const DEPTH_SHA = "d2b11a11c1d4a12b47608fa65a17ee9a4c605b55ee1730c8e3b526304f2562be";
const Q = 4; // colour layers are 4x the photo

async function depthModel() {
  const file = path.join(dir, "depth_anything_v2_vits.onnx");
  if (fs.existsSync(file)) return file;
  const r = await fetch(DEPTH_URL); if (!r.ok) throw new Error(`Unduh model gagal: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (createHash("sha256").update(b).digest("hex") !== DEPTH_SHA) throw new Error("Model tidak cocok dengan sidik jarinya");
  fs.writeFileSync(file + ".part", b); fs.renameSync(file + ".part", file);
  return file;
}

// polygons rendered to a soft 0..255 mask at (W, H); grow > 0 dilates, < 0 shrinks
async function mask(polys, W, H, sw, sh, { feather = 0.7, grow = 0 } = {}) {
  const k = W / sw, pts = (p) => p.map(([x, y]) => `${(x * W) / sw},${(y * H) / sh}`).join(" ");
  const body = polys.map((p) => `<polygon points="${pts(p)}" fill="#fff" stroke="${grow >= 0 ? "#fff" : "#000"}" stroke-width="${Math.abs(grow) * 2 * k}" stroke-linejoin="round"/>`).join("");
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#000"/>${body}</svg>`);
  let img = sharp(svg).extractChannel(0);
  if (feather > 0) img = img.blur(Math.max(0.3, feather * k));
  return img.toColourspace("b-w").raw().toBuffer();
}

// push-pull fill: every pixel with weight 0 gets a smooth blend of its weighted surroundings
function pushPull(values, weight, w, h, ch) {
  const levels = [{ v: values.slice(), w: weight.slice(), W: w, H: h }];
  while (levels.at(-1).W > 1 || levels.at(-1).H > 1) {
    const a = levels.at(-1), W = Math.ceil(a.W / 2), H = Math.ceil(a.H / 2), v = new Float32Array(W * H * ch), wt = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let s = 0; const acc = new Array(ch).fill(0);
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = Math.min(a.H - 1, y * 2 + dy) * a.W + Math.min(a.W - 1, x * 2 + dx), k = a.w[i];
        if (k) { s += k; for (let c = 0; c < ch; c++) acc[c] += a.v[i * ch + c] * k; }
      }
      const i = y * W + x; wt[i] = Math.min(1, s); if (s) for (let c = 0; c < ch; c++) v[i * ch + c] = acc[c] / s;
    }
    levels.push({ v, w: wt, W, H });
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const a = levels[l], b = levels[l + 1];
    for (let y = 0; y < a.H; y++) for (let x = 0; x < a.W; x++) {
      const i = y * a.W + x, k = a.w[i]; if (k >= 1) continue;
      const fx = Math.max(0, Math.min(b.W - 1, x / 2 - 0.25)), fy = Math.max(0, Math.min(b.H - 1, y / 2 - 0.25));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(b.W - 1, x0 + 1), y1 = Math.min(b.H - 1, y0 + 1), u = fx - x0, t = fy - y0;
      for (let c = 0; c < ch; c++) {
        const p = (b.v[(y0 * b.W + x0) * ch + c] * (1 - u) + b.v[(y0 * b.W + x1) * ch + c] * u) * (1 - t) + (b.v[(y1 * b.W + x0) * ch + c] * (1 - u) + b.v[(y1 * b.W + x1) * ch + c] * u) * t;
        a.v[i * ch + c] = a.v[i * ch + c] * k + p * (1 - k);
      }
      a.w[i] = 1;
    }
  }
  return levels[0].v;
}

export async function hidangan(file, parts) {
  const src = fs.readFileSync(file), id = createHash("sha256").update(src).update(JSON.stringify(parts)).update("hidangan-v10").digest("hex").slice(0, 16);
  const out = (n) => path.join(dir, `${id}-${n}`), manifest = out("hidangan.json");
  if (fs.existsSync(manifest)) return { data: manifest };
  fs.mkdirSync(dir, { recursive: true });
  const ort = await import("onnxruntime-node");
  const base = await sharp(src).rotate().flatten({ background: "#fff" }).removeAlpha().png().toBuffer(), { width: W, height: H } = await sharp(base).metadata();
  const [PW, PH] = parts.size; if (Math.abs(W / H - PW / PH) > 0.02) throw new Error(`Garis tepi dibuat untuk foto ${PW}x${PH}, foto ini ${W}x${H}.`);
  if (W * H > 1_200_000) throw new Error("Foto terlalu besar untuk diperbesar 4x. Kecilkan dulu ke lebar sekitar 800 piksel.");

  // sharp colour: the upscaler blended with a plain resize, so texture stays close to the photo
  const raw = await sharp(base).raw().toBuffer(), inp = new Float32Array(3 * W * H); for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) inp[c * W * H + i] = raw[i * 3 + c] / 255;
  const net = await ort.InferenceSession.create(path.join(here, "model/realesr-general-x4v3.onnx")), up = (await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", inp, [1, 3, H, W]) }))[net.outputNames[0]].data;
  const BW = W * Q, BH = H * Q, n = BW * BH, lan = await sharp(base).resize(BW, BH, { kernel: "lanczos3" }).raw().toBuffer(), big = Buffer.alloc(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) big[i * 3 + c] = Math.max(0, Math.min(255, up[c * n + i] * 255 * 0.72 + lan[i * 3 + c] * 0.28));

  // depth (1 = near), at photo size
  const D = 518, px = await sharp(base).resize(D, D, { fit: "fill", kernel: "cubic" }).raw().toBuffer(), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], x = new Float32Array(3 * D * D);
  for (let i = 0; i < D * D; i++) for (let c = 0; c < 3; c++) x[c * D * D + i] = (px[i * 3 + c] / 255 - mean[c]) / std[c];
  const dn = await ort.InferenceSession.create(await depthModel()), dd = (await dn.run({ [dn.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, D, D]) }))[dn.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (const v of dd) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const depth = await sharp(Buffer.from(Uint8Array.from(dd, (v) => ((v - lo) / (hi - lo)) * 255)), { raw: { width: D, height: D, channels: 1 } }).resize(W, H, { fit: "fill" }).blur(0.8).toColourspace("b-w").raw().toBuffer();

  const sides = parts.sides.map((s) => s.outline);
  const trayA = await mask([parts.tray], BW, BH, PW, PH, { feather: 0.45 });
  const sideA = await Promise.all(sides.map((s) => mask([s], BW, BH, PW, PH, { feather: 0.8, grow: -0.6 })));
  const allSides1 = await mask(sides, W, H, PW, PH, { grow: 5, feather: 0 }), allSidesW = await mask(sides, W, H, PW, PH, { grow: 9, feather: 0 }), tray1 = await mask([parts.tray], W, H, PW, PH, { feather: 0 });

  // the leaf under the bowls, rebuilt at 2x from clean leaf areas of the same photo (parts.leaf)
  const W2 = W * 2, H2 = H * 2, half2 = await sharp(big, { raw: { width: BW, height: BH, channels: 3 } }).resize(W2, H2).raw().toBuffer();
  const hole2 = await mask(sides, W2, H2, PW, PH, { grow: 8, feather: 0 }), tray2 = await mask([parts.tray], W2, H2, PW, PH, { feather: 0 }), clean = await mask(parts.leaf, W2, H2, PW, PH, { feather: 0 });
  for (let i = 0; i < W2 * H2; i++) if (tray2[i] < 128) hole2[i] = 0;
  const filled = tambal(half2, W2, H2, hole2, clean);
  // keep the grain of the copied leaf but take light and colour from the leaf around each bowl, so no disc shows
  const small = async (buf, w, h) => sharp(buf, { raw: { width: w, height: h, channels: 3 } }).resize(W, H).raw().toBuffer();
  const fill1 = await small(Buffer.from(Uint8Array.from(filled, (v) => Math.max(0, Math.min(255, v)))), W2, H2);
  const leafW = new Float32Array(W * H), wide8 = await mask(sides, W, H, PW, PH, { grow: 8, feather: 0 });
  for (let i = 0; i < W * H; i++) { const r = raw[i * 3], g = raw[i * 3 + 1], b = raw[i * 3 + 2], L = 0.3 * r + 0.59 * g + 0.11 * b; leafW[i] = !wide8[i] && tray1[i] && g > r * 0.96 && g > b && L < 96 ? 1 : 0; }
  const soften = async (v) => sharp(Buffer.from(Uint8Array.from(v)), { raw: { width: W, height: H, channels: 3 } }).blur(9).raw().toBuffer();
  const own = new Float32Array(W * H); for (let i = 0; i < W * H; i++) own[i] = wide8[i] && tray1[i] ? 1 : 0;
  const around = await soften(pushPull(Float32Array.from(raw), leafW, W, H, 3)), mine = await soften(pushPull(Float32Array.from(fill1), own, W, H, 3));
  const shift = await sharp(Buffer.from(Uint8Array.from({ length: W * H * 3 }, (_, i) => Math.max(0, Math.min(255, 128 + (around[i] - mine[i]) * 0.8)))), { raw: { width: W, height: H, channels: 3 } }).resize(BW, BH, { kernel: "cubic" }).raw().toBuffer();
  const fill = await sharp(Buffer.from(Uint8Array.from(filled, (v) => Math.max(0, Math.min(255, v)))), { raw: { width: W2, height: H2, channels: 3 } }).resize(BW, BH, { kernel: "lanczos3" }).raw().toBuffer();
  const holeW = await mask(sides, W, H, PW, PH, { grow: 6, feather: 0 }), holeA = await sharp(Buffer.from(holeW), { raw: { width: W, height: H, channels: 1 } }).blur(2.6).resize(BW, BH).toColourspace("b-w").raw().toBuffer();
  const floor = Buffer.from(big);
  for (let i = 0; i < n; i++) { const a = holeA[i] / 255; if (a) for (let c = 0; c < 3; c++) floor[i * 3 + c] = big[i * 3 + c] * (1 - a) + Math.max(0, Math.min(255, fill[i * 3 + c] + (shift[i * 3 + c] - 128))) * a; }
  // a fan of leaf strips over the patch, cut from a clean piece of the same leaf, the way a tampah is lined
  if (parts.blades) {
    const [tx, ty, tw, th] = parts.blades.texture, k = W / PW;
    const leafPng = await sharp(big, { raw: { width: BW, height: BH, channels: 3 } }).extract({ left: Math.round(tx * k * Q), top: Math.round(ty * k * Q), width: Math.round(tw * k * Q), height: Math.round(th * k * Q) }).png().toBuffer();
    const href = `data:image/png;base64,${leafPng.toString("base64")}`;
    const body = parts.blades.list.map(({ from: [ax, ay], to: [bx, by], wide: w }, i) => {
      const L = Math.hypot(bx - ax, by - ay), a = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI, d = `M0 0C${L * 0.2} ${-w * 0.66} ${L * 0.68} ${-w * 0.56} ${L} 0C${L * 0.68} ${w * 0.56} ${L * 0.2} ${w * 0.66} 0 0Z`, tone = [0.3, 0.12, 0.24, 0.06, 0.2, 0.16][i % 6];
      return `<clipPath id="c${i}"><path d="${d}"/></clipPath><g transform="translate(${ax} ${ay}) rotate(${a})"><path d="${d}" transform="translate(0 7)" fill="#000" opacity=".6" filter="url(#b)"/>` +
        `<g clip-path="url(#c${i})"><image xlink:href="${href}" x="0" y="${-w * 0.62}" width="${L}" height="${w * 1.24}" preserveAspectRatio="none" ${i % 2 ? `transform="scale(1 -1)"` : ""}/><rect x="0" y="${-w}" width="${L}" height="${w * 2}" fill="#030a00" opacity="${tone}"/><rect x="0" y="0" width="${L}" height="${w}" fill="#000" opacity=".14"/></g>` +
        `<path d="${d}" fill="none" stroke="#8fb255" stroke-width="1.3" opacity=".45"/><path d="M0 0Q${L * 0.5} ${-w * 0.05} ${L * 0.97} 0" fill="none" stroke="#a9c766" stroke-width="2.4" opacity=".6"/></g>`;
    }).join("");
    const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${BW}" height="${BH}" viewBox="0 0 ${PW} ${PH}"><filter id="b" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>${body}</svg>`);
    const lined = await sharp(floor, { raw: { width: BW, height: BH, channels: 3 } }).composite([{ input: await sharp(svg).png().toBuffer() }]).removeAlpha().raw().toBuffer();
    const zone = await mask(sides, W, H, PW, PH, { grow: 11, feather: 0 }); for (let i = 0; i < W * H; i++) if (!tray1[i]) zone[i] = 0;
    const zoneA = await sharp(Buffer.from(zone), { raw: { width: W, height: H, channels: 1 } }).blur(3).resize(BW, BH).toColourspace("b-w").raw().toBuffer();
    for (let i = 0; i < n; i++) { const a = zoneA[i] / 255; if (a) for (let c = 0; c < 3; c++) floor[i * 3 + c] = floor[i * 3 + c] * (1 - a) + lined[i * 3 + c] * a; }
  }
  // depth of that floor, from the dark leaf around the bowls
  const lowD = pushPull(Float32Array.from(depth), leafW, W, H, 1);
  const floorD = Uint8Array.from(depth); for (let i = 0; i < W * H; i++) if (allSides1[i]) floorD[i] = lowD[i];
  // carry the depth a little past the silhouette, so the edge of the relief does not fold back
  const inside = await mask([parts.tray, ...sides], W, H, PW, PH, { grow: -3, feather: 0 }), seen = new Float32Array(W * H); for (let i = 0; i < W * H; i++) seen[i] = inside[i] > 128 ? 1 : 0;
  const trayIn = await mask([parts.tray], W, H, PW, PH, { grow: -3, feather: 0 }), seenT = new Float32Array(W * H); for (let i = 0; i < W * H; i++) seenT[i] = trayIn[i] > 128 ? 1 : 0;
  const wide = pushPull(Float32Array.from(depth), seen, W, H, 1), wideFloor = pushPull(Float32Array.from(floorD), seenT, W, H, 1);
  // the basket runs out of the photo at the bottom: unroll a visible stretch of its woven rim and lay it along
  // the missing curve (parts.rim: centre line to draw, centre line to copy, half width)
  const toPx = (line, k) => line.map(([x, y]) => [(x * W * k) / PW, (y * H * k) / PH]);
  const sample = (line) => { const pts = []; for (let i = 1; i < line.length; i++) { const [ax, ay] = line[i - 1], [bx, by] = line[i], m = Math.ceil(Math.hypot(bx - ax, by - ay) / 6); for (let j = 0; j < m; j++) pts.push([ax + ((bx - ax) * j) / m, ay + ((by - ay) * j) / m]); } pts.push(line.at(-1)); let len = 0; return pts.map((p, i) => { if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]); const a = pts[Math.max(0, i - 3)], b = pts[Math.min(pts.length - 1, i + 3)], t = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { x: p[0], y: p[1], s: len, nx: -(b[1] - a[1]) / t, ny: (b[0] - a[0]) / t }; }); };
  const path4 = sample(toPx(parts.rim.draw, Q)), from4 = sample(toPx(parts.rim.copy, Q)), hw = (parts.rim.half * W * Q) / PW, total = from4.at(-1).s;
  const tail = Math.ceil((Math.max(...path4.map((p) => p.y)) + hw) / Q - H) + 3, HX = H + tail, XH = HX * Q;
  const tanpaX = Buffer.alloc(BW * XH * 3), trayX = Buffer.alloc(BW * XH);
  floor.copy(tanpaX); Buffer.from(trayA).copy(trayX);
  let at = 0;
  for (let y = (H - 16) * Q; y < XH; y++) for (let x = 0; x < BW; x++) {
    let best = Infinity, bi = at; for (let i = 0; i < path4.length; i += 8) { const d = (path4[i].x - x) ** 2 + (path4[i].y - y) ** 2; if (d < best) { best = d; bi = i; } }
    for (let i = Math.max(0, bi - 8); i < Math.min(path4.length, bi + 9); i++) { const d = (path4[i].x - x) ** 2 + (path4[i].y - y) ** 2; if (d < best) { best = d; at = i; } }
    const p = path4[at], off = (x - p.x) * p.nx + (y - p.y) * p.ny, cover = Math.max(0, Math.min(1, (hw - Math.sqrt(best)) / 3 + 0.5)), i = y * BW + x;
    const blend = Math.max(0, Math.min(1, (y / Q - (H - 16)) / 13));
    if (y >= BH) { trayX[i] = Math.round(cover * 255); }
    if (!cover || !blend) continue;
    let s = p.s % (total * 2); if (s > total) s = total * 2 - s;                      // back and forth, so there is no seam
    let j = 0; while (j < from4.length - 2 && from4[j + 1].s < s) j++;
    const q = from4[j], sx = Math.max(0, Math.min(BW - 2, q.x + q.nx * off)), sy = Math.max(0, Math.min(BH - 2, q.y + q.ny * off)), k = ((sy | 0) * BW + (sx | 0)) * 3;
    const a = blend * cover, dim = 1 - 0.3 * Math.max(0, off / hw) ** 2;
    for (let c = 0; c < 3; c++) { const v = big[k + c] * dim; tanpaX[i * 3 + c] = tanpaX[i * 3 + c] * (1 - a) + v * a; }
    trayX[i] = Math.max(trayX[i], Math.round(a * 255));
  }
  const jpg = (buf, w, h, name, q = 93) => sharp(buf, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: q, chromaSubsampling: "4:4:4" }).toFile(out(name));
  await jpg(tanpaX, BW, XH, "tanpa.jpg");
  await sharp(trayX, { raw: { width: BW, height: XH, channels: 1 } }).resize(W * 2, HX * 2).png().toFile(out("tray.png"));
  const dRGB = Buffer.alloc(W * HX * 3); for (let y = 0; y < HX; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = Math.min(H - 1, y) * W + x; dRGB[i * 3] = wide[j]; dRGB[i * 3 + 1] = wideFloor[j]; }
  await sharp(dRGB, { raw: { width: W, height: HX, channels: 3 } }).png().toFile(out("depth.png"));

  // each bowl with its own alpha; where another bowl lies on top of it, repaint from its own rim
  const list = [];
  for (const [k, s] of parts.sides.entries()) {
    const col = Buffer.from(big);
    if (s.under.length) {
      const over = await mask(s.under.map((u) => sides[u]), W, H, PW, PH, { grow: 2, feather: 0 }), own = await mask([sides[k]], W, H, PW, PH, { grow: -3, feather: 0 });
      const wt = new Float32Array(W * H); for (let i = 0; i < W * H; i++) wt[i] = own[i] > 128 && !over[i] && Math.min(raw[i * 3], raw[i * 3 + 1], raw[i * 3 + 2]) > 150 ? 1 : 0;
      const fill = await sharp(Buffer.from(Uint8Array.from(pushPull(Float32Array.from(raw), wt, W, H, 3))), { raw: { width: W, height: H, channels: 3 } }).blur(1.5).resize(BW, BH, { kernel: "cubic" }).raw().toBuffer();
      const overA = await sharp(Buffer.from(over), { raw: { width: W, height: H, channels: 1 } }).blur(1).resize(BW, BH).toColourspace("b-w").raw().toBuffer();
      for (let i = 0; i < n; i++) if (overA[i]) { const a = overA[i] / 255; for (let c = 0; c < 3; c++) col[i * 3 + c] = col[i * 3 + c] * (1 - a) + fill[i * 3 + c] * a; }
    }
    const xs = s.outline.map((p) => (p[0] * W) / PW), ys = s.outline.map((p) => (p[1] * H) / PH), pad = 4;
    const box = { x: Math.max(0, Math.floor(Math.min(...xs)) - pad), y: Math.max(0, Math.floor(Math.min(...ys)) - pad) };
    box.w = Math.min(W - box.x, Math.ceil(Math.max(...xs)) + pad - box.x); box.h = Math.min(H - box.y, Math.ceil(Math.max(...ys)) + pad - box.y);
    const ex = { left: box.x * Q, top: box.y * Q, width: box.w * Q, height: box.h * Q };
    const alpha = await sharp(Buffer.from(sideA[k]), { raw: { width: BW, height: BH, channels: 1 } }).extract(ex).toColourspace("b-w").raw().toBuffer();
    const rgb = await sharp(col, { raw: { width: BW, height: BH, channels: 3 } }).extract(ex).raw().toBuffer();
    await sharp(rgb, { raw: { width: ex.width, height: ex.height, channels: 3 } }).joinChannel(alpha, { raw: { width: ex.width, height: ex.height, channels: 1 } }).png().toFile(out(`sisi${k}.png`));
    const cx = xs.reduce((a, v) => a + v, 0) / xs.length, cy = ys.reduce((a, v) => a + v, 0) / ys.length;
    list.push({ label: s.label, box, center: [cx, cy], tag: [(s.tag[0] * W) / PW, (s.tag[1] * H) / PH], png: `${id}-sisi${k}.png` });
  }

  // the field behind: splat patches of the photo's own grass, then lay the real surroundings back on top
  const S = 2, mx = 160, mtop = 520, mbot = 360, PLW = (W + mx * 2) * S, PLH = (H + mtop + mbot) * S;
  const half = await sharp(big, { raw: { width: BW, height: BH, channels: 3 } }).resize(W * S, H * S).raw().toBuffer();
  const src2 = [[0, 0, 0.6, 0.075], [0.7, 0, 0.3, 0.07], [0.87, 0, 0.13, 0.22], [0, 0, 0.045, 0.34]].map(([a, b, c, d]) => ({ x: a * W * S, y: b * H * S, w: c * W * S, h: d * H * S }));
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const acc = new Float32Array(PLW * PLH * 3), wsum = new Float32Array(PLW * PLH), pw = 150, ph = 96;
  for (let gy = -ph / 2; gy < PLH; gy += 40) for (let gx = -pw / 2; gx < PLW; gx += 62) {
    const r = src2[[0, 0, 0, 1, 1, 2, 3][Math.floor(rnd() * 7)]], w = Math.min(pw, r.w), h = Math.min(ph, r.h), sx = Math.floor(r.x + rnd() * (r.w - w)), sy = Math.floor(r.y + rnd() * (r.h - h)), flip = rnd() < 0.5, ox = Math.floor(gx + (rnd() - 0.5) * 40), oy = Math.floor(gy + (rnd() - 0.5) * 30), gain = 0.9 + rnd() * 0.2;
    for (let y = 0; y < h; y++) { const Y = oy + y; if (Y < 0 || Y >= PLH) continue; for (let q = 0; q < w; q++) { const X = ox + q; if (X < 0 || X >= PLW) continue; const u = (q / w) * 2 - 1, v = (y / h) * 2 - 1, f = Math.max(0, 1 - u * u - v * v) ** 1.5 + 0.002, s = ((sy + y) * W * S + sx + (flip ? Math.floor(w) - 1 - q : q)) * 3, i = Y * PLW + X; for (let c = 0; c < 3; c++) acc[i * 3 + c] += half[s + c] * gain * f; wsum[i] += f; } }
  }
  const plate = Buffer.alloc(PLW * PLH * 3); for (let i = 0; i < PLW * PLH; i++) for (let c = 0; c < 3; c++) plate[i * 3 + c] = Math.max(0, Math.min(255, wsum[i] ? (acc[i * 3 + c] / wsum[i] - 128) * 1.18 + 128 : 110));
  // broad light and shade over the field, as clumps of rice give it
  const nw = 24, nh = 40, noise = Buffer.from(Array.from({ length: nw * nh }, () => Math.floor(rnd() * 255)));
  const shade = await sharp(noise, { raw: { width: nw, height: nh, channels: 1 } }).resize(PLW, PLH, { kernel: "cubic" }).toColourspace("b-w").raw().toBuffer();
  for (let i = 0; i < PLW * PLH; i++) { const k = (0.66 + (shade[i] / 255) * 0.56) * (1 + 0.1 * Math.sin(Math.floor(i / PLW) * 0.028 + shade[i] * 0.02)); for (let c = 0; c < 3; c++) plate[i * 3 + c] = Math.min(255, plate[i * 3 + c] * k); }
  const fg = await mask([parts.tray, ...sides], W * S, H * S, PW, PH, { grow: 11, feather: 4 });
  for (let y = 0; y < H * S; y++) for (let q = 0; q < W * S; q++) {
    const i = y * W * S + q, edge = Math.min(1, q / 60, (W * S - 1 - q) / 60, y / 60, (H * S - 1 - y) / 60), a = Math.max(0, 1 - fg[i] / 255) * edge; if (a <= 0) continue;
    const j = ((y + mtop * S) * PLW + q + mx * S) * 3; for (let c = 0; c < 3; c++) plate[j + c] = plate[j + c] * (1 - a) + half[i * 3 + c] * a;
  }
  // distance: the far end of the field fades into warm haze
  for (let y = 0; y < PLH; y++) { const k = Math.max(0, 1 - y / ((mtop + 40) * S)) ** 1.4 * 0.7; if (k <= 0) continue; for (let q = 0; q < PLW; q++) { const j = (y * PLW + q) * 3; plate[j] += (238 - plate[j]) * k; plate[j + 1] += (232 - plate[j + 1]) * k; plate[j + 2] += (178 - plate[j + 2]) * k; } }
  await sharp(plate, { raw: { width: PLW, height: PLH, channels: 3 } }).blur(3.5).jpeg({ quality: 90 }).toFile(out("latar.jpg"));

  // bright specks on the food, for the oil glints
  const lum = (i) => 0.3 * raw[i * 3] + 0.59 * raw[i * 3 + 1] + 0.11 * raw[i * 3 + 2], spots = [];
  for (let y = Math.round(H * 0.38); y < H * 0.9; y += 2) for (let q = Math.round(W * 0.34); q < W * 0.93; q += 2) { const i = y * W + q; if (!allSidesW[i] && lum(i) > 165 && raw[i * 3] > raw[i * 3 + 2] * 1.5) spots.push([q, y, lum(i)]); }
  spots.sort((a, b) => b[2] - a[2]); const glints = []; for (const s of spots) { if (glints.length >= 26) break; if (glints.every((g) => Math.hypot(g[0] - s[0], g[1] - s[1]) > 26)) glints.push([s[0], s[1]]); }

  fs.writeFileSync(manifest, JSON.stringify({ w: W, h: H, hx: HX, tanpa: `${id}-tanpa.jpg`, tray: `${id}-tray.png`, depth: `${id}-depth.png`, latar: `${id}-latar.jpg`, plate: { mx, mtop, mbot }, sides: list, macro: parts.macro.map(([a, b]) => [(a * W) / PW, (b * H) / PH]), glints }));
  return { data: manifest };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const spec = JSON.parse(fs.readFileSync(process.argv[3], "utf8")); console.log((await hidangan(process.argv[2], spec.parts)).data); }
