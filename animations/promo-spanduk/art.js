// Hand-painted "spanduk warung" look: lettering, brush strokes and small painted motifs, all canvas 2D.
export const C = { cream: "#fbf1da", pink: "#e3127a", green: "#0b9a4c", blue: "#1b46c9", orange: "#ff7a12", yellow: "#ffd21a", red: "#df1d1d", ink: "#1b1330", white: "#fffdf4" };
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const lerp = (a, b, t) => a + (b - a) * t;
export const outCubic = (t) => 1 - (1 - t) ** 3;
export const inCubic = (t) => t ** 3;
export const inOut = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
export const outBack = (t, s = 1.9) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2;
export const spring = (t, f = 3.2, d = 5) => (t <= 0 ? 0 : 1 - Math.exp(-d * t) * Math.cos(f * 2 * Math.PI * t));
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0), ((s ^ (s >>> 14)) >>> 0) / 4294967296);
}
export const rupiah = (n) => "Rp" + String(n).replace(/\B(?=(\d{3})+$)/g, ".");
const FONT = '"Titan One"';

export function fit(ctx, text, maxW, size) {
  ctx.font = `${size}px ${FONT}`;
  const w = ctx.measureText(text).width;
  return w > maxW ? (size * maxW) / w : size;
}

/** One line of sign-painter lettering. p(i) = paint progress of letter i (0..1); pop(i) = scale of letter i. */
export function lettering(ctx, text, x, y, size, o = {}) {
  const { fill = [C.yellow, C.orange], line = C.ink, gap = C.white, shade = C.ink, arch = 0, p = () => 1, pop = () => 1, depth = 0.085, seed = 1, track = 0.015 } = o;
  ctx.save();
  ctx.font = `${size}px ${FONT}`;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const chars = [...text];
  const ws = chars.map((c) => ctx.measureText(c).width + size * track);
  const total = ws.reduce((a, b) => a + b, 0);
  const r = rng(seed * 97 + text.length);
  let cx = x - total / 2;
  const L = chars.map((c, i) => {
    const mid = cx + ws[i] / 2;
    cx += ws[i];
    const u = (mid - x) / (total / 2 || 1);
    return { c, i, x: mid, y: y + arch * u * u + (r() - 0.5) * size * 0.03, a: arch * u * 0.0011 + (r() - 0.5) * 0.045, w: ws[i], u };
  });
  const at = (l, fn) => {
    ctx.save();
    ctx.translate(l.x, l.y - size * 0.36);
    ctx.rotate(l.a);
    const s = pop(l.i);
    ctx.scale(s, s);
    ctx.translate(0, size * 0.36);
    fn();
    ctx.restore();
  };
  // painted block shade, down-right
  for (const l of L) {
    const q = clamp((p(l.i) - 0.75) / 0.25);
    if (q <= 0 || l.c === " ") continue;
    at(l, () => {
      ctx.strokeStyle = ctx.fillStyle = shade;
      ctx.lineWidth = size * 0.115;
      const n = Math.max(1, Math.round((size * depth * q) / 3));
      for (let k = n; k >= 0; k--) ctx.strokeText(l.c, k * 2.1, k * 3);
    });
  }
  for (const l of L) {
    const q = p(l.i);
    if (q <= 0 || l.c === " ") continue;
    at(l, () => {
      // outline drawn first, like a sign painter
      const oq = clamp(q / 0.45);
      const len = size * 5.5;
      ctx.setLineDash(oq < 1 ? [len * oq, len] : []);
      ctx.strokeStyle = line;
      ctx.lineWidth = size * 0.115;
      ctx.strokeText(l.c, 0, 0);
      ctx.setLineDash([]);
      const fq = clamp((q - 0.35) / 0.5);
      if (fq <= 0) return;
      ctx.save();
      if (fq < 1) {
        ctx.beginPath();
        const h = size * 1.1, yy = -size * 0.85 + h * fq;
        ctx.moveTo(-size, -size);
        ctx.lineTo(size, -size);
        for (let k = 0; k <= 12; k++) ctx.lineTo(size - (2 * size * k) / 12, yy + Math.sin(k * 2.3 + l.i) * size * 0.045 + (k / 12) * size * 0.16);
        ctx.clip();
      }
      ctx.strokeStyle = gap;
      ctx.lineWidth = size * 0.042;
      ctx.strokeText(l.c, 0, 0);
      const g = ctx.createLinearGradient(0, -size * 0.74, 0, size * 0.04);
      g.addColorStop(0, fill[0]);
      g.addColorStop(0.42, fill[0]);
      g.addColorStop(0.78, fill[1]);
      g.addColorStop(1, fill[1]);
      ctx.fillStyle = g;
      ctx.fillText(l.c, 0, 0);
      ctx.restore();
    });
  }
  // glossy highlight strokes: the letter minus itself shifted down-right leaves a thin top-left sliver
  const done = L.filter((l) => p(l.i) >= 1 && l.c !== " ");
  if (done.length) {
    const hl = scratch(ctx.canvas.width, ctx.canvas.height);
    const h = hl.ctx;
    h.setTransform(ctx.getTransform());
    h.font = ctx.font; h.textAlign = "center"; h.textBaseline = "alphabetic"; h.lineJoin = "round";
    const each = (dx, dy) => done.forEach((l) => {
      h.save(); h.translate(l.x, l.y - size * 0.36); h.rotate(l.a); const s = pop(l.i); h.scale(s * 0.955, s * 0.955); h.translate(0, size * 0.36); h.fillText(l.c, dx, dy); h.restore();
    });
    h.fillStyle = "#fff";
    each(0, 0);
    h.globalCompositeOperation = "destination-out";
    each(size * 0.028, size * 0.034);
    h.globalCompositeOperation = "source-over";
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.78; ctx.drawImage(hl.canvas, 0, 0); ctx.restore();
  }
  ctx.restore();
  return total;
}
let _s;
function scratch(w, h) {
  if (!_s || _s.canvas.width !== w || _s.canvas.height !== h) {
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    _s = { canvas, ctx: canvas.getContext("2d") };
  }
  _s.ctx.setTransform(1, 0, 0, 1, 0, 0);
  _s.ctx.clearRect(0, 0, w, h);
  return _s;
}

