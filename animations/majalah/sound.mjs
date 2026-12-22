// A light brushed groove with electric piano and marimba, and the sounds of a magazine: paper, shutter, price bell.
// Synthesised from nothing, on the picture's clock (waktu.mjs). node sound.mjs out.wav
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import { BEAT, DUR, T } from "./waktu.mjs";

const SR = 44100, N = Math.ceil(DUR * SR), TAU = Math.PI * 2;
const L = new Float32Array(N), R = new Float32Array(N), wet = new Float32Array(N);
let seed = 41; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1;
function add(t, dur, fn, g = 1, pan = 0, send = 0.12) {
  const a = Math.round(t * SR), n = Math.round(dur * SR), l = g * Math.cos(((pan + 1) * Math.PI) / 4) * 1.3, r = g * Math.sin(((pan + 1) * Math.PI) / 4) * 1.3;
  for (let i = 0; i < n; i++) { const k = a + i; if (k < 0 || k >= N) continue; const v = fn(i / SR); L[k] += v * l; R[k] += v * r; wet[k] += v * g * send; }
}
const lp = (fc) => { let y = 0; return (x, f = fc) => (y += (1 - Math.exp((-TAU * f) / SR)) * (x - y)); };
const bp = (f0, q) => { let a = 0, b = 0; return (x, f = f0) => { const w = 2 * Math.sin((Math.PI * Math.min(f, 9000)) / SR); a += w * b; const h = x - a - b / q; b += w * h; return b; }; };
const out = (s, d, r = 0.02) => Math.min(1, Math.max(0, d - s) / r);
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

/* ---------- the band ---------- */
const kick = (t, g = 1) => { let p = 0; add(t, 0.3, (s) => { p += (TAU * (52 + 80 * Math.exp(-s * 30))) / SR; return Math.sin(p) * Math.exp(-s * 13); }, 0.34 * g, 0, 0.04); };
const rim = (t, g = 1) => { const q = bp(1700, 3); add(t, 0.09, (s) => (q(noise()) + 0.6 * Math.sin(TAU * 820 * s)) * Math.exp(-s * 75), 0.15 * g, 0.25, 0.2); };
const shaker = (t, g = 1) => { const h = lp(5500); add(t, 0.07, (s) => { const x = noise(); return (x - h(x)) * Math.sin(Math.min(1, s / 0.07) * Math.PI) ** 2; }, 0.075 * g, -0.35, 0.1); };
const brush = (t, g = 1) => { const q = bp(2400, 0.8); add(t, 0.22, (s) => q(noise()) * Math.min(1, s * 60) * Math.exp(-s * 17), 0.13 * g, -0.1, 0.25); };
const bass = (t, m, d, g = 1) => { const f = hz(m); add(t, d, (s) => (Math.sin(TAU * f * s) + 0.3 * Math.sin(TAU * 2 * f * s) * Math.exp(-s * 8) + 0.1 * Math.sin(TAU * 3 * f * s) * Math.exp(-s * 14)) * Math.min(1, s * 250) * Math.exp(-s * 2.6) * out(s, d, 0.05), 0.2 * g, 0, 0.02); };
// electric piano: one sine bending another
const keys = (t, chord, d, g = 1, roll = 0.018) => chord.forEach((m, i) => { const f = hz(m); add(t + i * roll, d, (s) => Math.sin(TAU * f * s + 1.3 * Math.exp(-s * 3.5) * Math.sin(TAU * f * s) + 0.12 * Math.exp(-s * 20) * Math.sin(TAU * f * 14 * s)) * Math.min(1, s * 300) * Math.exp(-s * 1.7) * out(s, d, 0.08) * (0.9 + 0.1 * Math.sin(TAU * 4.6 * s)), 0.052 * g, -0.45 + i * 0.3, 0.3); });
const marimba = (t, m, g = 1, pan = 0.1) => { const f = hz(m); add(t, 0.7, (s) => (Math.sin(TAU * f * s) + 0.4 * Math.sin(TAU * 3.93 * f * s) * Math.exp(-s * 22) + 0.12 * Math.sin(TAU * 9.2 * f * s) * Math.exp(-s * 60)) * Math.min(1, s * 900) * Math.exp(-s * 7.5), 0.15 * g, pan, 0.35); };

