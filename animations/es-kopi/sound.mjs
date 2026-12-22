// A hot room, ice, a pour, and an original lo-fi tune, synthesised from scratch. Same clock as scene.js: 96 BPM, 6 bars.
import fs from "node:fs";
const SR = 44100, BAR = 2.5, B = BAR / 4, S = B / 4, DUR = 15, N = Math.ceil(DUR * SR), mk = () => new Float32Array(N);
const L = mk(), R = mk(), wet = mk(), mL = mk(), mR = mk(), mW = mk(); let out = [L, R, wet];
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = Math.PI * 2, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), music = (f) => { out = [mL, mR, mW]; f(); out = [L, R, wet]; };
function add(t, dur, fn, g = 1, pan = 0, send = 0.12) {
  const a = Math.round(t * SR), n = Math.round(dur * SR), l = g * Math.cos(((pan + 1) * Math.PI) / 4) * 1.3, r = g * Math.sin(((pan + 1) * Math.PI) / 4) * 1.3, [o, p, w] = out;
  for (let i = 0; i < n; i++) { const k = a + i; if (k < 0 || k >= N) continue; const v = fn(i / SR, i); o[k] += v * l; p[k] += v * r; w[k] += v * g * send; }
}
const lp = (fc) => { let y = 0; return (x, f = fc) => (y += (1 - Math.exp((-TAU * f) / SR)) * (x - y)); };
const bp = (f0, q) => { let a = 0, b = 0; return (x, f = f0) => { const w = 2 * Math.sin((Math.PI * Math.min(f, 9000)) / SR); a += w * b; const h = x - a - b / q; b += w * h; return b; }; };
const sweep = (t, d, f0, f1, g, shape = (u) => Math.sin(u * Math.PI) ** 1.5, q0 = 1.6, send = 0.15) => { const q = bp(f0, q0); add(t, d, (s) => q(rnd(), f0 * (f1 / f0) ** (s / d)) * shape(s / d), g, 0, send); };
const boom = (t, g = 1, f = 38) => { let p = 0; add(t, 0.8, (s) => { p += (TAU * (f + 80 * Math.exp(-s * 16))) / SR; return Math.tanh(Math.sin(p) * 2) * Math.exp(-s * 5); }, 0.55 * g, 0, 0.12); };
// struck ice: a bright, slightly out-of-tune cluster with a dry click
const clink = (t, m, g = 1, pan = 0, d = 9) => { const f = hz(m), q = bp(5200, 1.5); add(t, 0.8, (s) => (Math.sin(TAU * f * s) + 0.55 * Math.sin(TAU * f * 2.756 * s + 1) * Math.exp(-s * 14) + 0.3 * Math.sin(TAU * f * 5.404 * s) * Math.exp(-s * 34)) * Math.exp(-s * d) + q(rnd()) * 1.6 * Math.exp(-s * 160), 0.15 * g, pan, 0.4); };
const crack = (t, g = 1) => { for (let k = 0; k < 26; k++) { const o = Math.abs(rnd()) ** 2.2 * 0.38, q = bp(1800 + Math.abs(rnd()) * 5200, 2.2), a = 0.25 + Math.abs(rnd()); add(t + o, 0.06, (s) => q(rnd()) * Math.exp(-s * 90), 0.62 * g * a, rnd() * 0.8, 0.22); } };
const plip = (t, g = 1, f = 700, pan = 0) => { let p = 0; add(t, 0.14, (s) => { p += (TAU * f * (1 + 7 * s)) / SR; return Math.sin(p) * Math.exp(-s * 34) * Math.min(1, s * 600); }, 0.3 * g, pan, 0.35); };
const tock = (t, g = 1, f = 520, pan = 0) => { const q = bp(f * 3.2, 1.4); add(t, 0.12, (s) => Math.sin(TAU * f * s * (1 - s * 1.2)) * Math.exp(-s * 46) + q(rnd()) * 0.7 * Math.exp(-s * 95), 0.34 * g, pan, 0.18); };
const ting = (t, g = 1, f = 2350, pan = 0.2) => add(t, 1.2, (s) => (Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 2.01 * s) * Math.exp(-s * 8) + 0.3 * Math.sin(TAU * f * 3.02 * s) * Math.exp(-s * 18)) * Math.exp(-s * 4.6), 0.11 * g, pan, 0.55);

