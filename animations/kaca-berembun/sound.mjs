// Rain, wet glass and an original keroncong-flavoured tune, synthesised from scratch. Same clock as scene.js: 96 BPM, 6 bars.
import fs from "node:fs";
const SR = 44100, BAR = 2.5, B = BAR / 4, S = B / 4, DUR = 15, N = Math.ceil(DUR * SR);
const L = new Float32Array(N), R = new Float32Array(N), wet = new Float32Array(N);
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2;
function add(t, dur, fn, g = 1, pan = 0, send = 0.12) {
  const a = Math.round(t * SR), n = Math.round(dur * SR), l = g * Math.cos(((pan + 1) * Math.PI) / 4) * 1.3, r = g * Math.sin(((pan + 1) * Math.PI) / 4) * 1.3;
  for (let i = 0; i < n; i++) { const k = a + i; if (k < 0 || k >= N) continue; const v = fn(i / SR, i); L[k] += v * l; R[k] += v * r; wet[k] += v * g * send; }
}
const lp = (fc) => { let y = 0; return (x, f = fc) => (y += (1 - Math.exp((-TAU * f) / SR)) * (x - y)); };
const bp = (f0, q) => { let a = 0, b = 0; return (x, f = f0) => { const w = 2 * Math.sin((Math.PI * Math.min(f, 9000)) / SR); a += w * b; const h = x - a - b / q; b += w * h; return b; }; };
// drums
// tuned
const bass = (t, m, d, g = 1) => { const f = lp(700); let p = 0; add(t, d, (s) => { p += hz(m) / SR; const e = Math.min(1, s * 200) * Math.min(1, (d - s) * 60); return f(((p % 1) * 2 - 1) * 0.6 + Math.sin(TAU * p), 260 + 1100 * Math.exp(-s * 14)) * e; }, 0.36 * g, 0, 0.02); };
// bamboo flute with a scooped attack and a dangdut "cengkok" turn
const bell = (t, m, g = 1, pan = 0) => add(t, 1.1, (s) => { const f = hz(m) * TAU * s; return (Math.sin(f) + 0.5 * Math.sin(f * 2.76) * Math.exp(-s * 9) + 0.25 * Math.sin(f * 5.4) * Math.exp(-s * 20)) * Math.exp(-s * 5.5); }, 0.15 * g, pan, 0.4);
// effects
const sweep = (t, d, f0, f1, g, shape = (u) => Math.sin(u * Math.PI) ** 1.5, pan0 = -0.6, pan1 = 0.6) => { const q = bp(f0, 1.6); const a = Math.round(t * SR), n = Math.round(d * SR); for (let i = 0; i < n; i++) { const u = i / n, k = a + i, v = q(rnd(), f0 * (f1 / f0) ** u) * shape(u) * g, p = pan0 + (pan1 - pan0) * u; if (k >= 0 && k < N) { L[k] += v * (1 - p) * 0.7; R[k] += v * (1 + p) * 0.7; wet[k] += v * 0.15; } } };
const boom = (t, g = 1) => { let p = 0; add(t, 0.7, (s) => { p += (TAU * (38 + 70 * Math.exp(-s * 16))) / SR; return Math.tanh(Math.sin(p) * 2) * Math.exp(-s * 5.5); }, 0.5 * g, 0, 0.1); };

// ukulele-like plucked string (Karplus-Strong), the "cak-cuk" of keroncong
const uke = (t, m, g = 1, pan = 0, d = 0.9) => { const n = Math.round(SR / hz(m)), b = Float32Array.from({ length: n }, () => rnd()); for (let k = 0; k < 3; k++) for (let i = 1; i < n; i++) b[i] = (b[i] + b[i - 1]) / 2; let i = 0; add(t, d, (s) => { const j = (i + 1) % n, y = b[i]; b[i] = (b[i] + b[j]) * 0.4972; i = j; return y * Math.min(1, (d - s) * 30); }, 0.62 * g, pan, 0.25); };
const kick = (t, g = 1) => { let p = 0; add(t, 0.28, (s) => { p += (TAU * (46 + 80 * Math.exp(-s * 38))) / SR; return Math.sin(p) * Math.exp(-s * 13); }, 0.6 * g, 0, 0.03); };
const snare = (t, g = 1) => { const q = bp(1900, 0.9); add(t, 0.2, (s) => (q(rnd()) * 0.8 + Math.sin(TAU * 190 * s) * 0.35) * Math.exp(-s * 22), 0.34 * g, 0.08, 0.3); };
const shaker = (t, g = 1) => { let y = 0; add(t, 0.09, (s) => { const x = rnd(), o = x - y; y = x; return o * Math.min(1, s * 90) * Math.exp(-s * 46); }, 0.075 * g, -0.4, 0.06); };
// spoon on a china bowl, the soto seller's call
const ting = (t, g = 1, f = 2350, pan = 0.3) => add(t, 0.7, (s) => (Math.sin(TAU * f * s) + 0.6 * Math.sin(TAU * f * 1.83 * s) * Math.exp(-s * 12) + 0.35 * Math.sin(TAU * f * 2.71 * s) * Math.exp(-s * 26)) * Math.exp(-s * 10), 0.12 * g, pan, 0.45);
const whistle = (t, m, d, g = 1) => { let p = 0; const n = bp(hz(m) * 2, 4); add(t, d + 0.1, (s) => { const f = hz(m - 0.9 * Math.exp(-s * 38) + (s > 0.14 ? 0.22 * Math.sin(TAU * 5.4 * s) : 0)); p += (TAU * f) / SR; const e = Math.min(1, s * 45) * (s > d ? Math.max(0, 1 - (s - d) * 10) : 1); return (Math.sin(p) + 0.14 * Math.sin(2 * p) + n(rnd()) * 0.1) * e; }, 0.12 * g, 0.1, 0.5); };
const plip = (t, g = 1, f = 900) => { let p = 0; add(t, 0.16, (s) => { p += (TAU * f * (1 + 1.5 * s * 6)) / SR; return Math.sin(p) * Math.exp(-s * 34) * Math.min(1, s * 600); }, 0.34 * g, -0.12, 0.4); };
const buzz = (t, g = 1) => { const q = bp(3200, 1.1); add(t, 0.22, (s) => (q(rnd()) * 0.5 + Math.sign(Math.sin(TAU * 100 * s)) * 0.22) * (s < 0.05 || (s > 0.11 && s < 0.16) || s > 0.2 ? 1 : 0.06), 0.24 * g, 0, 0.15); };

