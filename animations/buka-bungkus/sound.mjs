// An original Balinese-flavoured percussion score and its sound effects, synthesised from nothing.
// Same clock as the picture (waktu.mjs): 120 BPM, 30 s. node sound.mjs out.wav
import fs from "node:fs"; import { spawnSync } from "node:child_process";
import { DUR, T } from "./waktu.mjs";

const SR = 44100, N = Math.ceil(DUR * SR), TAU = Math.PI * 2;
const L = new Float32Array(N), R = new Float32Array(N), wet = new Float32Array(N);
let seed = 29; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, noise = () => rnd() * 2 - 1;
function add(t, dur, fn, g = 1, pan = 0, send = 0.14) {
  const a = Math.round(t * SR), n = Math.round(dur * SR), l = g * Math.cos(((pan + 1) * Math.PI) / 4) * 1.3, r = g * Math.sin(((pan + 1) * Math.PI) / 4) * 1.3;
  for (let i = 0; i < n; i++) { const k = a + i; if (k < 0 || k >= N) continue; const v = fn(i / SR); L[k] += v * l; R[k] += v * r; wet[k] += v * g * send; }
}
const lp = (fc) => { let y = 0; return (x, f = fc) => (y += (1 - Math.exp((-TAU * f) / SR)) * (x - y)); };
const bp = (f0, q) => { let a = 0, b = 0; return (x, f = f0) => { const w = 2 * Math.sin((Math.PI * Math.min(f, 9000)) / SR); a += w * b; const h = x - a - b / q; b += w * h; return b; }; };
const fadeOut = (s, d, r = 0.02) => Math.min(1, Math.max(0, d - s) / r);

/* ---------- instruments ---------- */
const SCALE = [0, 126, 268, 694, 808]; // cents: a pelog-like five-tone set
const note = (deg, oct = 0) => 277.18 * 2 ** ((SCALE[((deg % 5) + 5) % 5] + 1200 * (oct + Math.floor(deg / 5))) / 1200);
// struck bronze bar, played in a slightly detuned pair so it shimmers
const bar = (t, f, g = 1, pan = 0, decay = 6, d = 1.4) => { const q = bp(3600, 1.2); for (const [df, p] of [[0, -0.18], [5.5, 0.18]]) add(t, d, (s) => (Math.sin(TAU * (f + df) * s) + 0.34 * Math.sin(TAU * (f + df) * 2.76 * s + 1) * Math.exp(-s * 16) + 0.16 * Math.sin(TAU * f * 5.4 * s) * Math.exp(-s * 38)) * Math.exp(-s * decay) * Math.min(1, s * 500) * fadeOut(s, d) + q(noise()) * 0.5 * Math.exp(-s * 220), 0.085 * g, Math.max(-1, Math.min(1, pan + p)), 0.3); };
const jegog = (t, deg, g = 1) => { const f = note(deg, -1); add(t, 1.8, (s) => (Math.sin(TAU * f * s) + 0.7 * Math.sin(TAU * (f + 3.2) * s) + 0.2 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s * 5)) * Math.exp(-s * 1.9) * Math.min(1, s * 160) * fadeOut(s, 1.8, 0.2), 0.12 * g, 0, 0.18); };
const gong = (t, g = 1) => { const d = Math.min(6.5, DUR - t); add(t, d, (s) => { const e = Math.min(1, s * 60) * Math.exp(-s * 0.62); return (Math.sin(TAU * 61.5 * s) + 0.85 * Math.sin(TAU * 63.4 * s) + 0.42 * Math.sin(TAU * 124.6 * s + 1) * Math.exp(-s * 0.5) + 0.3 * Math.sin(TAU * 188 * s) * Math.exp(-s * 1.2) + 0.14 * Math.sin(TAU * 252.5 * s) * Math.exp(-s * 2) + 0.1 * Math.sin(TAU * 371 * s) * Math.exp(-s * 3.5)) * e * fadeOut(s, d, 0.3); }, 0.2 * g, 0, 0.35); };
const kempli = (t, g = 1) => add(t, 0.14, (s) => (Math.sin(TAU * 742 * s) + 0.5 * Math.sin(TAU * 1786 * s) * Math.exp(-s * 30)) * Math.exp(-s * 42) * Math.min(1, s * 900), 0.075 * g, 0.2, 0.15);
const dug = (t, g = 1) => { let p = 0; add(t, 0.45, (s) => { p += (TAU * (72 + 90 * Math.exp(-s * 28))) / SR; return Math.tanh(Math.sin(p) * 1.6) * Math.exp(-s * 9); }, 0.36 * g, -0.1, 0.1); };
const tak = (t, g = 1) => { const q = bp(1150, 1.3); add(t, 0.12, (s) => (q(noise()) * 1.3 + Math.sin(TAU * 318 * s) * 0.6 * Math.exp(-s * 20)) * Math.exp(-s * 48), 0.26 * g, 0.15, 0.18); };
const ceng = (t, g = 1, decay = 16, pan = 0) => { const f = Array.from({ length: 6 }, () => 3200 + rnd() * 5200), h = lp(5200); add(t, Math.min(1.6, 6 / decay + 0.1), (s) => { const x = noise(); let m = 0; for (const v of f) m += Math.sin(TAU * v * s); return ((x - h(x)) * 0.75 + m * 0.11) * Math.exp(-s * decay); }, 0.1 * g, pan, 0.32); };
const suling = (t, f, d, g = 1) => { const q = bp(f * 2, 3); let p = 0; add(t, d, (s) => { p += (TAU * f * (1 + (s > 0.16 ? 0.009 * Math.sin(TAU * 5.4 * s) * Math.min(1, (s - 0.16) * 4) : 0))) / SR; const e = Math.min(1, s * 14) * fadeOut(s, d, 0.14) * (0.86 + 0.14 * Math.sin(TAU * 2.6 * s)); return (Math.sin(p) + 0.16 * Math.sin(2 * p) + 0.05 * Math.sin(3 * p) + q(noise()) * 0.09) * e; }, 0.085 * g, -0.15, 0.45); };

