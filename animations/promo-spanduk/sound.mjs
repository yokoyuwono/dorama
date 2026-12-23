// Original koplo-flavoured backing track + effects, synthesised from scratch. Same clock as scene.js: 144 BPM, 9 bars.
import fs from "node:fs";
const SR = 44100, BAR = (60 / 144) * 4, B = BAR / 4, S = B / 4, DUR = BAR * 9, N = Math.ceil(DUR * SR);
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
const kick = (t, g = 1) => { let p = 0; add(t, 0.3, (s) => { p += (TAU * (48 + 115 * Math.exp(-s * 34))) / SR; return Math.tanh(Math.sin(p) * 1.8) * Math.exp(-s * 11); }, 0.62 * g, 0, 0.02); };
const dung = (t, g = 1, m = 45) => { let p = 0; add(t, 0.42, (s) => { p += (TAU * hz(m) * (1 + 0.55 * Math.exp(-s * 26) - 0.12 * Math.min(1, s * 5))) / SR; return (Math.sin(p) + 0.28 * Math.sin(p * 2.01)) * Math.exp(-s * 9); }, 0.42 * g, -0.2, 0.16); };
const tak = (t, g = 1, f = 1150) => { const q = bp(f, 5); add(t, 0.11, (s) => (q(rnd()) * 0.8 + Math.sin(TAU * f * 0.55 * s) * 0.5) * Math.exp(-s * 48), 0.55 * g, 0.22, 0.2); };
const tung = (t, g = 1, f = 410) => add(t, 0.2, (s) => (Math.sin(TAU * f * s * (1 + 0.02 * Math.exp(-s * 40))) + 0.45 * Math.sin(TAU * f * 1.52 * s) * Math.exp(-s * 30)) * Math.exp(-s * 21), 0.28 * g, 0.12, 0.2);
const clap = (t, g = 1) => { const q = bp(1500, 1.4); add(t, 0.2, (s) => q(rnd()) * (Math.exp(-s * 24) + (s < 0.03 ? Math.exp(-((s * 1000) % 10) * 0.5) : 0)), 0.5 * g, 0.05, 0.3); };
const hat = (t, g = 1, d = 60) => { let y = 0; add(t, 0.16, (s) => { const x = rnd(), o = x - y; y = x; return o * Math.exp(-s * d); }, 0.1 * g, -0.35, 0.05); };
// tuned
const bass = (t, m, d, g = 1) => { const f = lp(700); let p = 0; add(t, d, (s) => { p += hz(m) / SR; const e = Math.min(1, s * 200) * Math.min(1, (d - s) * 60); return f(((p % 1) * 2 - 1) * 0.6 + Math.sin(TAU * p), 260 + 1100 * Math.exp(-s * 14)) * e; }, 0.36 * g, 0, 0.02); };
const organ = (t, ms, d, g = 1) => ms.forEach((m, i) => add(t, d + 0.05, (s) => { const f = hz(m) * TAU * s, e = Math.min(1, s * 250) * (s > d ? Math.max(0, 1 - (s - d) * 20) : 1); return (Math.sin(f) + 0.5 * Math.sin(2 * f) + 0.35 * Math.sin(3 * f) + 0.2 * Math.sin(4 * f)) * e; }, 0.055 * g, i * 0.35 - 0.35, 0.25));
// bamboo flute with a scooped attack and a dangdut "cengkok" turn
const suling = (t, m, d, g = 1, turn = 0) => { let p = 0; const n = bp(hz(m) * 2, 3); add(t, d + 0.08, (s) => { const c = turn && s > d * 0.55 ? Math.sin((s - d * 0.55) * TAU * 9) * 1.1 : 0, v = s > 0.16 ? Math.sin(TAU * 5.8 * s) * 0.28 : 0, f = hz(m + c + v - 1.3 * Math.exp(-s * 42)); p += (TAU * f) / SR; const e = Math.min(1, s * 60) * (s > d ? Math.max(0, 1 - (s - d) * 13) : 1); return (Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p) + n(rnd()) * 0.18) * e; }, 0.2 * g, 0.12, 0.42); };
const pluck = (t, m, g = 1) => add(t, 0.35, (s) => { const f = hz(m) * TAU * s; return (Math.sin(f + 2.2 * Math.exp(-s * 18) * Math.sin(f * 2)) * Math.exp(-s * 13)); }, 0.24 * g, -0.1, 0.3);
const bell = (t, m, g = 1, pan = 0) => add(t, 1.1, (s) => { const f = hz(m) * TAU * s; return (Math.sin(f) + 0.5 * Math.sin(f * 2.76) * Math.exp(-s * 9) + 0.25 * Math.sin(f * 5.4) * Math.exp(-s * 20)) * Math.exp(-s * 5.5); }, 0.15 * g, pan, 0.4);
// effects
const sweep = (t, d, f0, f1, g, shape = (u) => Math.sin(u * Math.PI) ** 1.5, pan0 = -0.6, pan1 = 0.6) => { const q = bp(f0, 1.6); const a = Math.round(t * SR), n = Math.round(d * SR); for (let i = 0; i < n; i++) { const u = i / n, k = a + i, v = q(rnd(), f0 * (f1 / f0) ** u) * shape(u) * g, p = pan0 + (pan1 - pan0) * u; if (k >= 0 && k < N) { L[k] += v * (1 - p) * 0.7; R[k] += v * (1 + p) * 0.7; wet[k] += v * 0.15; } } };
const bristle = (t) => { const q = bp(2600, 0.9); add(t, 0.3, (s) => q(rnd()) * (0.55 + 0.45 * Math.sin(s * 520)) * Math.min(1, s * 60) * Math.exp(-s * 7), 1.0, 0, 0.12); };
const flap = (t, g = 1) => { const f = lp(900); add(t, 0.4, (s) => f(rnd()) * (Math.exp(-s * 26) + 0.55 * Math.exp(-(((s - 0.085) * 30) ** 2)) + 0.3 * Math.exp(-(((s - 0.17) * 30) ** 2))), 1.5 * g, 0, 0.12); };
const boom = (t, g = 1) => { let p = 0; add(t, 0.7, (s) => { p += (TAU * (38 + 70 * Math.exp(-s * 16))) / SR; return Math.tanh(Math.sin(p) * 2) * Math.exp(-s * 5.5); }, 0.5 * g, 0, 0.1); };