/* ---------- the hot room ---------- */
{ const a = lp(420), b = lp(380), q = bp(4700, 9), q2 = bp(5400, 11), end = 2.5; add(0, end, (s) => { const e = Math.min(1, s * 8) * Math.min(1, (end - s) * 30), blade = 0.72 + 0.28 * Math.sin(TAU * (6.4 - s * 0.9) * s); return (a(rnd()) * 1.5 * blade + b(Math.sin(TAU * 98 * s) + 0.5 * Math.sin(TAU * 196 * s)) * 0.10 + (q(rnd()) + q2(rnd())) * 0.13 * (0.55 + 0.45 * Math.sin(TAU * 23 * s)) * (0.5 + 0.5 * Math.sin(TAU * 0.45 * s + 0.6))) * e; }, 0.62, 0, 0.1); }
[[0.08, 1], [0.46, 0.93], [0.9, 0.85], [1.44, 0.74], [2.08, 0.6]].forEach(([t, r], i) => { tock(t, 0.95, (i % 2 ? 860 : 1080) * r, i % 2 ? 0.15 : -0.15); });
// letters plop in, then droop
for (let i = 0; i < 8; i++) tock(1.27 + i * 0.045, 0.55, 210 + i * 14, -0.4 + i * 0.1); { let p = 0; add(1.72, 0.62, (s) => { p += (TAU * (250 - 170 * (s / 0.62) ** 1.3 + 5 * Math.sin(TAU * 5.5 * s))) / SR; return (Math.sin(p) + 0.3 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p)) * Math.sin((s / 0.62) * Math.PI) ** 0.6; }, 0.2, 0, 0.25); }

/* ---------- the block arrives ---------- */
{ let p = 0; add(2.1, 0.4, (s) => { p += (TAU * (1500 - 2500 * s)) / SR; return Math.sin(p) * (s / 0.4) ** 1.4; }, 0.12, 0, 0.2); } sweep(2.16, 0.34, 700, 3200, 0.5, (u) => u ** 2.4);
boom(2.5, 1.35); crack(2.5, 1.25); sweep(2.5, 0.9, 5200, 900, 0.7, (u) => Math.exp(-u * 5)); for (let k = 0; k < 9; k++) clink(2.53 + Math.abs(rnd()) * 0.5, 84 + Math.floor(Math.abs(rnd()) * 19), 0.4, rnd() * 0.8);
sweep(3.12, 0.32, 900, 2600, 0.4, (u) => u ** 2); crack(3.4375, 1); boom(3.4375, 0.55, 52); for (let k = 0; k < 12; k++) clink(3.45 + Math.abs(rnd()) * 0.42, 86 + Math.floor(Math.abs(rnd()) * 17), 0.32, rnd() * 0.9); tock(3.75, 1.15, 300); tock(3.83, 0.5, 340); tock(4.0, 0.25, 360);
// cubes in the cup, tuned to the chord
[[4.375, 88], [4.6875, 91], [5, 95], [5.3125, 88], [5.46875, 93], [5.625, 98], [5.78, 91], [5.9375, 95], [6.09, 100]].forEach(([t, m], i) => { clink(t, m, 1.55, -0.35 + (i % 3) * 0.3, 10); tock(t, 0.4, 420 + i * 30, 0.1); }); boom(4.375, 0.4, 60); boom(5, 0.4, 60);