/* ---------- effects ---------- */
const boom = (t, g = 1, f = 40) => { let p = 0; add(t, 0.9, (s) => { p += (TAU * (f + 90 * Math.exp(-s * 15))) / SR; return Math.tanh(Math.sin(p) * 2) * Math.exp(-s * 5); }, 0.3 * g, 0, 0.1); };
const whoosh = (t, d, f0, f1, g, shape = (u) => Math.sin(u * Math.PI) ** 1.5) => { const q = bp(f0, 1.5); add(t, d, (s) => q(noise(), f0 * (f1 / f0) ** (s / d)) * shape(s / d), g, 0, 0.18); };
const crackle = (t0, t1, rate, g, hi = 1) => { for (let k = 0; k < (t1 - t0) * rate; k++) { const t = t0 + rnd() * (t1 - t0), q = bp((1200 + rnd() * 4800) * hi, 2.4), a = 0.15 + rnd() ** 3 * 1.6; add(t, 0.004 + rnd() * 0.02, (s) => q(noise()) * Math.exp(-s * 260), 0.15 * g * a, noise() * 0.8, 0.1); } };
const embers = (t0, t1, g = 1) => { const a = lp(190), h = lp(2600), d = t1 - t0; add(t0, d, (s) => { const x = noise(), e = Math.min(1, s * 5) * fadeOut(s, d, 0.05); return (a(x) * 2.4 * (0.8 + 0.2 * Math.sin(TAU * 0.9 * s + Math.sin(TAU * 0.37 * s) * 3)) + (x - h(x)) * 0.05) * e; }, 0.12 * g, 0, 0.05); crackle(t0, t1, 16, g); };
const hiss = (t, d, g) => { const h = lp(3400); add(t, d, (s) => { const x = noise(); return (x - h(x)) * Math.min(1, s * 40) * Math.exp((-s * 3.2) / d) * fadeOut(s, d, 0.1); }, g, 0.1, 0.25); };
const tok = (t, g = 1, k = 1) => { const q = bp(2600, 2); add(t, 0.3, (s) => (Math.sin(TAU * 610 * k * s) * Math.exp(-s * 34) + 0.6 * Math.sin(TAU * 1480 * k * s) * Math.exp(-s * 48) + 0.3 * Math.sin(TAU * 3240 * k * s) * Math.exp(-s * 22) + q(noise()) * 0.8 * Math.exp(-s * 120)) * Math.min(1, s * 1200), 0.2 * g, 0, 0.22); };
const ting = (t, g = 1, f = 2350, pan = 0.2) => add(t, 1.3, (s) => (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s * 8) + 0.3 * Math.sin(TAU * f * 3.02 * s) * Math.exp(-s * 18)) * Math.exp(-s * 4.4) * Math.min(1, s * 900), 0.09 * g, pan, 0.55);