/** Loaded-brush stroke from a to b with a bow, dry bristles at the end and a few drips. */
export function brush(ctx, ax, ay, bx, by, width, color, p, o = {}) {
  if (p <= 0) return;
  const { seed = 3, bow = 30, drip = 0 } = o;
  const r = rng(seed), N = 70, S = 46;
  const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1;
  ctx.save();
  ctx.strokeStyle = color; ctx.lineCap = "round"; ctx.lineJoin = "round";
  for (let i = 0; i < N; i++) {
    const v = (i / (N - 1)) * 2 - 1, start = r() * 0.035, end = 1 - r() * 0.05 - Math.abs(v) * 0.03, dry = 0.62 + r() * 0.42, wob = r() * 6;
    ctx.globalAlpha = 0.86 + r() * 0.14;
    ctx.lineWidth = (width / N) * (1.7 + r() * 1.5);
    ctx.beginPath();
    let pen = false;
    for (let k = 0; k <= S; k++) {
      const u = k / S;
      if (u < start || u > Math.min(p, end)) continue;
      if (u > dry && Math.sin(u * 60 + wob * 5 + i) > 0.15) { pen = false; continue; }
      const off = v * width * 0.5 * (0.9 + 0.12 * Math.sin(u * 5 + 1)) + Math.sin(u * 9 + wob) * 1.6, b = Math.sin(u * Math.PI) * bow;
      const X = lerp(ax, bx, u) + (nx / nl) * (off + b), Y = lerp(ay, by, u) + (ny / nl) * (off + b);
      pen ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y);
      pen = true;
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1; ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) {
    const u = 0.12 + i * 0.17 + r() * 0.05, len = (60 + r() * 130) * outCubic(clamp(drip * 1.2 - r() * 0.3)), w = 7 + r() * 8;
    const X = lerp(ax, bx, u) + (nx / nl) * bow, Y = lerp(ay, by, u) + width * 0.36;
    if (len > 4) { ctx.beginPath(); ctx.roundRect(X - w / 2, Y, w, len, w / 2); ctx.arc(X, Y + len, w * 0.75, 0, 7); ctx.fill(); }
  }
  ctx.restore();
}