/* ---------- pour, under the surface, back out ---------- */
{ const q = bp(700, 1.6), q2 = bp(2600, 1), a = 6.05, d = 2.4; add(a, d, (s) => { const u = s / d, e = Math.min(1, s * 7) * Math.min(1, (d - s) * 7), gl = 0.75 + 0.25 * Math.sin(TAU * (9 + 5 * u) * s + 2 * Math.sin(TAU * 2.3 * s)); return (q(rnd(), 420 + 900 * u * u) * 1.5 * gl + q2(rnd()) * 0.34 * (1 - u * 0.5)) * e; }, 0.42, 0, 0.12); for (let k = 0; k < 24; k++) plip(6.3 + k * 0.085 + rnd() * 0.02, 0.35 + 0.3 * Math.abs(rnd()), 420 + k * 16 + rnd() * 90, rnd() * 0.5); }
sweep(8.05, 0.42, 2400, 260, 0.7, (u) => u ** 1.2); boom(8.42, 0.7, 34); for (let k = 0; k < 16; k++) plip(8.45 + k * 0.16 + rnd() * 0.05, 0.28 + 0.2 * Math.abs(rnd()), 240 + Math.abs(rnd()) * 420, rnd() * 0.8);
{ const a = lp(260); add(8.42, 2.83, (s) => a(rnd()) * Math.min(1, s * 6) * Math.min(1, (2.83 - s) * 20), 0.9, 0, 0.05); } sweep(8.62, 0.8, 300, 900, 0.5, (u) => Math.sin(u * Math.PI)); [76, 79, 83, 88].forEach((m, i) => clink(9.36 + i * 0.15625, m, 0.6, -0.4 + i * 0.27, 4));
sweep(10.35, 0.9, 260, 5200, 0.5, (u) => u ** 2.2); boom(11.25, 1); sweep(11.25, 0.5, 4200, 700, 0.75, (u) => Math.exp(-u * 4)); { const h = lp(3200), a = 11.34; add(a, 1.15, (s) => { const x = rnd(); return (x - h(x)) * Math.min(1, s * 30) * Math.exp(-s * 2.9); }, 0.34, 0.1, 0.25); }
for (let i = 0; i < 9; i++) clink(11.69 + i * 0.055, [83, 86, 88, 90, 91, 91, 93, 95, 95][i], 0.42, -0.5 + i * 0.12, 11);
for (let i = 0; i < 7; i++) clink(12.52 + i * 0.045, 79 + [0, 4, 7, 9, 12, 14, 16][i], 0.4, -0.5 + i * 0.15, 12); for (let i = 0; i < 8; i++) tock(12.92 + i * 0.03, 0.4, 330 + i * 24, -0.3 + i * 0.08); ting(13.125, 1.5, 2093); ting(13.14, 0.8, 3136, -0.2);
{ const q = bp(900, 2.4), q2 = bp(2400, 2), a = 13.36, d = 0.36; add(a, d, (s) => { const u = s / d, g = 0.5 + 0.5 * Math.sin(TAU * (26 + 16 * u) * s); return (q(rnd(), 700 + 1500 * u) * 1.4 + q2(rnd(), 1900 + 1800 * u) * 0.6) * g * Math.sin(u * Math.PI) ** 0.5; }, 0.5, -0.1, 0.1); } tock(13.76, 0.9, 260); plip(13.8, 0.8, 620); ting(14.375, 1.3, 2637);