/* ---------- interlocking parts: two players, each takes every other sixteenth ---------- */
const PATTERNS = [[0, 2, 1, 3, 2, 4, 1, 3], [4, 2, 3, 1, 2, 0, 3, 1], [0, 1, 2, 4, 3, 4, 2, 1], [2, 4, 3, 5, 4, 6, 3, 5]];
const kotekan = (t0, t1, g = 1, oct = 1, pick = [0, 0, 1, 2]) => { for (let i = 0, t = t0; t < t1 - 1e-6; i++, t = t0 + i * 0.125) { const p = PATTERNS[pick[Math.floor(i / 8) % pick.length]][i % 8], gg = typeof g === "function" ? g(t) : g; bar(t, note(p, oct), gg * (i % 4 === 0 ? 1.25 : 0.85), i % 2 ? 0.5 : -0.5, 11, 0.5); } };
const drums = (t0, t1, g = 1) => { for (let i = 0, t = t0; t < t1 - 1e-6; i++, t = t0 + i * 0.125) { const k = i % 16; if ([0, 6, 8, 11].includes(k)) dug(t, g * (k === 0 ? 1.1 : 0.75)); if ([2, 4, 10, 12, 14].includes(k)) tak(t, g * (k % 4 === 0 ? 1 : 0.7)); if (k === 15) tak(t, g * 0.5); if (k % 4 === 0) kempli(t, g); if (k % 4 === 2) ceng(t, g * 0.35, 40, 0.3); } };