// rain: loud on the pane, then further away once the camera is inside
{ const a = lp(2600), b = lp(2400), c = bp(520, 0.7), lvl = (t) => (t < 4.4 ? 0.5 : t < 5 ? 0.5 - (t - 4.4) * 0.67 : 0.1) * Math.min(1, 0.3 + t * 2.5); for (let i = 0; i < N; i++) { const t = i / SR, g = lvl(t), m = c(rnd()) * 0.5; L[i] += (a(rnd()) * 0.32 + m * 0.3) * g; R[i] += (b(rnd()) * 0.32 + m * 0.3) * g; } for (let k = 0; k < 210; k++) { const t = ((rnd() + 1) / 2) * 4.8; add(t, 0.035, (s) => Math.sin(TAU * (1700 + rnd() * 60 + (k % 9) * 260) * s) * Math.exp(-s * 190), 0.05 + 0.05 * Math.abs(rnd()), rnd(), 0.12); } }
// finger on wet glass, then the palm
for (let k = 0; k < 9; k++) { const t = 0.14 + k * 0.145, q = bp(1500 + (k % 3) * 260, 7); add(t, 0.11, (s) => q(rnd()) * Math.sin((s / 0.11) * Math.PI), 0.3, -0.2 + k * 0.05, 0.15); }
for (let k = 0; k < 7; k++) { const t = 2.94 + k * 0.095, q = bp(1650 + (k % 3) * 240, 7); add(t, 0.08, (s) => q(rnd()) * Math.sin((s / 0.08) * Math.PI), 0.28, -0.2 + k * 0.06, 0.15); }
for (const [t, d, f0, f1] of [[1.86, 0.34, 620, 1050], [2.24, 0.3, 980, 700], [2.58, 0.34, 640, 1180]]) { let p = 0; const q = bp(900, 1.2); add(t, d, (s) => { const u = s / d, f = f0 + (f1 - f0) * u + 26 * Math.sin(TAU * 31 * s); p += (TAU * f) / SR; return (Math.tanh(Math.sin(p) * 2.4) * 0.16 + q(rnd()) * 0.8) * Math.sin(u * Math.PI) ** 0.7; }, 0.34, f1 > f0 ? 0.2 : -0.2, 0.25); }