/* ---------- lo-fi band on its own bus, so it can go under water ---------- */
const at = (b, s = 0) => b * BAR + s * S + (s % 2 === 1 ? 0.024 : 0); // a little swing
const keys = (t, m, d, g = 1, pan = 0) => { const f = hz(m), dt = rnd() * 0.0015; add(t, d + 0.3, (s) => { const w = 1 + dt + 0.0011 * Math.sin(TAU * 4.6 * s), e = Math.min(1, s * 220) * Math.exp(-s * 1.5) * Math.min(1, Math.max(0, d + 0.3 - s) * 5); return (Math.sin(TAU * f * w * s + 0.9 * Math.exp(-s * 5) * Math.sin(TAU * f * 2 * s)) + 0.10 * Math.sin(TAU * f * 7 * s) * Math.exp(-s * 24)) * e * (0.86 + 0.14 * Math.sin(TAU * 4.8 * s)); }, 0.135 * g, pan, 0.3); };
const bass = (t, m, d, g = 1) => { let p = 0; const f = lp(420); add(t, d, (s) => { p += hz(m) / SR; return f(Math.sin(TAU * p) + 0.35 * Math.sin(TAU * 2 * p) + 0.2 * (((p % 1) * 2) - 1)) * Math.min(1, s * 120) * Math.min(1, (d - s) * 40) * Math.exp(-s * 0.9); }, 0.46 * g, 0, 0.02); };
const kick = (t, g = 1) => { let p = 0; add(t, 0.3, (s) => { p += (TAU * (48 + 74 * Math.exp(-s * 34))) / SR; return Math.tanh(Math.sin(p) * 1.5) * Math.exp(-s * 12); }, 0.56 * g, 0, 0.03); };
const snare = (t, g = 1) => { const q = bp(1500, 0.8), l = lp(4200); add(t, 0.22, (s) => l(q(rnd()) * 1.0 + Math.sin(TAU * 185 * s) * 0.42 * Math.exp(-s * 12)) * Math.exp(-s * 17), 0.46 * g, 0.05, 0.28); };
const hat = (t, g = 1, d = 60) => { let y = 0; const l = lp(8200); add(t, 0.1, (s) => { const x = rnd(), o = x - y; y = x; return l(o) * Math.exp(-s * d); }, 0.10 * g, -0.25, 0.05); };
const pluck = (t, m, g = 1, pan = 0.25) => { const f = hz(m); add(t, 0.9, (s) => (Math.sin(TAU * f * s) + 0.45 * Math.sin(TAU * f * 3.98 * s) * Math.exp(-s * 26) + 0.18 * Math.sin(TAU * f * 2 * s)) * Math.exp(-s * 5.5) * Math.min(1, s * 500), 0.15 * g, pan, 0.38); };
music(() => {
  const C = { F: [41, 57, 60, 64, 67], E: [40, 55, 59, 62, 66], A: [45, 55, 61, 64, 71], D: [38, 57, 60, 64, 65], G: [43, 57, 59, 65, 64], C: [36, 55, 59, 62, 64] };
  const chord = (t, c, d, g = 1) => C[c].slice(1).forEach((m, i) => keys(t + i * 0.012, m, d, g, -0.3 + i * 0.2));
  // bar 1 hits with the ice; 2-3 groove; 3b-4a drift under the surface; 4b drops; 5 resolves
  chord(2.5, "F", 1.15); chord(at(1, 8), "E", 1.1, 0.9); chord(at(2), "F", 1.15); chord(at(2, 8), "A", 1.1); chord(at(3), "D", 1.0); chord(at(3, 8), "G", 1.3, 1.1); chord(at(4), "F", 1.15, 1.1); chord(at(4, 8), "G", 1.15); chord(at(5), "C", 1.15, 1.05); chord(at(5, 8), "C", 0.8, 0.8); chord(at(5, 12), "C", 0.62, 1);
  [[1, "F"], [1.5, "E"], [2, "F"], [2.5, "A"], [3, "D"], [3.5, "G"], [4, "F"], [4.5, "G"], [5, "C"]].forEach(([b, c]) => { const r = C[c][0], t = b * BAR; bass(t, r, S * 3, 1); bass(t + S * 3.1, r + 12, S * 1.2, 0.55); bass(t + S * 5, r + 7, S * 2.4, 0.8); }); bass(at(5, 8), 36, S * 3, 1); bass(at(5, 12), 36, 0.6, 1);
  for (let b = 1; b < 6; b++) { const calm = b === 1; for (const h of [0, 8]) { const t = (s) => at(b, h + s); if (b === 3 && h === 8) { kick(t(0), 0.8); kick(t(6), 0.6); continue; } if (b === 4 && h === 0) { kick(t(0), 0.7); kick(t(4), 0.5); continue; } if (b === 5 && h === 8) { kick(t(0)); snare(t(4), 0.5); kick(t(4), 1.1); continue; } kick(t(0), 1.05); kick(t(calm && !h ? 6 : 3), 0.6); if (!(calm && !h)) snare(t(4)); for (let s = 0; s < 8; s++) if (!(calm && !h)) hat(t(s), s % 2 ? 0.55 : 1, s === 6 ? 24 : 62); } }
  [[2, 3, 88], [2, 6, 86], [2, 7, 84], [2, 11, 85], [2, 14, 81], [3, 2, 84], [3, 3, 86], [3, 6, 81], [3, 10, 83], [3, 14, 86], [4, 2, 88], [4, 5, 91], [4, 8, 95], [4, 11, 93], [4, 13, 91], [4, 14, 88], [5, 0, 91], [5, 3, 88], [5, 6, 86], [5, 10, 83], [5, 12, 84]].forEach(([b, s, m], i) => pluck(at(b, s), m - 12, 0.95, i % 2 ? 0.35 : -0.2));
  for (let k = 0; k < 170; k++) { const t = 2.5 + ((rnd() + 1) / 2) * 12.2, q = bp(2800, 1.2); add(t, 0.01, (s) => q(rnd()) * Math.exp(-s * 500), 0.12 * Math.abs(rnd()), rnd() * 0.7, 0); } // dust on the record
});
{ // slow motion and the dive close a filter over the band
  const cut = (t) => (t < 2.62 ? 9000 : t < 3.3 ? 700 : t < 3.44 ? 700 + (t - 3.3) * 40000 : t < 8.1 ? 9000 : t < 8.42 ? 9000 * (0.055 ** ((t - 8.1) / 0.32)) : t < 10.2 ? 495 : t < 11.25 ? 495 * 12 ** ((t - 10.2) / 1.05) : 11000), f = [lp(1), lp(1), lp(1), lp(1), lp(1)]; for (let i = 0; i < N; i++) { const t = i / SR, c = cut(t), g = (t > 2.62 && t < 3.4 ? 1.1 : t > 8.42 && t < 11.25 ? 1.45 : 1) * 0.96; L[i] += f[1](f[0](mL[i], c), c) * g; R[i] += f[3](f[2](mR[i], c), c) * g; wet[i] += f[4](mW[i], c) * g; }
}