/* ---------- the score ---------- */
// 1. night: coals, a low hum, a lone flute
embers(0, T.tunnel, 1.15);
{ const f = note(0, -2); add(0, T.tunnel, (s) => (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 1.5 * s + Math.sin(TAU * 0.3 * s)) * 0.6) * Math.min(1, s / 1.2) * fadeOut(s, T.tunnel, 0.3), 0.1, 0, 0.1); }
jegog(0.02, 0, 1.2); bar(0.45, note(3, 0), 1.6, -0.2, 2.4, 2); bar(1.0, note(2, 0), 1.5, 0.2, 2.4, 2); jegog(2, 1, 1);
[[0.5, 3, 0.9], [1.4, 2, 0.45], [1.85, 1, 0.45], [2.3, 0, 1.15]].forEach(([t, d, len]) => suling(t, note(d, 1), len, 1.1));
// 2. into the leaf
whoosh(T.dive, 0.75, 250, 5200, 0.5, (u) => u ** 1.8 * fadeOut(u, 1, 0.1));
for (let i = 0; i < 9; i++) tak(T.dive + 0.55 * (1 - (1 - i / 9) ** 1.6), 0.3 + i * 0.07);
boom(T.tunnel, 1.1); gong(T.tunnel, 0.35); ceng(T.tunnel, 1.4, 7);
// 3. among the spices: the gamelan starts and builds
kotekan(T.tunnel, T.back - 0.5, (t) => 0.5 + 0.55 * Math.min(1, (t - T.tunnel) / 2.5), 1, [0, 0, 1, 2]);
drums(T.tunnel, T.back - 0.5, 0.8);
for (let t = T.tunnel, i = 0; t < T.back - 0.4; t += 1, i++) jegog(t, [0, 2, 1, 3, 0][i % 5], 0.9);
for (const t of T.seep) { boom(t, 0.85, 46); ceng(t, 1.2, 8); bar(t, note(0, 0), 2.2, 0, 3, 1.5); }
whoosh(T.back - 0.75, 0.75, 500, 3800, 0.34, (u) => u ** 2.2);
for (let i = 0; i < 10; i++) { const t = T.back - 0.5 + i * 0.047; dug(t, 0.45 + i * 0.05); tak(t + 0.023, 0.35 + i * 0.05); }
boom(T.back, 0.9);
// 4. everything stops: coals, a heartbeat, the string under strain
embers(T.back, T.open, 0.9);
dug(T.now, 0.9); ting(T.now, 0.5, note(3, 2), 0); jegog(T.now, 0, 0.8);
[9.75, 10.0, 10.2, 10.36].forEach((t, i) => dug(t, 0.45 + i * 0.1));
{ const q = bp(520, 5), d = T.snap - 9.7; add(9.7, d, (s) => { const u = s / d; return q(noise(), 380 + 700 * u * u) * (0.5 + 0.5 * Math.sign(Math.sin(TAU * (17 + 40 * u) * s))) * u ** 1.6; }, 0.2, -0.1, 0.12); }
tok(T.snap, 1.4, 1.7); { const h = lp(1800); add(T.snap, 0.09, (s) => { const x = noise(); return (x - h(x)) * Math.exp(-s * 55); }, 0.55, 0, 0.2); }
{ let p = 0; add(T.snap, 0.5, (s) => { p += (TAU * (196 - 90 * s)) / SR; return (Math.sin(p) + 0.5 * Math.sin(2.01 * p) + 0.3 * Math.sin(3.03 * p) * Math.exp(-s * 9)) * Math.exp(-s * 7); }, 0.2, 0.1, 0.25); }
whoosh(T.open - 0.34, 0.34, 700, 6500, 0.3, (u) => u ** 3);
// 5. the leaves open: gong, steam, the whole ensemble
gong(T.open, 1.25); boom(T.open, 1.3); ceng(T.open, 2.2, 3.5, -0.3); ceng(T.open + 0.02, 1.8, 4, 0.3); hiss(T.open, 1.8, 0.2);
[0, 1, 2, 3, 4, 5, 6, 7].forEach((i) => bar(T.open + 0.09 + i * 0.085, note(i, 1), 1.2, -0.6 + i * 0.17, 4, 1.2)); // one for each leaf
kotekan(T.open + 1, T.macro[0] - 0.12, 0.95, 1, [0, 1, 3, 0]); drums(T.open + 1, T.macro[0] - 0.25, 0.85);
for (let t = T.open + 1, i = 0; t < T.macro[0] - 0.1; t += 1, i++) jegog(t, [0, 3, 2, 1][i % 4]);
boom(T.title, 0.7, 48); ceng(T.title, 1.5, 6); bar(T.title, note(0, 0), 2, 0, 2.5, 1.8);
[[12, 3, 0.5], [12.5, 4, 0.25], [12.75, 3, 0.25], [13, 2, 0.5], [13.5, 3, 0.5], [14, 1, 0.25], [14.25, 2, 0.25], [14.5, 0, 0.5]].forEach(([t, d, len]) => suling(t, note(d, 1), len, 1.15));
// 6. close up: the band steps back so the food can sizzle
crackle(T.macro[0], T.pull, 120, 0.5, 1.5); { const h = lp(4200), d = T.pull - T.macro[0]; add(T.macro[0], d, (s) => { const x = noise(); return (x - h(x)) * (0.7 + 0.3 * Math.sin(TAU * 7.3 * s) * Math.sin(TAU * 1.7 * s)) * Math.min(1, s * 8) * fadeOut(s, d, 0.2); }, 0.05, -0.1, 0.1); }
T.macro.forEach((t, i) => { whoosh(t - 0.16, 0.24, 900, 4200, 0.3); boom(t + 0.12, 1, 44); ceng(t + 0.12, 1.1, 10, i % 2 ? 0.4 : -0.4); [0, 2, 3].forEach((d, k) => bar(t + 0.12 + k * 0.03, note(d + i, 1), 1.5, -0.3 + k * 0.3, 3.4, 1.3)); jegog(t + 0.12, i, 1.1); for (let k = 0; k < 3; k++) { dug(t + 0.5 + k * 0.375, 0.5); kempli(t + 0.62 + k * 0.375, 0.8); } });
whoosh(T.pull - 0.4, 0.9, 400, 2600, 0.3);
// 7. the side dishes land, one a beat apart, each a step higher
kotekan(T.pull, T.feast - 0.25, 0.55, 1, [2, 0, 2, 1]); drums(T.pull + 0.5, T.feast - 0.5, 0.7);
for (let t = T.pull + 0.5, i = 0; t < T.feast - 0.5; t += 1, i++) jegog(t, [0, 2, 1, 3, 4][i % 5], 0.8);
T.land.forEach((t, i) => { whoosh(t - 0.42, 0.42, 2600, 600, 0.22, (u) => u ** 1.5); tok(t, 1.35, 1 + i * 0.12); dug(t, 1.1); ceng(t, 0.7, 16); [i, i + 2].forEach((d, k) => bar(t + k * 0.06, note(d, 2), 1.5, k ? 0.35 : -0.35, 4.5, 1)); ting(t + 0.13, 0.55, 2100 + i * 260, 0.25); });
boom(T.land[3] + 0.14, 0.9); ceng(T.land[3] + 0.14, 2, 4.5);
for (let i = 0; i < 6; i++) { const t = T.feast - 0.28 + i * 0.047; dug(t, 0.4 + i * 0.08); tak(t + 0.023, 0.35 + i * 0.08); }
// 8. the feast, the price, the last gong
gong(T.feast, 1.1); boom(T.feast, 0.9); ceng(T.feast, 1.8, 4);
kotekan(T.feast, 29, (t) => (t < T.price ? 1 : 0.75), 1, [0, 1, 3, 2]); drums(T.feast, 28.75, 0.85);
for (let t = T.feast, i = 0; t < 28.9; t += 1, i++) jegog(t, [0, 3, 2, 1, 0][i % 5]);
[[24.5, 3, 0.75], [25.25, 4, 0.25], [25.5, 5, 0.5], [26, 3, 0.5], [26.5, 4, 0.75], [27.25, 3, 0.25], [27.5, 2, 0.5], [28, 3, 0.25], [28.25, 2, 0.25], [28.5, 1, 0.5], [29, 0, 0.95]].forEach(([t, d, len]) => suling(t, note(d, 1), len, 1.2));
ting(T.price + 0.42, 1.5, 2093, 0.2); ting(T.price + 0.55, 1.2, 3136, -0.2); tok(T.price + 0.3, 0.8, 0.8);
ting(T.cta, 1, 2637, 0); bar(T.cta, note(5, 1), 1.8, 0, 3, 1.4);
gong(29, 1); ceng(29, 1.6, 4); boom(29, 0.8); [0, 3, 5].forEach((d, k) => bar(29 + k * 0.02, note(d, 1), 1.8, -0.4 + k * 0.4, 2.6, 1));

