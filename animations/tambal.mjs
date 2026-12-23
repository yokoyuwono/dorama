// Exemplar inpainting (multi-scale PatchMatch, after Barnes et al. 2009 and Wexler et al. 2007):
// fills the `hole` pixels of an RGB image using only patches that lie wholly inside `source`.
export function tambal(rgb, W, H, hole, source, { levels = 5, half = 3, seed = 7 } = {}) {
  let s = seed; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const size = 2 * half + 1;

  // pyramid: colour is averaged, a hole stays a hole, a source stays a source only if all four pixels were
  const pyr = [{ W, H, img: Float32Array.from(rgb), hole: Uint8Array.from(hole, (v) => (v > 127 ? 1 : 0)), src: Uint8Array.from(source, (v, i) => (v > 127 && !(hole[i] > 127) ? 1 : 0)) }];
  for (let l = 1; l < levels; l++) {
    const a = pyr[l - 1], w = a.W >> 1, h = a.H >> 1, img = new Float32Array(w * h * 3), ho = new Uint8Array(w * h), sr = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, q = [(2 * y) * a.W + 2 * x, (2 * y) * a.W + 2 * x + 1, (2 * y + 1) * a.W + 2 * x, (2 * y + 1) * a.W + 2 * x + 1];
      for (let c = 0; c < 3; c++) img[i * 3 + c] = (a.img[q[0] * 3 + c] + a.img[q[1] * 3 + c] + a.img[q[2] * 3 + c] + a.img[q[3] * 3 + c]) / 4;
      ho[i] = a.hole[q[0]] | a.hole[q[1]] | a.hole[q[2]] | a.hole[q[3]]; sr[i] = a.src[q[0]] & a.src[q[1]] & a.src[q[2]] & a.src[q[3]];
    }
    pyr.push({ W: w, H: h, img, hole: ho, src: sr });
  }
  // patch centres that may be copied from
  for (const L of pyr) {
    const { W: w, H: h, src } = L, sum = new Int32Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) { let row = 0; for (let x = 0; x < w; x++) { row += src[y * w + x]; sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row; } }
    const ok = new Uint8Array(w * h), list = [];
    for (let y = half; y < h - half; y++) for (let x = half; x < w - half; x++) {
      const n = sum[(y + half + 1) * (w + 1) + x + half + 1] - sum[(y - half) * (w + 1) + x + half + 1] - sum[(y + half + 1) * (w + 1) + x - half] + sum[(y - half) * (w + 1) + x - half];
      if (n === size * size) { ok[y * w + x] = 1; list.push(y * w + x); }
    }
    L.ok = ok; L.list = list;
    // every pixel whose patch touches the hole
    const near = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (L.hole[y * w + x]) for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < w && Y < h) near[Y * w + X] = 1; }
    L.near = near; L.targets = []; for (let i = 0; i < w * h; i++) if (near[i]) L.targets.push(i);
  }
  let top = pyr.length - 1; while (top > 0 && pyr[top].list.length < 24) top--;
  if (!pyr[top].list.length) throw new Error("Daerah contoh daun terlalu kecil untuk menambal foto.");

  let prev = null;
  for (let l = top; l >= 0; l--) {
    const { W: w, H: h, img, ok, list, targets, near, hole: ho } = pyr[l];
    const nnf = new Int32Array(w * h), dist = new Float32Array(w * h);
    const random = () => list[(rnd() * list.length) | 0];
    const d = (p, q, best) => {
      const px = p % w, py = (p / w) | 0; let sum = 0;
      for (let dy = -half; dy <= half; dy++) {
        const row = Math.min(h - 1, Math.max(0, py + dy)) * w, qrow = q + dy * w;
        for (let dx = -half; dx <= half; dx++) {
          const i = (row + Math.min(w - 1, Math.max(0, px + dx))) * 3, j = (qrow + dx) * 3, a = img[i] - img[j], b = img[i + 1] - img[j + 1], c = img[i + 2] - img[j + 2];
          sum += a * a + b * b + c * c;
        }
        if (sum >= best) return sum;
      }
      return sum;
    };
    const vote = (keep) => {
      let mean = 0; for (const p of targets) mean += dist[p]; mean = mean / targets.length + 1;
      const next = [];
      for (const x of targets) {
        if (!ho[x]) continue;
        const xx = x % w, xy = (x / w) | 0; let r = 0, g = 0, b = 0, sum = 0;
        for (let dy = -half; dy <= half; dy++) for (let dx = -half; dx <= half; dx++) {
          const X = xx - dx, Y = xy - dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
          const p = Y * w + X; if (!near[p]) continue;
          const j = (nnf[p] + dy * w + dx) * 3, k = Math.exp(-dist[p] / mean) + 1e-4;
          r += img[j] * k; g += img[j + 1] * k; b += img[j + 2] * k; sum += k;
        }
        const c = nnf[x] * 3; // the patch's own centre keeps the grain that averaging would smooth away
        next.push(x, (r / sum) * (1 - keep) + img[c] * keep, (g / sum) * (1 - keep) + img[c + 1] * keep, (b / sum) * (1 - keep) + img[c + 2] * keep);
      }
      for (let i = 0; i < next.length; i += 4) { const x = next[i] * 3; img[x] = next[i + 1]; img[x + 1] = next[i + 2]; img[x + 2] = next[i + 3]; }
    };

    if (!prev) {
      // coarsest level: a smooth first guess, random matches
      for (let n = 0; n < 200; n++) for (const x of targets) if (ho[x]) for (let c = 0; c < 3; c++) { const i = x * 3 + c; img[i] = (img[Math.max(0, x - 1) * 3 + c] + img[Math.min(w * h - 1, x + 1) * 3 + c] + img[Math.max(0, x - w) * 3 + c] + img[Math.min(w * h - 1, x + w) * 3 + c]) / 4; }
      for (const p of targets) nnf[p] = random();
    } else {
      for (const p of targets) {
        const x = p % w, y = (p / w) | 0, cq = prev.nnf[Math.min(prev.h - 1, y >> 1) * prev.w + Math.min(prev.w - 1, x >> 1)];
        let q = cq ? ((cq / prev.w) | 0) * 2 * w + (y & 1) * w + (cq % prev.w) * 2 + (x & 1) : 0;
        nnf[p] = ok[q] ? q : random(); dist[p] = 0;
      }
      vote(0.4);
    }

    const rounds = l === 0 ? 2 : l === 1 ? 3 : 6;
    for (let em = 0; em < rounds; em++) {
      for (const p of targets) dist[p] = d(p, nnf[p], Infinity);
      for (let it = 0; it < 2; it++) {
        const fwd = it % 2 === 0, step = fwd ? 1 : -1;
        for (let n = 0; n < targets.length; n++) {
          const p = targets[fwd ? n : targets.length - 1 - n];
          let best = nnf[p], bd = dist[p];
          const attempt = (q) => { if (q >= 0 && q < w * h && ok[q] && q !== best) { const v = d(p, q, bd); if (v < bd) { bd = v; best = q; } } };
          const a = p - step, b = p - step * w;
          if (a >= 0 && a < w * h && near[a]) attempt(nnf[a] + step);
          if (b >= 0 && b < w * h && near[b]) attempt(nnf[b] + step * w);
          for (let r = Math.max(w, h) >> 1; r >= 1; r >>= 1) { const bx = best % w, by = (best / w) | 0, X = bx + (((rnd() * 2 - 1) * r) | 0), Y = by + (((rnd() * 2 - 1) * r) | 0); if (X >= 0 && X < w && Y >= 0 && Y < h) attempt(Y * w + X); }
          nnf[p] = best; dist[p] = bd;
        }
      }
      vote(l === 0 && em === rounds - 1 ? 0.7 : 0.15);
    }
    prev = { nnf, w, h };
  }
  return pyr[0].img;
}