// small room, bus compression, soft clip
const rv = (len, fb) => { const b = new Float32Array(len); let i = 0, d = 0; return (x) => { const y = b[i]; d = y * 0.65 + d * 0.35; b[i] = x + d * fb; i = (i + 1) % len; return y; }; };
const cl = [1557, 1617, 1491, 1422].map((n) => rv(n, 0.8)), cr = [1580, 1640, 1514, 1445].map((n) => rv(n, 0.8));
let env = 0, peak = 0;
for (let i = 0; i < N; i++) { const x = wet[i] * 0.3; for (const c of cl) L[i] += c(x) * 0.5; for (const c of cr) R[i] += c(x) * 0.5; const m = Math.max(Math.abs(L[i]), Math.abs(R[i])); env = m > env ? env + (m - env) * 0.02 : env * 0.99985; const g = env > 0.5 ? (0.5 / env) ** 0.6 : 1; L[i] = Math.tanh(L[i] * g * 1.12); R[i] = Math.tanh(R[i] * g * 1.12); peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
void clamp; const buf = Buffer.alloc(44 + N * 4); buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { const f = Math.min(1, (N - i) / (0.04 * SR)) * (0.78 / peak); buf.writeInt16LE(Math.round(L[i] * f * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * f * 32767), 46 + i * 4); }
fs.writeFileSync(process.argv[2] ?? "promo.wav", buf);