// a stone courtyard around it, a gentle limiter, then loudness for phones
const comb = (len, fb) => { const b = new Float32Array(len); let i = 0, d = 0; return (x) => { const y = b[i]; d = y * 0.6 + d * 0.4; b[i] = x + d * fb; i = (i + 1) % len; return y; }; };
const cl = [1557, 1617, 1491, 1422].map((n) => comb(n, 0.82)), cr = [1580, 1640, 1514, 1445].map((n) => comb(n, 0.82));
let env = 0, peak = 0;
for (let i = 0; i < N; i++) { const x = wet[i] * 0.28; for (const c of cl) L[i] += c(x) * 0.5; for (const c of cr) R[i] += c(x) * 0.5; const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = m > env ? env + (m - env) * 0.02 : env * 0.99988; const g = env > 0.45 ? (0.45 / env) ** 0.55 : 1; L[i] = Math.tanh(L[i] * g * 1.2); R[i] = Math.tanh(R[i] * g * 1.2); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + N * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, i / (0.01 * SR), (N - i) / (0.35 * SR)) * (0.9 / peak); buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4); }
const out = process.argv[2] ?? "buka-bungkus.wav", raw = out + ".raw.wav"; fs.writeFileSync(raw, buf);
const heard = spawnSync("ffmpeg", ["-hide_banner", "-i", raw, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr, lufs = Number([...heard.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1)?.[1]);
const gain = Number.isFinite(lufs) ? -13.7 - lufs : 0;
const done = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", raw, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.72:level=false:attack=3:release=60,aresample=${SR}`, "-c:a", "pcm_s16le", out], { stdio: "inherit" });
if (done.status) fs.copyFileSync(raw, out);
fs.rmSync(raw, { force: true });
