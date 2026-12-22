// One dish photo in, a 3D relief out: colour (cut-out, upscaled), and the position of every pixel above a flat table.
// Depth Anything V2 Small (Apache-2.0) and realesr-general-x4v3 (BSD-3), both on CPU.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import sharp from "sharp"; import { potong } from "./potong.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)), dir = path.join(here, ".cache"), model = path.join(dir, "depth_anything_v2_vits.onnx");
const URL_ = "https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx", SHA = "d2b11a11c1d4a12b47608fa65a17ee9a4c605b55ee1730c8e3b526304f2562be";
async function getModel() {
  if (fs.existsSync(model)) return;
  const r = await fetch(URL_); if (!r.ok) throw new Error(`Unduh model gagal: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); if (createHash("sha256").update(b).digest("hex") !== SHA) throw new Error("Model tidak cocok dengan sidik jarinya");
  fs.writeFileSync(model + ".part", b); fs.renameSync(model + ".part", model);
}
const box = (a, w, h, r) => { const o = new Float32Array(a.length), t = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) (s += a[y * w + k]), n++; t[y * w + x] = s / n; } for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) (s += t[k * w + x]), n++; o[y * w + x] = s / n; } return o; };

export async function foto3d(file) {
  const src = fs.readFileSync(file), id = createHash("sha256").update(src).update("3d-v16").digest("hex").slice(0, 16), out = { color: path.join(dir, id + "-warna.png"), relief: path.join(dir, id + "-relief.json") };
  if (fs.existsSync(out.relief)) return out;
  const cut = await potong(file); await getModel();
  const ort = await import("onnxruntime-node"), run = async (m, t) => { const n = await ort.InferenceSession.create(m), o = (await n.run({ [n.inputNames[0]]: t }))[n.outputNames[0]]; return o; };
  const base = await sharp(src).rotate().flatten({ background: "#fff" }).removeAlpha().resize(900, 900, { fit: "inside", withoutEnlargement: true }).png().toBuffer(), { width: W, height: H } = await sharp(base).metadata();
  const S = 518, px = await sharp(base).resize(S, S, { fit: "fill", kernel: "cubic" }).raw().toBuffer(), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], x = new Float32Array(3 * S * S);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) x[c * S * S + i] = (px[i * 3 + c] / 255 - mean[c]) / std[c];
  const d = (await run(model, new ort.Tensor("float32", x, [1, 3, S, S]))).data;
  const seed = await sharp(cut).ensureAlpha().extractChannel(3).resize(S, S, { fit: "fill" }).raw().toBuffer();

  // the table: inverse depth of a plane is linear in image coordinates, so fit it robustly outside the dish
  const pts = []; for (let y = 4; y < S - 4; y += 5) for (let q = 4; q < S - 4; q += 5) if (seed[y * S + q] < 60) pts.push([q / S - 0.5, y / S - 0.5, d[y * S + q]]);
  let R = 5; const rnd = () => (R = (R * 16807) % 2147483647) / 2147483647; let best = [0, null];
  for (let k = 0; k < 900; k++) { const [p, q, r] = [0, 0, 0].map(() => pts[Math.floor(rnd() * pts.length)]), D = (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]); if (Math.abs(D) < 0.02) continue; const a = ((q[2] - p[2]) * (r[1] - p[1]) - (r[2] - p[2]) * (q[1] - p[1])) / D, b = ((q[0] - p[0]) * (r[2] - p[2]) - (r[0] - p[0]) * (q[2] - p[2])) / D, c = p[2] - a * p[0] - b * p[1]; if (b < 0.3) continue; let n = 0; for (const v of pts) if (Math.abs(v[2] - a * v[0] - b * v[1] - c) < 0.05) n++; if (n > best[0]) best = [n, [a, b, c]]; }
  if (!best[1]) throw new Error("Bidang meja tidak terbaca. Minta foto dari samping agak ke atas.");
  const [pa, pb, pc] = best[1], up = (i) => d[i] - pa * ((i % S) / S - 0.5) - pb * (Math.floor(i / S) / S - 0.5) - pc;
  // the dish: everything rising from the table and connected to the cut-out
  const m = new Uint8Array(S * S), st = []; for (let i = 0; i < S * S; i++) if (seed[i] > 200 && up(i) > 0.25) { m[i] = 1; st.push(i); }
  while (st.length) { const i = st.pop(), q = i % S; for (const j of [q ? i - 1 : -1, q < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < S * S && !m[j] && up(j) > 0.16 && Math.abs(d[j] - d[i]) < 0.16) { m[j] = 1; st.push(j); } }
  const soft = box(Float32Array.from(m), S, S, 2); for (let i = 0; i < S * S; i++) m[i] = soft[i] > 0.55 ? 1 : 0;

  // camera: assume a phone lens, then pick the tilt that makes the rim of the dish level
  let f = 1.55; const asp = W / H; // f in units of image height
  // depth = 1 / (d - t); the tilt and the unknown shift t follow from the rim being level and round
  const solve = (th, t, f) => { const ct = Math.cos(th), sn = Math.sin(th); return (i, dv = d[i]) => { const X = ((i % S) / S - 0.5) * asp, Y = Math.floor(i / S) / S - 0.5, z = 1 / Math.max(0.05, dv - t); return [(X / f) * z, -z * (sn + (Y / f) * ct), -z * (ct - (Y / f) * sn)]; }; };
  let x0 = S, x1 = 0, y0 = S, y1 = 0; for (let i = 0; i < S * S; i++) if (m[i]) { x0 = Math.min(x0, i % S); x1 = Math.max(x1, i % S); y0 = Math.min(y0, Math.floor(i / S)); y1 = Math.max(y1, Math.floor(i / S)); }
  const side = []; for (let y = y0; y < y1; y++) { let l = x0; while (!m[y * S + l] && l < x1) l++; let r = x1; while (!m[y * S + r] && r > x0) r--; side.push([r - l, y * S + l + 4, y * S + r - 4]); } side.sort((a, b) => b[0] - a[0]);
  // front rim: strongest crease in the slope along the centre columns
  const front = []; for (let q = Math.round(x0 + (x1 - x0) * 0.35); q < x0 + (x1 - x0) * 0.65; q += 4) { let bi = 0, bv = 0; for (let y = Math.round((y0 + y1) / 2); y < y1 - 14; y++) { const g = d[(y + 5) * S + q] - 2 * d[y * S + q] + d[(y - 5) * S + q]; if (-g > bv) { bv = -g; bi = y * S + q; } } if (bi) front.push(bi); }
  const med = (a) => a.slice().sort((p, q) => p - q)[a.length >> 1], wide = side[0], rimL = [], rimR = []; for (const v of side) if (v[1] <= wide[1] + 3 * S && v[0] > wide[0] * 0.74) { rimL.push(v[1]); rimR.push(v[2]); }
  const every = (a, n) => a.filter((_, i) => i % Math.ceil(a.length / n) === 0), rim = [...every(rimL, 14), ...every(rimR, 14), ...front], wt = rim.map((_, i) => (i < rim.length - front.length ? 1 : 28 / front.length));
  let th = 0.65, t = 0, err = 9e9, low = 9e9; for (let i = 0; i < S * S; i++) if (m[i]) low = Math.min(low, d[i]);
  // least-squares circle through the rim points, plus how level they are
  const cost = (P) => { let n = 0, mx = 0, mz = 0, my = 0; const v = rim.map((i) => P(i)); v.forEach((p, i) => { const w = wt[i]; n += w; mx += p[0] * w; my += p[1] * w; mz += p[2] * w; }); mx /= n; my /= n; mz /= n; let a = 0, b = 0, c = 0, e = 0, g = 0; v.forEach((p, i) => { const w = wt[i], x = p[0] - mx, z = p[2] - mz, q = x * x + z * z; a += w * x * x; b += w * x * z; c += w * z * z; e += w * q * x; g += w * q * z; }); const D = a * c - b * b || 1e-9, ux = (e * c - g * b) / D / 2, uz = (g * a - e * b) / D / 2, r = v.map((p) => Math.hypot(p[0] - mx - ux, p[2] - mz - uz)), rm = r.reduce((s, q, i) => s + q * wt[i], 0) / n; let s = 0; v.forEach((p, i) => { s += wt[i] * (((r[i] - rm) / rm) ** 2 + ((p[1] - my) / rm) ** 2); }); return [s / n, mx + ux, mz + uz, rm]; };
  for (const ff of [2.2]) for (let a = 0.25; a < 1.3; a += 0.02) for (let q = -14; q < low - 0.2; q += 0.1) { const e = cost(solve(a, q, ff))[0]; if (e < err) { err = e; th = a; t = q; f = ff; } }
  err = Math.sqrt(err); const P = solve(th, t, f), [, cx, cz, rad] = cost(P);
  // scale so the dish is 2 units wide, its foot on y = 0, centred on the origin
  const k = 1 / rad, ys = []; for (let i = 0; i < S * S; i += 3) if (m[i]) ys.push(P(i)[1]); ys.sort((p, q) => p - q); const cy = ys[Math.floor(ys.length * 0.003)], G = [Math.round(x1 - x0) + 9, Math.round(y1 - y0) + 9];
  // extend depth a little past the silhouette so the mesh edge never folds
  const dd = Float32Array.from(d); for (let it = 0; it < 6; it++) { const n = dd.slice(), w = m.slice(); for (let i = S; i < S * S - S; i++) if (!m[i]) { let s = 0, c = 0; for (const j of [i - 1, i + 1, i - S, i + S, i - S - 1, i - S + 1, i + S - 1, i + S + 1]) if (m[j] || w[j] === 2) (s += dd[j]), c++; if (c) { n[i] = s / c; } } dd.set(n); for (let i = S; i < S * S - S; i++) if (!m[i] && [i - 1, i + 1, i - S, i + S].some((j) => m[j])) w[i] = 2; for (let i = 0; i < S * S; i++) if (w[i] === 2) m[i] = 2; for (let i = 0; i < S * S; i++) if (m[i] === 2) m[i] = 1; }
  // smooth the depth a little: hard steps between toppings otherwise tear into combs
  { const w = new Float32Array(S * S), v = new Float32Array(S * S); for (let i = 0; i < S * S; i++) if (m[i]) (w[i] = 1), (v[i] = dd[i]); const a = box(box(v, S, S, 2), S, S, 1), b = box(box(w, S, S, 2), S, S, 1); for (let i = 0; i < S * S; i++) if (m[i] && b[i] > 0.05) dd[i] = a[i] / b[i]; }
  const ct = Math.cos(th), sn = Math.sin(th), C = [-cx * k, -cy * k, -cz * k], rimY = (med(rim.map((i) => P(i)[1])) - cy) * k;
  const toImg = (x, y, z) => { const a = x - C[0], b = y - C[1], c = z - C[2], D = -(b * sn + c * ct); return [((a / D) * f) / asp + 0.5, ((-b * ct + c * sn) / D) * f + 0.5]; };
  const ray = (i) => { const p = P(i, t + 1); const v = [p[0], p[1], p[2]], n = Math.hypot(...v); return v.map((q) => q / n); }; // direction from the photo camera
  const mid = toImg(0, rimY * 0.6, 0), A = 72, outline = (get) => Array.from({ length: A + 1 }, (_, j) => get(-0.06 + (Math.PI + 0.12) * (j / A))), seen = outline((a) => { let R = 0; for (let q = 0; q < 0.9; q += 0.0015) { const x = Math.round((mid[0] + Math.cos(a) * q) * S), y = Math.round((mid[1] + Math.sin(a) * q) * S); if (x < 0 || y < 0 || x >= S || y >= S) break; if (soft[y * S + x] > 0.5) R = q; } return R; });
  const body = (pr) => { const R = new Float32Array(A + 1); for (let h = 0; h <= 14; h++) { const y = pr.y0 + (rimY - pr.y0) * (h / 14), rr = pr.r0 + (1.0 - pr.r0) * (h / 14) ** pr.p; for (let q = 0; q < 90; q++) { const g = (q / 90) * 6.2832, [u, v] = toImg(Math.cos(g) * rr, y, Math.sin(g) * rr), a = Math.atan2(v - mid[1], u - mid[0]), j = Math.round(((a + 0.06) / (Math.PI + 0.12)) * A); if (j >= 0 && j <= A) R[j] = Math.max(R[j], Math.hypot(u - mid[0], v - mid[1])); } } return R; };
  let fit = [9e9, null]; for (let r0 = 0.3; r0 <= 0.92; r0 += 0.04) for (const pw of [0.35, 0.45, 0.55, 0.7, 0.85, 1]) for (let y0 = rimY - 1.3; y0 < rimY - 0.12; y0 += 0.05) { const R = body({ r0, p: pw, y0 }); let e = A * 0.012 * Math.max(0, r0 - 0.45); for (let j = 0; j <= A; j++) if (R[j]) e += Math.min(0.05, Math.abs(R[j] - seen[j])); if (e < fit[0]) fit = [e, { r0, p: pw, y0 }]; }
  const shrink0 = box(Float32Array.from(soft, (v) => (v > 0.5 ? 1 : 0)), S, S, 2);
  const round = fit[0] / A < 0.02 && err < 0.05, pr = fit[1], prof = (y) => pr.r0 + (1.0 - pr.r0) * Math.max(0, Math.min(1, (y - pr.y0) / (rimY - pr.y0))) ** pr.p, lift = round ? pr.y0 : 0, wall = new Map();
  if (round) for (let y = Math.max(0, y0 - 4); y < Math.min(S, y1 + 14); y++) for (let q = Math.max(0, x0 - 6); q < Math.min(S, x1 + 7); q++) { const i = y * S + q, v = ray(i), s = (rimY - C[1]) / v[1], zx = C[0] + v[0] * s, zz = C[2] + v[2] * s; if (zz < -0.05 || Math.hypot(zx, zz) < 0.992) continue; // outer wall: meet the fitted body along this ray
      let near = [9, null], hit = null; for (let u = s * 0.8; u < s * 2.2; u += 0.006) { const p = [0, 1, 2].map((c) => C[c] + v[c] * u); if (p[1] < pr.y0 - 0.02) break; if (p[1] > rimY) continue; const g = Math.hypot(p[0], p[2]) - prof(p[1]); if (g < near[0]) near = [g, p]; if (g <= 0) { let a = u - 0.006, b = u; for (let q = 0; q < 12; q++) { const c = (a + b) / 2, z = [0, 1, 2].map((e) => C[e] + v[e] * c); if (z[1] <= rimY && Math.hypot(z[0], z[2]) - prof(z[1]) <= 0) b = c; else a = c; } hit = [0, 1, 2].map((c) => C[c] + v[c] * b); break; } } const p = hit ?? near[1]; wall.set(i, [p ?? [zx, rimY, zz], !!hit || near[0] < 0.004 || (zz < 0.35 && shrink0[i] > 0.6)]); }
  // the same body as a turned bowl, with the photo projected on it; angles the photo never saw reuse the last one it did
  const LIP = [[1.004, 0.006], [1, 0.016], [0.988, 0.022], [0.972, 0.018], [0.96, 0.006], [0.954, -0.03]], shell = round ? { na: 144, nh: 16 + LIP.length, uv: [], xyz: [], nor: [] } : null;
  if (shell) for (let h = 0; h <= shell.nh; h++) {
    const lip = h > 16 ? LIP[h - 17] : null, y = lip ? rimY + lip[1] : pr.y0 + (rimY - pr.y0) * (h / 16), R = lip ? lip[0] : prof(y), yy = lip ? y : Math.max(y, pr.y0 + (rimY - pr.y0) * 0.1), Q2 = lip ? Math.max(R, 0.986) : prof(yy), up = lip ? [0.7, 1.6, 4, 6, 2, 0.6][h - 17] : 0.62, dir = lip && h > 20 ? -1 : 1, see = (g) => { const x = Math.sin(g), z = Math.cos(g), d = [C[0] - x * Q2, C[1] - yy, C[2] - z * Q2]; return (x * d[0] + z * d[2]) / Math.hypot(...d); };
    let lim = 0; while (lim < 3 && see(lim) > 0.2 && see(-lim) > 0.2) lim += 0.02;
    for (let a = 0; a <= shell.na; a++) { const g = (a / shell.na) * 6.28319 - Math.PI, q = Math.max(-lim, Math.min(lim, g)), l = Math.hypot(1, up), f4 = (e) => +e.toFixed(4); const w = lip ? Math.max(0, Math.min(1, (1.62 - Math.abs(g)) / 0.3)) : 1, R1 = 0.996 + (R - 0.996) * w, y2 = lip ? rimY - 0.012 + (y - rimY + 0.012) * w : y; shell.xyz.push(...[Math.sin(g) * R1, y2 - lift, Math.cos(g) * R1].map(f4)); shell.nor.push(...[(Math.sin(g) * dir) / l, up / l, (Math.cos(g) * dir) / l].map(f4)); shell.uv.push(...toImg(Math.sin(q) * Q2, yy, Math.cos(q) * Q2).map((e) => +e.toFixed(5))); }
  }
  const outer = [], pos = [], ox = x0 - 4, oy = y0 - 4; for (let y = 0; y < G[1]; y++) for (let q = 0; q < G[0]; q++) { const xx = Math.min(S - 1, Math.max(0, ox + q)), yy = Math.min(S - 1, Math.max(0, oy + y)), p0 = P(yy * S + xx, dd[yy * S + xx]), wl = wall.get(yy * S + xx), p = wl ? wl[0] : [(p0[0] - cx) * k, (p0[1] - cy) * k, (p0[2] - cz) * k]; if (round && !wl && p[1] < rimY + 0.03) { const l = Math.hypot(p[0], p[2]); if (l > 0.998) (p[0] *= 0.998 / l), (p[2] *= 0.998 / l); } outer.push(wl ? 1 : 0); pos.push(...[p[0], p[1] - lift, p[2]].map((v) => +v.toFixed(4))); }

  // liquid level: the most common height among upward-facing pixels inside the rim
  const hist = new Float32Array(200); for (let y = 6; y < G[1] - 6; y++) for (let q = 6; q < G[0] - 6; q++) { const i = (y * G[0] + q) * 3, r = Math.hypot(pos[i], pos[i + 2]), hy = pos[i + 1]; if (r < 0.85 && hy > 0.05 && Math.abs(pos[i + G[0] * 9 + 1] - hy) < 0.012 && Math.abs(pos[i + 10] - hy) < 0.012) hist[Math.min(199, Math.round(hy * 100))]++; } let soup = 0; for (let i = 1; i < 199; i++) if (hist[i - 1] + hist[i] + hist[i + 1] > hist[soup - 1 < 0 ? 0 : soup - 1] + hist[soup] + hist[soup + 1]) soup = i;

  // colour: 4x upscale blended with the plain resize, so texture stays close to the photo
  const raw = await sharp(base).raw().toBuffer(), sx = new Float32Array(3 * W * H); for (let i = 0; i < W * H; i++) for (let c = 0; c < 3; c++) sx[c * W * H + i] = raw[i * 3 + c] / 255;
  const big = W * H < 500000, Q = big ? 4 : 1; let rgb = raw;
  if (big) { const u = (await run(path.join(here, "model/realesr-general-x4v3.onnx"), new ort.Tensor("float32", sx, [1, 3, H, W]))).data, n = W * H * 16, p = await sharp(base).resize(W * 4, H * 4, { kernel: "lanczos3" }).raw().toBuffer(); rgb = Buffer.alloc(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = Math.max(0, Math.min(255, u[c * n + i] * 255 * 0.78 + p[i * 3 + c] * 0.22)); }
  const shrink = box(Float32Array.from(soft, (v, i) => (soft[i] > 0.5 ? 1 : 0)), S, S, 3); for (const [i, [, ok]] of wall) shrink[i] = ok ? 1 : 0; shrink.set(box(shrink, S, S, 1)); const al = await sharp(Buffer.from(Uint8Array.from(shrink, (v) => Math.max(0, Math.min(255, (v - 0.5) * 420 + 110)))), { raw: { width: S, height: S, channels: 1 } }).resize(W * Q, H * Q, { fit: "fill", kernel: "cubic" }).blur(Math.max(2.2, Q * 1.15)).toColourspace("b-w").raw().toBuffer();
  const sc = [(W * Q) / S, (H * Q) / S], ex = { left: Math.max(0, Math.round(ox * sc[0])), top: Math.max(0, Math.round(oy * sc[1])) }; ex.width = Math.min(W * Q - ex.left, Math.round(G[0] * sc[0])); ex.height = Math.min(H * Q - ex.top, Math.round(G[1] * sc[1]));
  const whole = await sharp(rgb, { raw: { width: W * Q, height: H * Q, channels: 3 } }).joinChannel(al, { raw: { width: W * Q, height: H * Q, channels: 1 } }).png().toBuffer(); await sharp(whole).extract(ex).resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).png().toFile(out.color);
  // where the texture sits on the relief grid, and where the photo camera was
  const uv = [ex.left / sc[0] - ox, ex.top / sc[1] - oy, ex.width / sc[0], ex.height / sc[1]];
  const cam = [C[0], C[1] - lift, C[2]];
  fs.writeFileSync(out.relief, JSON.stringify({ size: G, round, shell, outer: outer.join(""), rim: rimY - lift, foot: round ? [pr.r0, pr.p] : null, soup: soup / 100, uv, cam, tilt: th, crop: [ox / S, oy / S, G[0] / S, G[1] / S], pos }));
  console.error(`foto3d: ${round ? `wadah bundar r0 ${pr.r0.toFixed(2)} p ${pr.p}` : "bentuk bebas"} (${(fit[0] / A).toFixed(4)}), kemiringan ${((th * 180) / Math.PI).toFixed(0)}°, lensa ${f}, galat bibir ${(err * 100).toFixed(1)}%, kuah ${soup / 100}, tinggi ${pos.reduce((a, v, i) => (i % 3 === 1 && v > a ? v : a), 0).toFixed(2)}`);
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(await foto3d(process.argv[2]));