// 96 BPM. One soft uke on the hook, the band from 5.0 s (bar 2)
const at = (b, s = 0) => b * BAR + s * S, C = { G: [55, 59, 62, 67], Em: [52, 59, 64, 67], C: [48, 60, 64, 67], D: [50, 57, 62, 66], Am: [57, 60, 64, 69] };
[[1, 4, "Am"], [1, 8, "D"], [1, 12, "D"]].forEach(([b, s, c]) => C[c].forEach((m, i) => uke(at(b, s) + i * 0.022, m + 12, 0.5, -0.2 + i * 0.12, 1.2)));
[[1, 10], [1, 11], [1, 12]].forEach(([b, s], i) => ting(at(b, s), 0.5 + i * 0.15)); sweep(4.3, 0.72, 300, 3600, 0.75, (u) => u ** 1.8, 0, 0);
const song = [["G", "Em"], ["C", "D"], ["G", "Em"], ["Am", "D"]]; // bars 2-5; the last beat rings out
for (let b = 2; b < 6; b++) for (let h = 0; h < 2; h++) {
  const c = C[song[b - 2][h]], o = h * 8, stop = b === 4 && h === 1; // the lime moment: the band leaves room
  const root = c[0] > 54 ? c[0] - 12 : c[0]; bass(at(b, o), root - 12 < 33 ? root : root - 12, S * 3, 0.95); if (!stop) { bass(at(b, o + 4), (root - 12 < 33 ? root : root - 12) + 7, S * 1.6, 0.75); bass(at(b, o + 6), root - 12 < 33 ? root : root - 12, S * 1.6, 0.7); }
  // cak on the offbeats, cuk picking between them
  for (const s of [2, 6]) [1, 2, 3].forEach((k, i) => uke(at(b, o + s) + i * 0.011, c[k] + 12, 0.5, 0.45, 0.22));
  [0, 1, 3, 4, 5, 7].forEach((s, i) => uke(at(b, o + s), c[[1, 3, 2, 3, 1, 2][i]] + 12, 0.42, -0.45, 0.5));
  kick(at(b, o)); if (!stop) { kick(at(b, o + 5), 0.55); snare(at(b, o + 4)); } for (let s = 0; s < 8; s++) shaker(at(b, o + s), s % 4 === 2 ? 1.5 : 0.8);
  if (!stop) { ting(at(b, o + 3), 0.45, 2350); ting(at(b, o + 7), 0.35, 2780, 0.45); }
}
[[2, 0, 79, 3], [2, 3, 81, 1], [2, 4, 83, 3], [2, 8, 86, 2], [2, 10, 83, 1.6], [2, 12, 79, 3], [3, 0, 76, 2], [3, 2, 79, 2], [3, 4, 84, 3], [3, 8, 83, 1.6], [3, 10, 81, 1.6], [3, 12, 78, 3], [4, 0, 79, 2], [4, 2, 83, 2], [4, 4, 86, 3.4], [5, 0, 84, 2], [5, 2, 83, 1.6], [5, 4, 81, 2], [5, 6, 78, 1.6], [5, 8, 79, 7]].forEach(([b, s, m, d]) => whistle(at(b, s), m, d * S * 0.95));
// picture: sign switches on, camera moves, lime, board
buzz(5, 1); buzz(5.625, 0.9); boom(5, 0.8); ting(5, 1.1, 2100); ting(5.625, 1.1, 2500);
for (const t of [7.5, 8.75, 10]) { sweep(t - 0.2, 0.3, 420, 2600, 0.6, (u) => Math.sin(u * Math.PI) ** 1.4, t > 8 && t < 9 ? 0.6 : -0.6, t > 8 && t < 9 ? -0.6 : 0.6); buzz(t + 0.02, 0.5); ting(t, 1, 2200 + (t - 7.5) * 160); }
sweep(11.06, 0.34, 500, 2400, 0.6); for (const t of [11.67, 12.11]) { const q = bp(1300, 1.6); add(t - 0.12, 0.26, (s) => q(rnd(), 900 + 2600 * s) * (0.6 + 0.4 * Math.sin(s * 210)) * Math.sin((s / 0.26) * Math.PI), 0.75, -0.2, 0.2); }
for (let i = 0; i < 7; i++) plip(11.95 + i * 0.13, 0.95, [760, 980, 700, 1120, 860, 1240, 940][i]);
sweep(12.3, 0.24, 900, 260, 0.7); boom(12.55, 0.9); for (let k = 0; k < 9; k++) ting(12.5 + k * 0.045 + Math.abs(rnd()) * 0.02, 0.22, 3300 + rnd() * 900, rnd() * 0.6);
buzz(12.92, 0.8); [0, 0.13, 0.26, 0.62, 0.75, 0.88].forEach((d, i) => bell(13.12 + d, i % 2 ? 91 : 95, 0.85, 0.35)); [67, 71, 74, 79, 83].forEach((m, i) => uke(14.375 + i * 0.03, m, 0.6, -0.3 + i * 0.15, 0.62)); ting(14.375, 1.2, 2350);

// small room, bus compression, soft clip
const rv = (len, fb) => { const b = new Float32Array(len); let i = 0, d = 0; return (x) => { const y = b[i]; d = y * 0.65 + d * 0.35; b[i] = x + d * fb; i = (i + 1) % len; return y; }; };
const cl = [1557, 1617, 1491, 1422].map((n) => rv(n, 0.76)), cr = [1580, 1640, 1514, 1445].map((n) => rv(n, 0.76));
let env = 0, peak = 0;
for (let i = 0; i < N; i++) { const x = wet[i] * 0.3; for (const c of cl) L[i] += c(x) * 0.5; for (const c of cr) R[i] += c(x) * 0.5; const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = m > env ? env + (m - env) * 0.02 : env * 0.99985; const g = env > 0.55 ? (0.55 / env) ** 0.55 : 1; L[i] = Math.tanh(L[i] * g * 1.75); R[i] = Math.tanh(R[i] * g * 1.75); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + N * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, (N - i) / (0.04 * SR)) * (0.8 / peak); buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4); }
fs.writeFileSync(process.argv[2] ?? "promo.wav", buf);
