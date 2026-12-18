/**
 * Uji model video lewat fal.ai — render matriks varian, upscale, halaman penilaian buta, laporan.
 *
 *   check                      cocokkan endpoint & parameter di config.json dengan skema fal (gratis)
 *   plan                       tampilkan matriks render + perkiraan biaya (gratis)
 *   run   [--only C,H] [--products serum] [--budget 30]
 *                              render (bisa dilanjutkan: yang sudah sukses tidak dirender/dibayar ulang)
 *   review                     buka halaman penilaian di http://<IP-PC>:4321 (HP di WiFi yang sama)
 *   report                     rangkum skor semua penilai per varian
 *
 * Opsi umum: --run <nama>  (folder hasil di model-test-output/<nama>, default "uji-1")
 *
 * Lewat Docker (FAL_KEY dibaca dari .env.local):
 *   docker compose run --rm --service-ports modeltest <perintah> [opsi]
 */
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import sharp from "sharp";

type Input = Record<string, unknown>;
type Variant = {
  code: string;
  label: string;
  group: "visual" | "audio";
  endpoint: string;
  usdPerSec: number;
  takes: number;
  input: Input;
  from?: string;
  products?: string[];
};
type Product = { id: string; photo: string; name: string; influencer: string; scene: string; motion: string; dialog: string };
type Config = {
  budgetUsd: number;
  seconds: number;
  startImage: { endpoint: string; usdPerImage: number; input: Input };
  products: Product[];
  prompts: { image: string; visual: string; dialog: string };
  variants: Variant[];
};
type ClipState = {
  key: string;
  code: string;
  product: string;
  take: number;
  status: "done" | "failed";
  url?: string;
  raw?: string;
  review?: string;
  reviewCode?: string;
  seconds?: number;
  queueSec?: number;
  estUsd: number;
  error?: string;
  at: string;
};
type State = { images: Record<string, { file: string; url: string }>; clips: Record<string, ClipState>; spentUsd: number };

const ROOT = process.cwd();
const CONFIG_PATH = path.join(ROOT, "scripts/model-test/config.json");
const PORT = 4321;

// ---------- args
const argv = process.argv.slice(2);
const cmd = argv[0] ?? "help";
const flags: Record<string, string> = {};
for (let i = 1; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith("--")) continue;
  const [k, v] = a.slice(2).split("=", 2);
  flags[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true");
}
const list = (s?: string) => (s ? s.split(",").map((x) => x.trim()).filter(Boolean) : null);

const cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, "utf8")) as Config;
const runDir = path.join(ROOT, "model-test-output", flags.run ?? "uji-1");
const statePath = path.join(runDir, "state.json");
const keyPath = path.join(runDir, "key.json");

function loadState(): State {
  if (!fs.existsSync(statePath)) return { images: {}, clips: {}, spentUsd: 0 };
  return JSON.parse(fs.readFileSync(statePath, "utf8")) as State;
}
function saveState(s: State) {
  fs.mkdirSync(runDir, { recursive: true });
  fs.writeFileSync(statePath, JSON.stringify(s, null, 2));
}
const usd = (n: number) => `$${n.toFixed(2)}`;
const fill = (tpl: string, vars: Record<string, string>) => tpl.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? `{${k}}`);

function fillInput(input: Input, vars: Record<string, string>): Input {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") {
      const m = v.match(/^\{(\w+)\}$/);
      return m && vars[m[1]] !== undefined ? vars[m[1]] : v;
    }
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(input) as Input;
}

// ---------- fal client (queue API)
function falKey() {
  const k = process.env.FAL_KEY;
  if (!k) throw new Error("FAL_KEY kosong. Isi FAL_KEY di .env.local lalu jalankan ulang.");
  return k;
}