/* ---------- the magazine ---------- */
// a page dragged over another: hissing paper that crinkles, then a soft slap as it lands
const page = (t) => { const q = bp(900, 0.9), h = lp(1500); add(t, 0.6, (s) => { const u = s / 0.6, x = noise(), crinkle = 0.55 + 0.45 * Math.abs(Math.sin(TAU * 31 * s + 6 * Math.sin(TAU * 7 * s))); return (q(x, 900 + 3600 * u) * 0.9 + (x - h(x)) * 0.14) * crinkle * Math.sin(Math.min(1, u) * Math.PI) ** 1.3; }, 0.42, 0.15, 0.16); const s2 = lp(900); add(t + 0.55, 0.1, (s) => s2(noise()) * Math.exp(-s * 55), 0.5, -0.2, 0.2); };
const shutter = (t, g = 1) => [0, 0.075].forEach((d, i) => { const q = bp(i ? 2100 : 3600, 2); add(t + d, 0.05, (s) => q(noise()) * Math.exp(-s * 150), 0.34 * g, i ? 0.2 : -0.2, 0.14); });
const pop = (t, f, g = 1) => { let p = 0; add(t, 0.16, (s) => { p += (TAU * f * (1 + 1.4 * Math.exp(-s * 55))) / SR; return Math.sin(p) * Math.min(1, s * 600) * Math.exp(-s * 26); }, 0.2 * g, 0, 0.3); };
const rise = (t, d, g) => { const q = bp(300, 1.4); add(t, d, (s) => { const u = s / d; return q(noise(), 300 + 3800 * u * u) * u ** 1.6 * out(u, 1, 0.12); }, g, 0, 0.3); };
const sizzle = (t0, t1, g = 1) => { for (let k = 0; k < (t1 - t0) * 70; k++) { const t = t0 + rnd() * (t1 - t0), q = bp(2200 + rnd() * 5000, 2.2), e = Math.sin(((t - t0) / (t1 - t0)) * Math.PI); add(t, 0.004 + rnd() * 0.014, (s) => q(noise()) * Math.exp(-s * 300), 0.11 * g * e * (0.2 + rnd() ** 3 * 1.5), noise() * 0.7, 0.06); } const h = lp(4500), d = t1 - t0; add(t0, d, (s) => { const x = noise(); return (x - h(x)) * Math.sin((s / d) * Math.PI); }, 0.03 * g, 0, 0.1); };
const bell = (t, m, g = 1, pan = 0.2) => { const f = hz(m); add(t, 1.6, (s) => (Math.sin(TAU * f * s) + 0.55 * Math.sin(TAU * f * 2.76 * s) * Math.exp(-s * 6) + 0.25 * Math.sin(TAU * f * 5.4 * s) * Math.exp(-s * 14)) * Math.min(1, s * 900) * Math.exp(-s * 3.4), 0.1 * g, pan, 0.55); };

/* ---------- the score: one chord a bar (four beats of 0.6 s) ---------- */
const BARS = [[48, [64, 67, 71, 74]], [45, [64, 67, 69, 72]], [50, [65, 69, 72, 76]], [43, [65, 71, 74, 76]], [45, [64, 67, 69, 72]], [48, [64, 67, 71, 74]]];
BARS.forEach(([root, chord], b) => {
  const t = b * 4 * BEAT, full = t >= T.turns[0] - 0.1 && t < 14;
  keys(t, chord, 1.7, b === 5 ? 1.25 : 1); keys(t + 2.5 * BEAT, chord, 0.7, 0.55, 0.008);
  bass(t, root, 0.9, 1); bass(t + 1.5 * BEAT, root + 7, 0.4, 0.7); bass(t + 2 * BEAT, root + 12, 0.7, 0.8); bass(t + 3.5 * BEAT, root + 7, 0.3, 0.55);
  for (let i = 0; i < 8; i++) if (t + (i * BEAT) / 2 < 14.3) shaker(t + (i * BEAT) / 2 + (i % 2 ? 0.03 : 0), i % 2 ? 1 : 0.55); // a little swing
  for (const k of [1, 3]) if (t + k * BEAT < 14.3) (full ? brush : rim)(t + k * BEAT, full ? 1 : 0.8);
  if (t >= T.lift - 0.7) for (const k of [0, 2, 2.5]) if (t + k * BEAT < 14.3) kick(t + k * BEAT, k === 2.5 ? 0.5 : 0.9);
});