const at = (bar, step = 0) => bar * BAR + step * S;
// bars 0-1: sneaky set-up under the old price
[[0, 57], [3, 60], [6, 59], [8, 57]].forEach(([s, m]) => { pluck(at(0, s), m); pluck(at(0, s), m - 12, 0.7); });
for (let s = 0; s < 8; s += 2) hat(at(0, s), 0.7); tung(at(0, 4), 0.6); sweep(at(0, 5), 3 * S, 500, 2400, 0.35);
bristle(at(0, 8)); boom(at(0, 8.4), 0.75); tak(at(0, 8.4), 0.8);
[12, 13, 14, 15].forEach((s, i) => tung(at(0, s), 0.5 + i * 0.15, 330 + i * 45));
// the punchline: "ITU ... KEMARIN!"
dung(at(1, 0), 1.2, 48); clap(at(1, 0), 0.8); organ(at(1, 0), [57, 60, 64], S * 2, 1.1);
[4, 5, 6, 7].forEach((s, i) => (i % 2 ? tak : tung)(at(1, s), 0.9)); dung(at(1, 8), 1.2, 43); clap(at(1, 8), 0.8); organ(at(1, 8), [56, 59, 64], S * 2, 1.1);
[10, 11, 12, 12.67, 13.33].forEach((s, i) => tak(at(1, s), 0.6 + i * 0.12, 900 + i * 170)); sweep(at(1, 13.2), 3 * S, 350, 5200, 1.1, (u) => u ** 1.6, 0, 0);
// bars 2-8: full koplo groove
const chords = { 2: [45, [57, 60, 64]], 3: [41, [57, 60, 65]], 4: [43, [55, 59, 62]], 5: [40, [56, 59, 64]], 6: [45, [57, 60, 64]], 7: [41, [57, 60, 65]], 8: [40, [56, 59, 62]] };
for (let b = 2; b < 9; b++) {
  const [root, ch] = chords[b], last = b === 8, end = last ? 12 : 16;
  for (const s of [0, 4, 8, 12]) if (s < end) kick(at(b, s), s ? 0.85 : 1);
  for (const s of [4, 12]) if (s < end) clap(at(b, s), 0.62);
  for (let s = 0; s < end; s++) hat(at(b, s), s % 4 === 2 ? 1.5 : 0.6, s % 4 === 2 ? 26 : 70);
  // kendang: tak-tung chatter answered by the sliding "dut"
  "t.kt.tk.t.ktDkD.".split("").forEach((c, s) => { if (s >= end) return; const w = 1 + rnd() * 0.12; if (c === "t") tak(at(b, s), 0.62 * w, 1250); if (c === "k") tung(at(b, s), 0.8 * w); if (c === "D") dung(at(b, s), 1.0 * w, s > 13 ? 50 : 45); });
  dung(at(b, 3), 0.7, 43); if (!last) dung(at(b, 11), 0.8, 48);
  [[0, 0, 2.4], [3, 12, 1], [4, 7, 1.6], [6, 12, 1.6], [8, 0, 2.4], [11, 12, 1], [12, 7, 1.6], [14, 10, 1.6]].forEach(([s, iv, d]) => s < end && bass(at(b, s), root - 12 + iv + (root < 43 ? 0 : 0), d * S));
  for (const s of [2, 6, 10, 14]) if (s < end) organ(at(b, s), ch, S * 1.1);
}
// melody (step, note, length, turn)
const mel = { 2: [[0, 81, 3], [3, 79, 1], [4, 76, 2], [6, 79, 2], [8, 81, 3, 1], [12, 84, 2], [14, 81, 2]], 3: [[0, 77, 3], [3, 76, 1], [4, 77, 2], [6, 81, 2], [8, 84, 5, 1], [14, 81, 2]], 4: [[0, 83, 3], [3, 81, 1], [4, 79, 2], [6, 83, 2], [8, 86, 5, 1], [14, 83, 2]], 5: [[0, 80, 2], [2, 83, 2], [4, 88, 5, 1], [10, 86, 1], [11, 84, 1], [12, 83, 1], [13, 80, 1]], 6: [[0, 88, 4, 1], [6, 84, 2], [8, 81, 3], [11, 84, 1], [12, 88, 3, 1]], 7: [[0, 89, 3], [3, 88, 1], [4, 84, 2], [6, 81, 2], [8, 84, 2], [10, 86, 2], [12, 88, 3, 1]], 8: [[0, 86, 2], [2, 83, 2], [4, 80, 2], [6, 83, 1], [7, 86, 1], [8, 88, 1], [9, 86, 1], [10, 83, 1], [11, 80, 1]] };
for (const [b, ns] of Object.entries(mel)) for (const [s, m, d, k] of ns) suling(at(+b, s), m, d * S * 0.92, 1, k);
// drops: whoosh into the downbeat, cloth flap and boom on it
for (const [b, g] of [[2, 1], [3, 0.75], [4, 0.75], [5, 0.75], [6, 1.15], [7.5, 0.7]]) { if (b > 2) sweep(at(b) - 0.24, 0.26, 420, 3000, 0.8 * g, (u) => u ** 1.4, b % 2 ? -0.7 : 0.7, 0); flap(at(b) + 0.02, g); boom(at(b), 0.85 * g); }
// price digits land like coins; HEMAT stamp; basket sparkle
for (let i = 0; i < 8; i++) bell(at(6) + 0.1 + i * 0.055, [81, 84, 88, 91, 93, 96, 100, 105][i], 0.62, i / 5 - 0.7);
boom(at(6, 8), 0.7); clap(at(6, 8), 0.9); [88, 93, 100].forEach((m, i) => bell(at(7, 8) + 0.27 + i * 0.07, m, 0.6, 0.4));
// button ending: "teng!" and let it ring
kick(at(8, 12), 1.1); boom(at(8, 12), 0.9); clap(at(8, 12)); bass(at(8, 12), 33, S * 3); organ(at(8, 12), [57, 60, 64, 69], S * 2.2, 1.2); suling(at(8, 12), 93, S * 2, 0.9); bell(at(8, 12), 93, 0.9);

// small room, bus compression, soft clip
const rv = (len, fb) => { const b = new Float32Array(len); let i = 0, d = 0; return (x) => { const y = b[i]; d = y * 0.65 + d * 0.35; b[i] = x + d * fb; i = (i + 1) % len; return y; }; };
const cl = [1557, 1617, 1491, 1422].map((n) => rv(n, 0.76)), cr = [1580, 1640, 1514, 1445].map((n) => rv(n, 0.76));
let env = 0, peak = 0;
for (let i = 0; i < N; i++) { const x = wet[i] * 0.3; for (const c of cl) L[i] += c(x) * 0.5; for (const c of cr) R[i] += c(x) * 0.5; const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = m > env ? env + (m - env) * 0.02 : env * 0.99985; const g = env > 0.55 ? (0.55 / env) ** 0.55 : 1; L[i] = Math.tanh(L[i] * g * 1.15); R[i] = Math.tanh(R[i] * g * 1.15); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
const buf = Buffer.alloc(44 + N * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, (N - i) / (0.04 * SR)) * (0.7 / peak); buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4); }
fs.writeFileSync(process.argv[2] ?? "promo.wav", buf);
