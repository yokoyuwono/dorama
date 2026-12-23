// node animations/render.mjs <template> <data.json> out.mp4                  full film
// node animations/render.mjs <template> <data.json> --stills 0.5,2,4 out.jpg  contact sheet
import os from "node:os"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { spawn, spawnSync } from "node:child_process"; import { createRequire } from "node:module"; import { fileURLToPath } from "node:url"; import { potong } from "./potong.mjs"; import { foto3d } from "./foto3d.mjs"; import { gelas } from "./gelas.mjs"; import { hidangan } from "./hidangan.mjs"; import { edisi } from "./edisi.mjs";
const require = createRequire(import.meta.url), { chromium } = require("playwright");
const base = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(base, "..");
const [template, data, ...rest] = process.argv.slice(2), FPS = 30, here = path.join(base, template);
// "photo" is a raw seller photo (cut out first); "product" is an image that is already clean
const spec = JSON.parse(fs.readFileSync(path.join(here, data), "utf8")), photo = spec.photo && (process.env.PHOTO ?? path.resolve(here, spec.photo));
const url = (f) => "/" + path.relative(root, f).split(path.sep).join("/"); let cut = "";
if (photo && template === "kaca-berembun") { const f = await foto3d(photo); cut = `&warna=${url(f.color)}&relief=${url(f.relief)}`; } else if (photo && template === "es-kopi") { const f = await gelas(photo); cut = `&gelas=${url(f.data)}&logo=${url(f.logo)}`; } else if (photo && template === "buka-bungkus") cut = `&foto=${url((await hidangan(photo, spec.parts)).data)}`; else if (photo && template === "majalah") cut = `&foto=${url((await edisi(photo)).data)}`; else if (photo) cut = `&cut=${url(await potong(photo))}`;
const mime = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".woff": "font/woff" };
const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(new URL(q.url, "http://x").pathname)); if (!f.startsWith(root + path.sep) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return r.writeHead(404).end(); r.writeHead(200, { "Content-Type": mime[path.extname(f)] ?? "application/octet-stream" }); fs.createReadStream(f).pipe(r); }).listen(0, "127.0.0.1");
await new Promise((r) => srv.once("listening", r));
const t0 = Date.now(), browsers = [];
const launch = async () => { const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }); browsers.push(b); return b; };
const open = async () => { const p = await (await launch()).newPage({ viewport: { width: 1080, height: 1920 } }); p.on("pageerror", (e) => console.error("page:", e.message)); p.on("console", (m) => m.type() === "error" && console.error("console:", m.text())); await p.goto(`http://127.0.0.1:${srv.address().port}/animations/${template}/index.html?data=${data}${cut}`); await p.waitForFunction("window.ready", null, { timeout: 60000 }); return p; };
const shot = async (p, t, q = 0.93) => Buffer.from((await p.evaluate(([t, q]) => { window.frame(t); return document.getElementById("out").toDataURL("image/jpeg", q); }, [t, q])).split(",")[1], "base64");
if (rest[0] === "--bench") { const p = await open(); for (const t of rest[1].split(",").map(Number)) console.log(t, JSON.stringify(await p.evaluate((t) => window.bench(t), t), (k, v) => (typeof v === "number" ? Math.round(v) : v))); } else if (rest[0] === "--stills") {
  const sharp = require("sharp"), ts = rest[1].split(",").map(Number), w = +(rest[3] ?? 400), h = Math.round((w * 16) / 9), cols = Math.min(5, ts.length), p = await open(), tiles = [];
  for (const [i, t] of ts.entries()) tiles.push({ input: await sharp(await shot(p, t)).resize(w, h).toBuffer(), left: (i % cols) * (w + 6), top: Math.floor(i / cols) * (h + 6) });
  await sharp({ create: { width: cols * (w + 6), height: Math.ceil(ts.length / cols) * (h + 6), channels: 3, background: "#fff" } }).composite(tiles).jpeg({ quality: 88 }).toFile(rest[2]);
} else {
  const out = rest[0] ?? "promo.mp4", wav = out.replace(/\.mp4$/, "") + ".wav";
  if (spawnSync("node", [path.join(here, "sound.mjs"), wav], { stdio: "inherit" }).status) throw new Error("sound failed");
  // WORKERS=1 keeps memory low on a small server; more browsers render frames in parallel
  const W = Number(process.env.WORKERS) || Math.min(4, os.cpus().length), pages = await Promise.all(Array.from({ length: W }, open)), N = Math.round((await pages[0].evaluate("DUR")) * FPS);
  const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-r", `${FPS}`, "-i", "-", "-i", wav, "-map", "0:v", "-map", "1:a", "-vf", "scale=in_range=full:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", out], { stdio: ["pipe", "inherit", "inherit"] });
  const next = pages.map((p, w) => shot(p, w / FPS));
  for (let i = 0; i < N; i++) { const w = i % W, jpg = await next[w]; if (i + W < N) next[w] = shot(pages[w], (i + W) / FPS); if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r)); }
  ff.stdin.end(); const code = await new Promise((r) => ff.on("close", r)); fs.rmSync(wav, { force: true }); if (code) throw new Error("ffmpeg failed");
}
await Promise.all(browsers.map((b) => b.close())); srv.close(); console.log(`selesai ${((Date.now() - t0) / 1000).toFixed(1)} dtk`);