const outline = (ctx, w = 9) => { ctx.strokeStyle = C.ink; ctx.lineWidth = w; ctx.lineJoin = ctx.lineCap = "round"; ctx.stroke(); };

/** Painted motifs, drawn centred in a box of about 200 px. */
export const motifs = {
  chip(ctx, seed = 1) {
    // thin fried cassava crisp: rippled rim, one curled edge, light showing through
    const r = rng(seed * 31), ph = r() * 6, N = 60, pt = (i, k = 1) => { const a = (i / N) * Math.PI * 2, q = 1 + 0.075 * Math.sin(a * 7 + ph) + 0.05 * Math.sin(a * 3 + ph * 2); return [Math.cos(a) * 98 * q * k, Math.sin(a) * 72 * q * k - Math.cos(a * 2) * 13 * k]; };
    const path = (k = 1) => { ctx.beginPath(); for (let i = 0; i < N; i++) ctx.lineTo(...pt(i, k)); ctx.closePath(); };
    path(); let g = ctx.createRadialGradient(-20, -14, 8, 0, 0, 104); g.addColorStop(0, "#fff3c4"); g.addColorStop(0.5, "#ffd873"); g.addColorStop(0.8, "#fbab35"); g.addColorStop(1, "#d96a10"); ctx.fillStyle = g; ctx.fill();
    ctx.save(); path(); ctx.clip();
    for (let i = 0; i < 9; i++) { const x = (r() - 0.5) * 140, y = (r() - 0.5) * 96, q = 7 + r() * 13; ctx.beginPath(); ctx.ellipse(x, y, q, q * 0.75, 0, 0, 7); ctx.fillStyle = "rgba(255,250,222,.6)"; ctx.fill(); ctx.strokeStyle = "rgba(205,110,20,.6)"; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.ellipse(x, y, q, q * 0.75, 0, 0.2, 2.6); ctx.stroke(); }
    for (let i = 0; i < 20; i++) { ctx.fillStyle = i % 4 ? "#d3200f" : "#2c8a3a"; ctx.save(); ctx.translate((r() - 0.5) * 165, (r() - 0.5) * 115); ctx.rotate(r() * 3); ctx.fillRect(-4, -2, 5 + r() * 7, 4.5); ctx.restore(); }
    ctx.restore();
    // curled rim
    ctx.beginPath(); for (let i = 2; i <= 24; i++) ctx.lineTo(...pt(i)); for (let i = 24; i >= 2; i--) ctx.lineTo(...pt(i, 1 - 0.24 * Math.sin(((i - 2) / 22) * Math.PI))); ctx.closePath(); g = ctx.createLinearGradient(0, 30, 0, 84); g.addColorStop(0, "#ffe9a0"); g.addColorStop(1, "#ef8d1d"); ctx.fillStyle = g; ctx.fill(); ctx.strokeStyle = "rgba(150,62,6,.75)"; ctx.lineWidth = 4; ctx.stroke();
    path(); outline(ctx, 8);
  },
  cabai(ctx) {
    const path = () => { ctx.beginPath(); ctx.moveTo(-58, -46); ctx.bezierCurveTo(-20, -82, 34, -40, 50, 12); ctx.bezierCurveTo(60, 48, 78, 66, 98, 72); ctx.bezierCurveTo(52, 96, 2, 64, -22, 34); ctx.bezierCurveTo(-46, 6, -76, -18, -58, -46); ctx.closePath(); };
    path(); const g = ctx.createLinearGradient(-50, -60, 50, 80); g.addColorStop(0, "#ff5a36"); g.addColorStop(0.5, "#e01717"); g.addColorStop(1, "#9c0716"); ctx.fillStyle = g; ctx.fill(); outline(ctx);
    ctx.strokeStyle = "rgba(255,240,225,.9)"; ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(-28, -42); ctx.quadraticCurveTo(16, -26, 32, 16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-72, -32); ctx.quadraticCurveTo(-66, -72, -30, -64); ctx.quadraticCurveTo(-46, -44, -72, -32); ctx.fillStyle = C.green; ctx.fill(); outline(ctx, 8);
    ctx.beginPath(); ctx.moveTo(-60, -60); ctx.quadraticCurveTo(-74, -84, -98, -82); ctx.strokeStyle = C.ink; ctx.lineWidth = 20; ctx.stroke(); ctx.strokeStyle = C.green; ctx.lineWidth = 8; ctx.stroke();
  },
  daun(ctx) {
    // lime leaf: two joined blades
    const blade = (y0, y1, w) => { ctx.beginPath(); ctx.moveTo(0, y0); ctx.bezierCurveTo(w, lerp(y0, y1, 0.15), w, lerp(y0, y1, 0.75), 0, y1); ctx.bezierCurveTo(-w, lerp(y0, y1, 0.75), -w, lerp(y0, y1, 0.15), 0, y0); ctx.closePath(); };
    ctx.save(); ctx.rotate(0.5);
    for (const [a, b, w] of [[98, 14, 50], [12, -100, 66]]) {
      blade(a, b, w); const g = ctx.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, "#8fe05a"); g.addColorStop(0.5, "#2fb04a"); g.addColorStop(0.52, "#138a40"); g.addColorStop(1, "#0a6a34"); ctx.fillStyle = g; ctx.fill(); outline(ctx, 8);
      ctx.strokeStyle = "rgba(235,255,205,.85)"; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(0, a - 8); ctx.lineTo(0, b + 10);
      for (let k = 1; k < 4; k++) { const y = lerp(a, b, k / 4.4); ctx.moveTo(0, y); ctx.lineTo(w * 0.5, y - 17); ctx.moveTo(0, y); ctx.lineTo(-w * 0.5, y - 17); } ctx.stroke();
    }
    ctx.restore();
  },
  pisang(ctx, seed = 1) {
    // long fried banana slice, slightly bowed, darker core and a few blisters
    const r = rng(seed * 53), bow = 18 + r() * 16, N = 48, pt = (i, k = 1) => { const a = (i / N) * Math.PI * 2, x = Math.cos(a) * 104, y = Math.sin(a) * 37 * (1 + 0.05 * Math.sin(a * 5 + seed)); return [x * (k < 1 ? 0.8 : 1), y * k - bow * (1 - (x / 104) ** 2) + bow * 0.5]; };
    const path = (k) => { ctx.beginPath(); for (let i = 0; i < N; i++) ctx.lineTo(...pt(i, k)); ctx.closePath(); };
    ctx.save(); ctx.rotate(-0.5); path(1); let g = ctx.createLinearGradient(0, -60, 0, 50); g.addColorStop(0, "#fff0a0"); g.addColorStop(0.45, "#ffcf3f"); g.addColorStop(1, "#e98a12"); ctx.fillStyle = g; ctx.fill();
    path(0.34); ctx.fillStyle = "rgba(196,104,18,.5)"; ctx.fill(); ctx.strokeStyle = "rgba(126,58,8,.75)"; ctx.lineWidth = 5; ctx.lineCap = "round"; ctx.beginPath(); for (let i = 0; i <= 20; i++) { const x = -70 + i * 7; ctx.lineTo(x, -bow * (1 - (x / 104) ** 2) + bow * 0.5 + Math.sin(i * 1.7 + seed) * 2.5); } ctx.stroke();
    for (let i = 0; i < 7; i++) { const x = (r() - 0.5) * 150, y = (r() > 0.5 ? 1 : -1) * (18 + r() * 5) - bow * (1 - (x / 104) ** 2) + bow * 0.5; ctx.fillStyle = "rgba(255,250,215,.75)"; ctx.beginPath(); ctx.ellipse(x, y, 6 + r() * 5, 3.5, 0, 0, 7); ctx.fill(); }
    path(1); outline(ctx, 8); ctx.restore();
  },
  biji(ctx) {
    ctx.save(); ctx.rotate(-0.5); ctx.beginPath(); ctx.ellipse(0, 0, 88, 60, 0, 0, 7); const g = ctx.createLinearGradient(-40, -60, 40, 60); g.addColorStop(0, "#b56a35"); g.addColorStop(0.5, "#7a3c17"); g.addColorStop(1, "#43200d"); ctx.fillStyle = g; ctx.fill(); outline(ctx);
    ctx.beginPath(); ctx.moveTo(-84, 4); ctx.bezierCurveTo(-30, -36, 26, 40, 84, -4); ctx.strokeStyle = "#2b1206"; ctx.lineWidth = 12; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-54, -26); ctx.quadraticCurveTo(-14, -46, 30, -38); ctx.strokeStyle = "rgba(255,225,190,.8)"; ctx.lineWidth = 9; ctx.stroke(); ctx.restore();
  },
  gula(ctx) {
    ctx.beginPath(); ctx.moveTo(-82, -20); ctx.lineTo(-62, 52); ctx.quadraticCurveTo(0, 84, 62, 52); ctx.lineTo(82, -20); ctx.closePath(); let g = ctx.createLinearGradient(-80, 0, 80, 0); g.addColorStop(0, "#c67a2b"); g.addColorStop(0.5, "#9b5315"); g.addColorStop(1, "#6b340b"); ctx.fillStyle = g; ctx.fill(); outline(ctx);
    ctx.beginPath(); ctx.ellipse(0, -20, 82, 32, 0, 0, 7); ctx.fillStyle = "#e09a48"; ctx.fill(); outline(ctx);
    ctx.beginPath(); ctx.ellipse(-22, -24, 30, 9, -0.1, 0, 7); ctx.fillStyle = "rgba(255,238,205,.8)"; ctx.fill();
  },
  susu(ctx) {
    ctx.beginPath(); ctx.moveTo(0, -96); ctx.bezierCurveTo(30, -44, 70, -8, 70, 34); ctx.bezierCurveTo(70, 104, -70, 104, -70, 34); ctx.bezierCurveTo(-70, -8, -30, -44, 0, -96); ctx.closePath(); const g = ctx.createLinearGradient(-60, -60, 60, 90); g.addColorStop(0, "#fffdf6"); g.addColorStop(0.55, "#fdeccb"); g.addColorStop(1, "#e2b378"); ctx.fillStyle = g; ctx.fill(); outline(ctx);
    ctx.beginPath(); ctx.moveTo(-42, 26); ctx.quadraticCurveTo(-42, 66, -10, 74); ctx.strokeStyle = "#fff"; ctx.lineWidth = 11; ctx.stroke();
  },
};
export function motif(ctx, name, x, y, s, a = 0, seed = 1) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s); motifs[name](ctx, seed); ctx.restore();
}
export function rays(ctx, x, y, n, colors, spin = 0, R = 2200) {
  for (let i = 0; i < n; i++) {
    ctx.beginPath(); ctx.moveTo(x, y); const a = spin + (i / n) * Math.PI * 2; ctx.arc(x, y, R, a, a + (Math.PI * 2) / n + 0.004); ctx.closePath(); ctx.fillStyle = colors[i % colors.length]; ctx.fill();
  }
}
export function burst(ctx, x, y, R, color, n = 16, rot = 0, k = 0.8) {
  const path = (dx, dy, s) => { ctx.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i / (n * 2)) * Math.PI * 2, q = (i % 2 ? k : 1) * R * s; ctx.lineTo(x + dx + Math.cos(a) * q, y + dy + Math.sin(a) * q); } ctx.closePath(); };
  path(9, 13, 1.02); ctx.fillStyle = C.ink; ctx.fill(); path(0, 0, 1); ctx.fillStyle = color; ctx.fill(); outline(ctx, 10);
}
export function basket(ctx, x, y, s, a = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(s, s);
  ctx.beginPath(); ctx.arc(0, -20, 78, Math.PI, 0); ctx.strokeStyle = C.ink; ctx.lineWidth = 32; ctx.stroke(); ctx.strokeStyle = "#ff9d0a"; ctx.lineWidth = 15; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-112, -16); ctx.lineTo(112, -16); ctx.lineTo(84, 96); ctx.quadraticCurveTo(0, 114, -84, 96); ctx.closePath(); const g = ctx.createLinearGradient(0, -20, 0, 100); g.addColorStop(0, "#ffe34d"); g.addColorStop(1, "#ffab00"); ctx.fillStyle = g; ctx.fill(); outline(ctx, 11);
  ctx.strokeStyle = C.ink; ctx.lineWidth = 9; for (const q of [-48, 0, 48]) { ctx.beginPath(); ctx.moveTo(q, 18); ctx.lineTo(q * 0.82, 74); ctx.stroke(); }
  ctx.beginPath(); ctx.roundRect(-124, -34, 248, 34, 14); ctx.fillStyle = "#ffd21a"; ctx.fill(); outline(ctx, 11);
  ctx.restore();
}

