// Seller photo in, product cut-out (PNG with alpha) out. U²-Net (Apache-2.0) on CPU; the model is fetched once.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import sharp from "sharp";
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), ".cache"), model = path.join(dir, "u2net.onnx");
const URL_ = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2net.onnx", SHA = "8d10d2f3bb75ae3b6d527c77944fc5e7dcd94b29809d47a739a7a728a912b491";

async function getModel() {
  if (fs.existsSync(model)) return;
  fs.mkdirSync(dir, { recursive: true });
  const r = await fetch(URL_); if (!r.ok) throw new Error(`Unduh model gagal: ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer());
  if (createHash("sha256").update(b).digest("hex") !== SHA) throw new Error("Model tidak cocok dengan sidik jarinya");
  fs.writeFileSync(model + ".part", b); fs.renameSync(model + ".part", model);
}

export async function potong(file) {
  const src = fs.readFileSync(file), out = path.join(dir, createHash("sha256").update(src).update("v1").digest("hex").slice(0, 16) + ".png");
  if (fs.existsSync(out)) return out;
  await getModel();
  const ort = await import("onnxruntime-node"), S = 320;
  // phone photos carry an EXIF rotation; bake it in first
  const img = await sharp(src).rotate().flatten({ background: "#fff" }).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).removeAlpha().png().toBuffer(), { width: W, height: H } = await sharp(img).metadata();
  const px = await sharp(img).resize(S, S, { fit: "fill" }).raw().toBuffer(), x = new Float32Array(3 * S * S), mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225];
  let top = 1; for (const v of px) top = Math.max(top, v);
  for (let i = 0; i < S * S; i++) for (let c = 0; c < 3; c++) x[c * S * S + i] = (px[i * 3 + c] / top - mean[c]) / std[c];
  const net = await ort.InferenceSession.create(model), y = (await net.run({ [net.inputNames[0]]: new ort.Tensor("float32", x, [1, 3, S, S]) }))[net.outputNames[0]].data;
  let lo = Infinity, hi = -Infinity; for (const v of y) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const m = Uint8Array.from(y, (v) => ((v - lo) / (hi - lo)) * 255);
  // keep the largest blob only: drops stray reflections and neighbouring objects
  const id = new Int32Array(S * S), size = [0]; for (let s = 0; s < S * S; s++) { if (id[s] || m[s] < 110) continue; const n = size.length, st = [s]; size.push(0); id[s] = n; while (st.length) { const i = st.pop(); size[n]++; const cx = i % S; for (const j of [cx ? i - 1 : -1, cx < S - 1 ? i + 1 : -1, i - S, i + S]) if (j >= 0 && j < S * S && !id[j] && m[j] >= 110) { id[j] = n; st.push(j); } } }
  const best = size.indexOf(Math.max(...size)), cover = size[best] / (S * S);
  if (cover < 0.04 || cover > 0.97) throw new Error("Produk tidak terbaca jelas di foto. Minta foto lain dengan produk di tengah.");
  for (let i = 0; i < S * S; i++) if (id[i] !== best) m[i] = Math.min(m[i], 40);
  const mask = await sharp(Buffer.from(m), { raw: { width: S, height: S, channels: 1 } }).resize(W, H, { fit: "fill", kernel: "cubic" }).blur(Math.max(0.6, W / 700)).linear(1.9, -115).toColourspace("b-w").raw().toBuffer();
  // light clean-up only: brighter, a touch more colour and crispness. The product itself is never redrawn.
  await sharp(await sharp(img).normalise({ lower: 1, upper: 99.5 }).modulate({ brightness: 1.05, saturation: 1.12 }).sharpen({ sigma: 1 }).toBuffer()).joinChannel(mask, { raw: { width: W, height: H, channels: 1 } }).png().toFile(out);
  return out;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(await potong(process.argv[2]));
