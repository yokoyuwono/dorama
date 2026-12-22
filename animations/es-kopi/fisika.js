// Ice cubes tumbling into the cup: a tiny fixed-step simulation, run once at start so any frame can be looked up.
import { clamp } from "../util.js";
export function simulate({ wall, level, drops, dur, r = 0.165, rate = 240, keep = 2 }) {
  const n = drops.length, dt = 1 / rate, N = Math.ceil(dur * rate), P = drops.map((d) => [d.x, 3.6, d.z]), V = drops.map(() => [0, -3.5, 0]), W = drops.map((d, i) => [Math.sin(i * 7) * 5, Math.sin(i * 3) * 4, Math.cos(i * 5) * 5]), Q = drops.map((_, i) => norm([Math.sin(i * 2.1), Math.cos(i * 1.3), Math.sin(i + 1), 0.6]));
  const out = new Float32Array(Math.ceil(N / keep) * n * 7), G = 15;
  function norm(q) { const l = Math.hypot(...q); return q.map((v) => v / l); }
  for (let s = 0; s < N; s++) {
    const t = s * dt, L = level(t);
    for (let i = 0; i < n; i++) {
      if (t < drops[i].t) continue; const p = P[i], v = V[i], old = [...p], sub = clamp((L - (p[1] - r)) / (2 * r)), wet = 1 - 5 * sub * dt;
      v[1] += (sub * 1.13 - 1) * G * dt; if (sub > 0) { v[0] += Math.sin(t * 2.3 + i * 2) * 0.35 * dt; v[2] += Math.cos(t * 1.9 + i) * 0.35 * dt; } for (let k = 0; k < 3; k++) { v[k] *= wet; p[k] += v[k] * dt; W[i][k] *= 1 - (0.6 + 4 * sub) * dt; }
      for (let it = 0; it < 3; it++) {
        const hit = (nx, ny, nz, d) => { p[0] += nx * d; p[1] += ny * d; p[2] += nz * d; const f = 0.05; W[i][0] += (ny * v[2] - nz * v[1]) * f / r; W[i][1] += (nz * v[0] - nx * v[2]) * f / r; W[i][2] += (nx * v[1] - ny * v[0]) * f / r; for (let k = 0; k < 3; k++) W[i][k] *= 0.93; };
        if (p[1] < r * 0.85 + 0.03) hit(0, 1, 0, r * 0.85 + 0.03 - p[1]);
        const h = Math.hypot(p[0], p[2]), lim = wall(p[1]) - r * 0.95; if (h > lim && p[1] < 1.75) hit(-p[0] / h, 0.08, -p[2] / h, h - lim);
        for (let j = 0; j < n; j++) { if (j === i || t < drops[j].t) continue; const q = P[j], d = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], l = Math.hypot(...d) || 1e-3; if (l < 2 * r) { const c = (2 * r - l) / 2; for (let k = 0; k < 3; k++) q[k] -= (d[k] / l) * c; hit(d[0] / l, d[1] / l, d[2] / l, c); } }
      }
      for (let k = 0; k < 3; k++) { const nv = (p[k] - old[k]) / dt; v[k] = v[k] * nv < 0 ? nv * 0.3 : Math.abs(nv) < Math.abs(v[k]) + 0.4 ? nv : v[k]; v[k] = clamp(v[k], -8, 3); }
      const w = W[i], a = Q[i], h2 = dt / 2; Q[i] = norm([a[0] + h2 * (w[0] * a[3] + w[1] * a[2] - w[2] * a[1]), a[1] + h2 * (w[1] * a[3] + w[2] * a[0] - w[0] * a[2]), a[2] + h2 * (w[2] * a[3] + w[0] * a[1] - w[1] * a[0]), a[3] - h2 * (w[0] * a[0] + w[1] * a[1] + w[2] * a[2])]);
    }
    if (s % keep === 0) for (let i = 0; i < n; i++) out.set([...P[i], ...Q[i]], ((s / keep) * n + i) * 7);
  }
  return (t, i) => { const s = clamp(Math.floor((t * rate) / keep), 0, Math.ceil(N / keep) - 1), o = (s * n + i) * 7; return t < drops[i].t ? null : out.subarray(o, o + 7); };
}