async function falRun(endpoint: string, input: Input, timeoutMs = 12 * 60_000) {
  const headers = { Authorization: `Key ${falKey()}`, "Content-Type": "application/json" };
  const t0 = Date.now();
  const submit = await fetch(`https://queue.fal.run/${endpoint}`, { method: "POST", headers, body: JSON.stringify(input) });
  if (!submit.ok) throw new Error(`submit ${submit.status}: ${(await submit.text()).slice(0, 600)}`);
  const { status_url, response_url } = (await submit.json()) as { status_url: string; response_url: string };
  let startedAt: number | null = null;
  while (Date.now() - t0 < timeoutMs) {
    await new Promise((r) => setTimeout(r, 3000));
    const s = (await (await fetch(status_url, { headers })).json()) as { status: string; error?: unknown };
    if (s.status === "IN_PROGRESS" && !startedAt) startedAt = Date.now();
    if (s.status === "COMPLETED") {
      const r = await fetch(response_url, { headers });
      const body = (await r.json()) as Record<string, unknown>;
      if (!r.ok) throw new Error(`result ${r.status}: ${JSON.stringify(body).slice(0, 600)}`);
      return { body, seconds: (Date.now() - t0) / 1000, queueSec: ((startedAt ?? Date.now()) - t0) / 1000 };
    }
    if (s.status === "FAILED" || s.status === "ERROR") throw new Error(`job gagal: ${JSON.stringify(s).slice(0, 600)}`);
  }
  throw new Error(`timeout setelah ${timeoutMs / 60000} menit`);
}

/** Finds the first media URL in a fal response ({video:{url}}, {images:[{url}]}, …). */
function mediaUrl(body: unknown, kind: "video" | "image"): string | null {
  const b = body as Record<string, unknown>;
  const pick = (v: unknown): string | null => {
    if (!v) return null;
    if (Array.isArray(v)) return pick(v[0]);
    if (typeof v === "object" && typeof (v as { url?: unknown }).url === "string") return (v as { url: string }).url;
    return null;
  };
  return kind === "video" ? pick(b.video) ?? pick(b.videos) : pick(b.images) ?? pick(b.image);
}

async function download(url: string, file: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`unduh ${r.status}`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
}

