// Voice-over for a finished film: Gemini TTS on fal.ai, one take per line so every line lands on its scene.
// FAL_KEY=... node animations/suara.mjs <template> <data.json> film.mp4 out.mp4
// Takes are cached in .cache/suara, so a remix costs nothing. SUARA_ULANG=2,5 records those lines again.
import fs from "node:fs"; import path from "node:path"; import { createHash } from "node:crypto"; import { spawnSync } from "node:child_process"; import { fileURLToPath } from "node:url";
const base = path.dirname(fileURLToPath(import.meta.url)), [template, data, film, out] = process.argv.slice(2);
if (!out) throw new Error("pakai: node animations/suara.mjs <template> <data.json> film.mp4 hasil.mp4");
const MODEL = "google/gemini-3.8-flash-tts", MAX_TEMPO = 1.25, cache = path.join(base, ".cache/suara");
const { voice } = JSON.parse(fs.readFileSync(path.join(base, template, data), "utf8"));
if (!voice?.lines?.length) throw new Error(`"voice.lines" belum ada di ${data}`);
fs.mkdirSync(cache, { recursive: true });
const again = new Set((process.env.SUARA_ULANG ?? "").split(",").filter(Boolean).map(Number));

const run = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: "utf8", maxBuffer: 1 << 26 }); if (r.status) throw new Error(`${cmd}: ${(r.stderr || String(r.error)).slice(-800)}`); return r; };
const seconds = (f) => Number(run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).stdout);
// a network secret in a cloud session replaces the placeholder on the way out
const headers = { Authorization: `Key ${process.env.FAL_KEY || "disisipkan-oleh-proxy"}`, "Content-Type": "application/json" };
async function api(url, init) { const r = await fetch(url, { headers, ...init }), text = await r.text(); if (!r.ok) throw new Error(`fal ${r.status}: ${text.slice(0, 400)}`); return JSON.parse(text); }
async function record(text, file) {
  const job = await api(`https://queue.fal.run/${MODEL}`, { method: "POST", body: JSON.stringify({ prompt: text, voice: voice.name, style_instructions: voice.style }) });
  for (const t0 = Date.now(); ; ) {
    const s = await api(job.status_url); if (s.error) throw new Error(`fal: ${JSON.stringify(s.error).slice(0, 400)}`); if (s.status === "COMPLETED") break;
    if (Date.now() - t0 > 120_000) throw new Error("fal: lebih dari 2 menit"); await new Promise((r) => setTimeout(r, 1000));
  }
  const { audio } = await api(job.response_url), r = await fetch(audio.url); if (!r.ok) throw new Error(`unduh suara ${r.status}`);
  fs.writeFileSync(`${file}.tmp`, Buffer.from(await r.arrayBuffer())); fs.renameSync(`${file}.tmp`, file);
}

const takes = await Promise.all(voice.lines.map(async (l, i) => {
  const raw = path.join(cache, `${createHash("sha1").update(JSON.stringify([MODEL, voice.name, voice.style, l.text])).digest("hex").slice(0, 16)}.wav`), cut = raw.replace(/\.wav$/, "-potong.wav");
  if (again.has(i + 1) || !fs.existsSync(raw)) await record(l.text, raw);
  const edge = "silenceremove=start_periods=1:start_threshold=-42dB:start_silence=0.02";
  run("ffmpeg", ["-y", "-v", "error", "-i", raw, "-af", `${edge},areverse,${edge},areverse`, "-ar", "48000", "-ac", "1", cut]);
  const d = seconds(cut), tempo = Math.max(1, d / l.max);
  console.log(`${i + 1}. ${l.at.toFixed(2)} dtk  ${d.toFixed(2)}/${l.max.toFixed(2)} dtk  x${tempo.toFixed(2)}  ${l.text}`);
  if (tempo > MAX_TEMPO) throw new Error(`Baris ${i + 1} terlalu panjang. Pendekkan teksnya.`);
  return { cut, tempo, at: Math.round(l.at * 1000) };
}));

// every line to the same level, music ducks under the voice, then one loudness pass
const dur = seconds(film), n = takes.length;
const graph = [
  ...takes.map((t, i) => `[${i + 1}:a]atempo=${t.tempo.toFixed(4)},highpass=f=85,acompressor=threshold=-22dB:ratio=3:attack=6:release=90,speechnorm=p=0.85:e=8,adelay=${t.at},apad=whole_dur=${dur}[v${i}]`),
  `${takes.map((_, i) => `[v${i}]`).join("")}amix=inputs=${n}:normalize=0:duration=longest,atrim=0:${dur},pan=stereo|c0=c0|c1=c0,asplit[vo][key]`,
  `[0:a]aresample=48000[bed]`, `[bed][key]sidechaincompress=threshold=0.03:ratio=5:attack=25:release=260[duck]`,
  `[duck][vo]amix=inputs=2:normalize=0:weights=0.8 0.95:duration=first`,
].join(";");
const mix = `${out}.wav`; run("ffmpeg", ["-y", "-v", "error", "-i", film, ...takes.flatMap((t) => ["-i", t.cut]), "-filter_complex", `${graph}[m]`, "-map", "[m]", "-c:a", "pcm_f32le", mix]);
const probe = run("ffmpeg", ["-hide_banner", "-i", mix, "-af", "ebur128", "-f", "null", "-"]).stderr, lufs = Number(probe.match(/I:\s+(-?[\d.]+) LUFS\s+Threshold/)[1]);
run("ffmpeg", ["-y", "-v", "error", "-i", film, "-i", mix, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", `volume=${(-14 - lufs).toFixed(2)}dB,aresample=192000,alimiter=limit=0.78:attack=3:release=60:level=0,aresample=48000`, "-c:a", "aac", "-b:a", "192k", "-t", `${dur}`, "-movflags", "+faststart", out]);
fs.rmSync(mix); console.log(`selesai: ${out}`);