// the cover: a pickup under the headline, then the dish rises and sizzles
[[0.02, 76], [0.17, 79], [T.hook + 0.32, 84]].forEach(([t, m], i) => marimba(t, m, 1.2 - i * 0.1, -0.2 + i * 0.2));
pop(T.hook, 520, 0.8); pop(T.swash, 780, 0.6);
rise(T.lift - 0.45, 0.6, 0.32); kick(T.lift + 0.15, 1.5); bell(T.lift + 0.18, 88, 0.55); sizzle(T.lift, T.drop + 0.35, 1);
for (const t of T.turns) page(t);
// one shutter and one note for every taste
T.words.forEach((t, i) => { shutter(t - 0.12); kick(t, 1.2); marimba(t, [76, 79, 84][i], 1.4); marimba(t + 0.02, [64, 67, 72][i], 0.9, -0.2); });
[0, 1, 2, 3, 4].forEach((i) => { const t = T.labels + i * T.step + 0.26; pop(t, 430 * 2 ** ([0, 2, 4, 7, 9][i] / 12), 1.1); marimba(t, [72, 74, 76, 79, 81][i], 0.6, -0.3 + i * 0.15); });
// the order page: the name lands, the price rings up, the last chord
kick(T.name - 0.2, 1.3); keys(T.name - 0.2, [60, 67, 71, 76], 1.2, 1.1);
rise(T.price - 0.5, 0.5, 0.2); bell(T.price + 0.04, 91, 1.4, -0.15); bell(T.price + 0.14, 96, 1.2, 0.25); kick(T.price, 1.2); sizzle(T.price, DUR - 0.2, 0.55);
[72, 76, 79, 84].forEach((m, i) => marimba(T.cta + i * 0.11, m, 1.1, -0.3 + i * 0.2));
keys(14.4, [48, 64, 67, 71, 74], 0.6, 1.3, 0.012); bass(14.4, 36, 0.6, 1.2); kick(14.4, 1.2);

// a small room, a gentle limiter, then loudness for phones
const comb = (len, fb) => { const b = new Float32Array(len); let i = 0, d = 0; return (x) => { const y = b[i]; d = y * 0.55 + d * 0.45; b[i] = x + d * fb; i = (i + 1) % len; return y; }; };
const cl = [1116, 1188, 1277, 1356].map((n) => comb(n, 0.78)), cr = [1139, 1211, 1300, 1379].map((n) => comb(n, 0.78));
let env = 0, peak = 0;
for (let i = 0; i < N; i++) { const x = wet[i] * 0.3; for (const c of cl) L[i] += c(x) * 0.4; for (const c of cr) R[i] += c(x) * 0.4; const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = m > env ? env + (m - env) * 0.02 : env * 0.99988; const g = env > 0.45 ? (0.45 / env) ** 0.55 : 1; L[i] = Math.tanh(L[i] * g * 1.2); R[i] = Math.tanh(R[i] * g * 1.2); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + N * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, i / (0.01 * SR), (N - i) / (0.3 * SR)) * (0.9 / peak); buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4); }
const file = process.argv[2] ?? "majalah.wav", raw = file + ".raw.wav"; fs.writeFileSync(raw, buf);
const heard = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr, lufs = Number([...heard.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1]);
const gain = Number.isFinite(lufs) ? -13.7 - lufs : 0;
const done = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.72:level=false:attack=3:release=60,aresample=${SR}`, "-c:a", "pcm_s16le", file], { stdio: "inherit" });
if (done.status) fs.copyFileSync(raw, file);
fs.rmSync(raw, { force: true });