async function dataUri(file: string, maxSide = 1024) {
  const buf = await sharp(file).rotate().resize({ width: maxSide, height: maxSide, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer();
  return `data:image/jpeg;base64,${buf.toString("base64")}`;
}

// ---------- ffmpeg
function ffmpeg(args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn("ffmpeg", ["-y", "-v", "error", ...args], { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", (c) => (c === 0 ? resolve() : reject(new Error(`ffmpeg ${c}: ${err.slice(-400)}`))));
  });
}

function probeHeight(file: string) {
  return new Promise<number>((resolve) => {
    const p = spawn("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "csv=p=0", file]);
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("close", () => resolve(Number(out.trim()) || 0));
  });
}

/**
 * Same finishing as production: 1080x1920, 30 fps, x264 veryfast crf 21. Clips below 1080p get the
 * ffmpeg upscale (lanczos + light sharpen); native 1080p and Topaz output are only re-encoded, so the
 * comparison stays fair.
 */
async function finish(src: string, out: string, keepAudio: boolean) {
  const upscale = (await probeHeight(src)) < 1900;
  const vf = upscale
    ? "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,unsharp=5:5:0.6,fps=30,setsar=1,format=yuv420p"
    : "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,fps=30,setsar=1,format=yuv420p";
  await ffmpeg([
    "-i", src, "-vf", vf,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-profile:v", "high",
    ...(keepAudio ? ["-c:a", "aac", "-b:a", "128k"] : ["-an"]),
    "-movflags", "+faststart", out,
  ]);
}

// ---------- matrix
type Job = { v: Variant; p: Product; take: number; key: string; estUsd: number };
function matrix(): Job[] {
  const onlyV = list(flags.only);
  const onlyP = list(flags.products);
  const jobs: Job[] = [];
  const ordered = [...cfg.variants].sort((a, b) => Number(Boolean(a.from)) - Number(Boolean(b.from))); // sources first
  for (const v of ordered) {
    if (onlyV && !onlyV.includes(v.code)) continue;
    for (const p of cfg.products) {
      if (onlyP && !onlyP.includes(p.id)) continue;
      if (v.products && !v.products.includes(p.id)) continue;
      for (let take = 1; take <= v.takes; take++)
        jobs.push({ v, p, take, key: `${v.code}-${p.id}-${take}`, estUsd: v.usdPerSec * cfg.seconds });
    }
  }
  return jobs;
}

// ---------- commands
async function check() {
  const endpoints = [{ name: "gambar awal", endpoint: cfg.startImage.endpoint, input: cfg.startImage.input }, ...cfg.variants.map((v) => ({ name: `${v.code} ${v.label}`, endpoint: v.endpoint, input: v.input }))];
  const seen = new Map<string, unknown>();
  let problems = 0;
  for (const e of endpoints) {
    console.log(`\n■ ${e.name}\n  endpoint: ${e.endpoint}`);
    let schema = seen.get(e.endpoint) as { props: Record<string, { enum?: unknown[]; type?: string; default?: unknown }>; required: string[] } | null | undefined;
    if (schema === undefined) {
      schema = await fetchSchema(e.endpoint).catch((err: Error) => {
        console.log(`  ⚠ skema tidak bisa diambil (${err.message}). Cek manual: https://fal.ai/models/${e.endpoint}/api`);
        return null;
      });
      seen.set(e.endpoint, schema);
    }
    if (!schema) {
      problems++;
      continue;
    }
    const keys = Object.keys(e.input);
    const unknown = keys.filter((k) => !(k in schema.props));
    const missing = schema.required.filter((k) => !keys.includes(k));
    for (const k of keys) {
      const p = schema.props[k];
      if (!p) continue;
      const val = e.input[k];
      const bad = p.enum && !String(val).startsWith("{") && !p.enum.map(String).includes(String(val));
      console.log(`  ${bad ? "✗" : "✓"} ${k} = ${JSON.stringify(val)}${p.enum ? `   pilihan: ${p.enum.join(" | ")}` : ""}${bad ? "  ← nilai tidak ada di pilihan" : ""}`);
      if (bad) problems++;
    }
    for (const k of unknown) console.log(`  ✗ ${k}: parameter ini TIDAK ada di skema fal (salah nama?)`);
    for (const k of missing) console.log(`  ✗ ${k}: wajib diisi menurut skema fal`);
    problems += unknown.length + missing.length;
    const extra = Object.keys(schema.props).filter((k) => !keys.includes(k) && /audio|sound|resolution|duration|aspect|fps|seed/i.test(k));
    if (extra.length) console.log(`  · parameter lain yang mungkin relevan: ${extra.map((k) => `${k}${schema!.props[k].enum ? ` (${schema!.props[k].enum!.join("|")})` : ""}${schema!.props[k].default !== undefined ? ` default ${JSON.stringify(schema!.props[k].default)}` : ""}`).join(", ")}`);
  }
  console.log(problems ? `\n${problems} hal perlu dicek/diperbaiki di scripts/model-test/config.json sebelum "run".` : "\nSemua endpoint & parameter cocok. Lanjut: plan → run.");
}

async function fetchSchema(endpoint: string) {
  const r = await fetch(`https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=${encodeURIComponent(endpoint)}`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const doc = (await r.json()) as {
    paths: Record<string, { post?: { requestBody?: { content?: Record<string, { schema?: { $ref?: string } }> } } }>;
    components: { schemas: Record<string, { properties?: Record<string, never>; required?: string[] }> };
  };
  const post = Object.values(doc.paths).find((p) => p.post?.requestBody)?.post;
  const ref = post?.requestBody?.content?.["application/json"]?.schema?.$ref;
  const s = ref ? doc.components.schemas[ref.split("/").pop()!] : undefined;
  if (!s?.properties) throw new Error("format skema tidak dikenal");
  return { props: s.properties as Record<string, { enum?: unknown[]; type?: string; default?: unknown }>, required: s.required ?? [] };
}

function plan() {
  const jobs = matrix();
  const state = loadState();
  const products = new Set(jobs.filter((j) => !j.v.from).map((j) => j.p.id));
  const imgCost = [...products].filter((p) => !state.images[p]).length * cfg.startImage.usdPerImage;
  console.log(`Folder hasil: ${path.relative(ROOT, runDir)}\n`);
  const byV = new Map<string, Job[]>();
  for (const j of jobs) byV.set(j.v.code, [...(byV.get(j.v.code) ?? []), j]);
  let total = imgCost;
  for (const [code, js] of byV) {
    const todo = js.filter((j) => state.clips[j.key]?.status !== "done");
    const c = todo.reduce((s, j) => s + j.estUsd, 0);
    total += c;
    console.log(`${code}  ${js[0].v.label.padEnd(52)} ${String(js.length).padStart(2)} klip  sisa ${String(todo.length).padStart(2)}  ≈ ${usd(c)}`);
  }
  console.log(`\nGambar awal: ${usd(imgCost)}`);
  console.log(`Perkiraan biaya yang belum dibayar: ${usd(total)}  (sudah terpakai: ${usd(state.spentUsd)}, batas: ${usd(Number(flags.budget ?? cfg.budgetUsd))})`);
}

async function run() {
  falKey();
  const budget = Number(flags.budget ?? cfg.budgetUsd);
  const state = loadState();
  const jobs = matrix();
  fs.mkdirSync(path.join(runDir, "raw"), { recursive: true });
  fs.mkdirSync(path.join(runDir, "review"), { recursive: true });
  const key: Record<string, { code: string; label: string; group: string; product: string; take: number }> = fs.existsSync(keyPath) ? JSON.parse(fs.readFileSync(keyPath, "utf8")) : {};
  const usedCodes = new Set(Object.keys(key));
  const newCode = () => {
    let c = "";
    do c = crypto.randomBytes(2).toString("hex"); while (usedCodes.has(c));
    usedCodes.add(c);
    return c;
  };

  // 1. start images (one per product, reused by every model)
  const needImg = new Set(jobs.filter((j) => !j.v.from).map((j) => j.p));
  for (const p of needImg) {
    if (state.images[p.id] && fs.existsSync(path.join(runDir, state.images[p.id].file))) continue;
    if (state.spentUsd + cfg.startImage.usdPerImage > budget) throw new Error(`Batas anggaran ${usd(budget)} tercapai.`);
    console.log(`🖼  gambar awal ${p.id}…`);
    const prompt = fill(cfg.prompts.image, { influencer: p.influencer, scene: p.scene });
    const { body } = await falRun(cfg.startImage.endpoint, fillInput(cfg.startImage.input, { prompt, image: await dataUri(path.join(ROOT, p.photo)) }));
    const url = mediaUrl(body, "image");
    if (!url) throw new Error(`gambar awal ${p.id}: respons tanpa URL gambar: ${JSON.stringify(body).slice(0, 300)}`);
    const file = `images/${p.id}.jpg`;
    await download(url, path.join(runDir, file));
    state.images[p.id] = { file, url };
    state.spentUsd += cfg.startImage.usdPerImage;
    saveState(state);
  }

  // 2. clips
  let ok = 0;
  let failed = 0;
  for (const j of jobs) {
    if (state.clips[j.key]?.status === "done") continue;
    if (state.spentUsd + j.estUsd > budget) {
      console.log(`⛔ Berhenti: ${j.key} (${usd(j.estUsd)}) melewati batas ${usd(budget)}. Naikkan dengan --budget bila perlu.`);
      break;
    }
    let image = "";
    let video = "";
    if (j.v.from) {
      const src = state.clips[`${j.v.from}-${j.p.id}-${j.take}`];
      if (src?.status !== "done" || !src.url) {
        console.log(`⏭  ${j.key}: sumber ${j.v.from} belum ada, dilewati.`);
        continue;
      }
      video = src.url;
    } else {
      image = await dataUri(path.join(runDir, state.images[j.p.id].file), 1280);
    }
    const prompt = fill(j.v.group === "audio" ? cfg.prompts.dialog : cfg.prompts.visual, { motion: j.p.motion, dialog: j.p.dialog });
    process.stdout.write(`🎬 ${j.key.padEnd(16)} ${j.v.label} … `);
    try {
      const res = await falRun(j.v.endpoint, fillInput(j.v.input, { prompt, image, video }));
      const url = mediaUrl(res.body, "video");
      if (!url) throw new Error(`respons tanpa URL video: ${JSON.stringify(res.body).slice(0, 300)}`);
      const raw = `raw/${j.key}.mp4`;
      await download(url, path.join(runDir, raw));
      const prev = Object.entries(key).find(([, k]) => `${k.code}-${k.product}-${k.take}` === j.key)?.[0];
      const code = prev ?? newCode();
      const review = `review/${code}.mp4`;
      await finish(path.join(runDir, raw), path.join(runDir, review), j.v.group === "audio");
      key[code] = { code: j.v.code, label: j.v.label, group: j.v.group, product: j.p.id, take: j.take };
      state.clips[j.key] = { key: j.key, code: j.v.code, product: j.p.id, take: j.take, status: "done", url, raw, review, reviewCode: code, seconds: res.seconds, queueSec: res.queueSec, estUsd: j.estUsd, at: new Date().toISOString() };
      state.spentUsd += j.estUsd;
      ok++;
      console.log(`✓ ${res.seconds.toFixed(0)} dtk (antre ${res.queueSec.toFixed(0)} dtk) ≈ ${usd(j.estUsd)}`);
    } catch (e) {
      failed++;
      const msg = e instanceof Error ? e.message : String(e);
      state.clips[j.key] = { key: j.key, code: j.v.code, product: j.p.id, take: j.take, status: "failed", estUsd: 0, error: msg, at: new Date().toISOString() };
      console.log(`✗ ${msg}`);
      if (/submit 4\d\d/.test(msg)) console.log(`   → Parameter ditolak fal. Jalankan "check" dan perbaiki config.json untuk varian ${j.v.code}.`);
    }
    saveState(state);
    fs.writeFileSync(keyPath, JSON.stringify(key, null, 2));
  }
  writeReviewPage(state, key);
  console.log(`\nSelesai: ${ok} sukses, ${failed} gagal. Perkiraan terpakai ${usd(state.spentUsd)} (cek tagihan asli di dashboard fal).`);
  console.log(`Halaman penilaian: jalankan "review", lalu buka http://<IP-PC>:${PORT} di HP.`);
}

const VISUAL = [
  ["produk", "Produk tidak berubah (bentuk, warna, label, merek)"],
  ["tangan", "Tangan & wajah natural"],
  ["gerak", "Gerakan halus & sesuai arahan"],
  ["konsisten", "Konsisten sampai detik terakhir"],
  ["tajam", "Tajam di layar HP"],
  ["teks", "Tulisan/label produk terbaca"],
];
const AUDIO = [
  ["jelas", "Pengucapan jelas"],
  ["merek", "Nama produk diucapkan benar"],
  ["logat", "Logat Indonesia natural"],
  ["bibir", "Gerak bibir sinkron"],
  ["naskah", "Kata sesuai naskah"],
  ["bersih", "Tanpa musik/suara aneh"],
];

function writeReviewPage(state: State, key: Record<string, { group: string; product: string }>) {
  const clips = Object.entries(key)
    .filter(([code]) => fs.existsSync(path.join(runDir, "review", `${code}.mp4`)))
    .map(([code, k]) => ({ code, group: k.group, product: k.product }));
  // stable shuffle per code so the order never hints at the model
  clips.sort((a, b) => crypto.createHash("md5").update(a.code).digest("hex").localeCompare(crypto.createHash("md5").update(b.code).digest("hex")));
  const products = cfg.products.map((p) => ({ id: p.id, name: p.name, dialog: p.dialog }));
  const tpl = fs.readFileSync(path.join(ROOT, "scripts/model-test/review.html"), "utf8");
  const html = tpl.replace("/*__DATA__*/null", JSON.stringify({ clips, products, visual: VISUAL, audio: AUDIO }));
  fs.writeFileSync(path.join(runDir, "index.html"), html);
}

function review() {
  if (!fs.existsSync(keyPath)) throw new Error(`Belum ada hasil di ${runDir}. Jalankan "run" dulu.`);
  writeReviewPage(loadState(), JSON.parse(fs.readFileSync(keyPath, "utf8")));
  const scoresDir = path.join(runDir, "scores");
  fs.mkdirSync(scoresDir, { recursive: true });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "POST" && url.pathname === "/scores") {
      let body = "";
      req.on("data", (d) => {
        body += d;
        if (body.length > 2_000_000) req.destroy();
      });
      req.on("end", () => {
        try {
          const data = JSON.parse(body) as { reviewer?: string };
          const name = String(data.reviewer ?? "anon").replace(/[^a-z0-9_-]/gi, "_").slice(0, 40) || "anon";
          fs.writeFileSync(path.join(scoresDir, `${name}.json`), JSON.stringify(data, null, 2));
          res.writeHead(200, { "Content-Type": "application/json" }).end('{"ok":true}');
          console.log(`💾 skor tersimpan: scores/${name}.json`);
        } catch {
          res.writeHead(400).end();
        }
      });
      return;
    }
    const rel = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    if (!/^(index\.html|review\/[0-9a-f]{4}\.mp4)$/.test(rel)) return void res.writeHead(404).end();
    const file = path.join(runDir, rel);
    if (!fs.existsSync(file)) return void res.writeHead(404).end();
    const size = fs.statSync(file).size;
    const type = rel.endsWith(".mp4") ? "video/mp4" : "text/html; charset=utf-8";
    const range = req.headers.range?.match(/bytes=(\d*)-(\d*)/);
    if (range && rel.endsWith(".mp4")) {
      // Range support: iPhone Safari will not play video without it
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      res.writeHead(206, { "Content-Type": type, "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1 });
      fs.createReadStream(file, { start, end }).pipe(res);
    } else {
      res.writeHead(200, { "Content-Type": type, "Content-Length": size, "Accept-Ranges": "bytes" });
      fs.createReadStream(file).pipe(res);
    }
  });
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Halaman penilaian aktif di port ${PORT}.`);
    console.log(`• Di PC ini: http://localhost:${PORT}`);
    console.log(`• Di HP (WiFi yang sama): http://<IP-PC>:${PORT}  — cek IP PC dengan "ipconfig" (IPv4 Address).`);
    console.log("Skor tiap penilai tersimpan di folder scores/. Tekan Ctrl+C untuk berhenti.");
  });
}

function report() {
  if (!fs.existsSync(keyPath)) throw new Error(`Belum ada hasil di ${runDir}.`);
  const key = JSON.parse(fs.readFileSync(keyPath, "utf8")) as Record<string, { code: string; label: string; group: string; product: string }>;
  const state = loadState();
  const scoresDir = path.join(runDir, "scores");
  const files = fs.existsSync(scoresDir) ? fs.readdirSync(scoresDir).filter((f) => f.endsWith(".json")) : [];
  type Sheet = { reviewer: string; scores: Record<string, Record<string, number | boolean>> };
  const sheets = files.map((f) => JSON.parse(fs.readFileSync(path.join(scoresDir, f), "utf8")) as Sheet);
  const agg = new Map<string, { label: string; group: string; vals: Record<string, number[]>; layak: number[] }>();
  for (const s of sheets)
    for (const [code, sc] of Object.entries(s.scores ?? {})) {
      const k = key[code];
      if (!k) continue;
      const a = agg.get(k.code) ?? { label: k.label, group: k.group, vals: {}, layak: [] };
      for (const [crit, v] of Object.entries(sc)) {
        if (crit === "layak") a.layak.push(v ? 1 : 0);
        else if (typeof v === "number") (a.vals[crit] ??= []).push(v);
      }
      agg.set(k.code, a);
    }
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
  const f1 = (n: number) => (Number.isNaN(n) ? "–" : n.toFixed(1));
  const lines: string[] = [`# Laporan uji model (${path.basename(runDir)})`, "", `Penilai: ${sheets.map((s) => s.reviewer).join(", ") || "belum ada"}`, ""];
  for (const group of ["visual", "audio"] as const) {
    const crits = group === "visual" ? VISUAL : AUDIO;
    lines.push(`## ${group === "visual" ? "Visual" : "Suara (dialog)"}`, "");
    lines.push(`| Varian | ${crits.map(([, l]) => l).join(" | ")} | Rata-rata | Layak iklan | Render rata-rata | Biaya/klip | Gagal |`);
    lines.push(`|${"---|".repeat(crits.length + 6)}`);
    const groupOf = (code: string) => cfg.variants.find((v) => v.code === code)?.group ?? Object.values(key).find((k) => k.code === code)?.group;
    const codes = [...new Set([...Object.values(key).map((k) => k.code), ...Object.values(state.clips).map((c) => c.code)])].filter((c) => groupOf(c) === group).sort();
    for (const code of codes) {
      const a = agg.get(code);
      const clips = Object.values(state.clips).filter((c) => c.code === code);
      const done = clips.filter((c) => c.status === "done");
      const label = a?.label ?? cfg.variants.find((v) => v.code === code)?.label ?? code;
      const perCrit = crits.map(([c]) => avg(a?.vals[c] ?? []));
      const overall = avg(perCrit.filter((x) => !Number.isNaN(x)));
      lines.push(
        `| ${code} ${label} | ${perCrit.map(f1).join(" | ")} | **${f1(overall)}** | ${a?.layak.length ? `${Math.round(avg(a.layak) * 100)}%` : "–"} | ${done.length ? `${avg(done.map((c) => c.seconds ?? 0)).toFixed(0)} dtk` : "–"} | ${done.length ? usd(done[0].estUsd) : "–"} | ${clips.length - done.length}/${clips.length} |`,
      );
    }
    lines.push("");
  }
  lines.push(`Perkiraan total terpakai: ${usd(state.spentUsd)} (angka asli: dashboard fal).`);
  const md = lines.join("\n");
  fs.writeFileSync(path.join(runDir, "laporan.md"), md);
  console.log(md);
  console.log(`\nTersimpan: ${path.relative(ROOT, path.join(runDir, "laporan.md"))}`);
}

function help() {
  const src = fs.readFileSync(path.join(ROOT, "scripts/model-test/index.ts"), "utf8");
  console.log(src.split("*/")[0].replace(/^\/\*\*?|^ \* ?/gm, ""));
}

const commands: Record<string, () => unknown> = { check, plan, run, review, report, help };
Promise.resolve((commands[cmd] ?? help)()).catch((e: unknown) => {
  console.error(`\n✗ ${e instanceof Error ? e.message : e}`);
  process.exit(1);
});