/** Front of a woven bamboo basket, filling a w x h canvas. */
export function besek(ctx, w, h) {
  const path = () => { ctx.beginPath(); ctx.moveTo(14, 34); ctx.lineTo(w - 14, 34); ctx.lineTo(w - 74, h - 16); ctx.quadraticCurveTo(w / 2, h - 4, 74, h - 16); ctx.closePath(); };
  ctx.save(); path(); ctx.clip(); ctx.fillStyle = "#a8641f"; ctx.fillRect(0, 0, w, h);
  const s = 46; for (let y = -1; y * s < h + s; y++) for (let x = -1; x * s < w + s; x++) { const over = (((x + y) % 2) + 2) % 2, X = x * s, Y = y * s + 30, g = over ? ctx.createLinearGradient(X, Y, X, Y + s) : ctx.createLinearGradient(X, Y, X + s, Y); g.addColorStop(0, "#c98a3a"); g.addColorStop(0.35, over ? "#ffdf96" : "#f6c66c"); g.addColorStop(1, "#b87427"); ctx.fillStyle = g; over ? ctx.fillRect(X - 5, Y + 4, s + 10, s - 8) : ctx.fillRect(X + 4, Y - 5, s - 8, s + 10); }
  const sh = ctx.createLinearGradient(0, 40, 0, h); sh.addColorStop(0, "rgba(60,20,0,.35)"); sh.addColorStop(0.25, "rgba(60,20,0,0)"); sh.addColorStop(1, "rgba(60,20,0,.35)"); ctx.fillStyle = sh; ctx.fillRect(0, 0, w, h); ctx.restore(); path(); outline(ctx, 12);
  ctx.beginPath(); ctx.roundRect(7, 8, w - 14, 58, 24); const g = ctx.createLinearGradient(0, 8, 0, 66); g.addColorStop(0, "#ffe6a6"); g.addColorStop(1, "#c98534"); ctx.fillStyle = g; ctx.fill(); outline(ctx, 12);
  ctx.strokeStyle = "rgba(120,62,12,.7)"; ctx.lineWidth = 7; for (let x = 40; x < w - 20; x += 52) { ctx.beginPath(); ctx.moveTo(x, 18); ctx.lineTo(x + 20, 56); ctx.stroke(); }
}
