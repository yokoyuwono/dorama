// Type on top of the picture: springy display letters, side-dish tags and the price card.
import { clamp, seg, spring, outCubic, smooth, rupiah, rng, canvas } from "../util.js";
import { T } from "./waktu.mjs";

const SHOW = '"Shrikhand"', BOLD = '"Gasoek"';

// one word, letter by letter; y is the baseline, size in pixels
export function word(x, text, cx, y, size, t, t0, { out = 1e9, font = SHOW, fill = ["#fffbe6", "#ffd24a", "#ff8a14"], edge = "#3a1503", deep = "#8a2f07", tilt = 0, max = 980, step = 0.032, stamp = false } = {}) {
  if (t < t0 || t > out + 0.3) return;
  x.save();
  x.font = `${size}px ${font}`;
  const k = Math.min(1, max / x.measureText(text).width), s = size * k; x.font = `${s}px ${font}`;
  const total = x.measureText(text).width, leave = smooth(seg(t, out, out + 0.28));
  x.translate(cx, y - leave * 60); x.rotate(tilt); x.globalAlpha = 1 - leave;
  if (stamp) { const p = seg(t, t0, t0 + 0.16), z = 1 + (1 - outCubic(p)) * 0.9; x.translate(0, -s * 0.35); x.scale(z, z); x.translate(0, s * 0.35); x.globalAlpha *= p; }
  let px = -total / 2;
  const glyphs = [...text].map((ch, i) => { const w = x.measureText(ch).width, g = { ch, i, w, x: px + w / 2 }; px = -total / 2 + x.measureText(text.slice(0, i + 1)).width; return g; });
  const g2 = x.createLinearGradient(0, -s * 0.82, 0, s * 0.16); g2.addColorStop(0.1, fill[0]); g2.addColorStop(0.55, fill[1]); g2.addColorStop(0.95, fill[2]);
  x.textAlign = "center"; x.textBaseline = "alphabetic"; x.lineJoin = "round";
  const each = (fn) => { for (const g of glyphs) { const p = stamp ? 1 : spring(t - t0 - g.i * step, 2.1, 7.5); if (p <= 0.001) continue; x.save(); x.translate(g.x, 0); x.translate(0, -s * 0.3 + (1 - Math.min(1, p)) * s * 0.55); x.rotate((1 - p) * (g.i % 2 ? 0.45 : -0.45)); x.scale(p, p); x.translate(0, s * 0.3); fn(g); x.restore(); } };
  // shadow, then a thick rim, then the sides of the letters, then the face
  each((g) => { x.shadowColor = "rgba(20,8,0,.55)"; x.shadowBlur = s * 0.22; x.shadowOffsetY = s * 0.16; x.strokeStyle = edge; x.lineWidth = s * 0.17; x.strokeText(g.ch, 0, s * 0.04); });
  each((g) => { x.strokeStyle = edge; x.lineWidth = s * 0.15; x.strokeText(g.ch, 0, s * 0.055); });
  each((g) => { x.fillStyle = deep; for (let d = Math.round(s * 0.055); d > 0; d -= 2) x.fillText(g.ch, 0, d); });
  each((g) => { x.strokeStyle = "#fff3c4"; x.lineWidth = s * 0.028; x.strokeText(g.ch, 0, 0); x.fillStyle = g2; x.fillText(g.ch, 0, 0); });
  x.restore();
}

function leafPlate(x, w, h) {
  const path = () => { x.beginPath(); x.moveTo(-w / 2, 0); x.bezierCurveTo(-w * 0.4, -h * 0.62, w * 0.28, -h * 0.66, w / 2, -h * 0.06); x.bezierCurveTo(w * 0.36, h * 0.6, -w * 0.3, h * 0.66, -w / 2, 0); x.closePath(); };
  x.save(); x.shadowColor = "rgba(10,14,0,.55)"; x.shadowBlur = 40; x.shadowOffsetY = 20;
  const g = x.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#35661c"); g.addColorStop(0.5, "#1f4712"); g.addColorStop(1, "#102a09"); x.fillStyle = g; path(); x.fill(); x.restore();
  x.save(); path(); x.clip();
  x.lineWidth = 2.5; for (let i = -14; i <= 14; i++) { x.strokeStyle = i % 2 ? "rgba(170,215,110,.16)" : "rgba(0,14,0,.28)"; for (const s of [-1, 1]) { x.beginPath(); x.moveTo(i * w * 0.042, 0); x.quadraticCurveTo(i * w * 0.042 + w * 0.05, s * h * 0.28, i * w * 0.042 + w * 0.13, s * h * 0.6); x.stroke(); } }
  x.strokeStyle = "rgba(196,228,130,.45)"; x.lineWidth = 6; x.beginPath(); x.moveTo(-w / 2, 0); x.quadraticCurveTo(0, -h * 0.03, w / 2, -h * 0.06); x.stroke(); x.restore();
  x.strokeStyle = "#e8c468"; x.lineWidth = 5; path(); x.stroke();
}

function tag(x, text, at, t, t0) {
  const p = spring(t - t0, 2, 8); if (p <= 0.001) return;
  x.save(); x.font = `56px ${BOLD}`; const w = x.measureText(text).width + 112;
  x.translate(clamp(at[0], w / 2 + 24, 1080 - w / 2 - 24), clamp(at[1], 90, 1830)); x.scale(p, p); x.rotate(-0.04 + (1 - p) * 0.3);
  leafPlate(x, w, 130);
  x.fillStyle = "#fff4d2"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, 0, 2); x.restore();
}

// out-of-focus rice leaves right in front of the lens: drawn once, blurred, then only swayed
let fringe = null;
function grassFringe() {
  const W = 1240, H = 330, sharp_ = canvas(W, H), r = rng(23);
  for (let i = 0; i < 120; i++) {
    const bx = r() * W, side = Math.abs(bx / W - 0.5) * 2, h = 60 + r() * 120 + side ** 2 * 130 * r(), lean = (r() - 0.5) * 150 + (bx < W / 2 ? 1 : -1) * 26, w = 7 + r() * 13;
    const g = sharp_.createLinearGradient(0, H, 0, H - h); g.addColorStop(0, "#1d3a06"); g.addColorStop(1, r() < 0.3 ? "#c6d650" : "#7fa62c");
    sharp_.fillStyle = g; sharp_.beginPath(); sharp_.moveTo(bx - w, H + 10); sharp_.quadraticCurveTo(bx + lean * 0.25 - w * 0.4, H - h * 0.65, bx + lean, H - h); sharp_.quadraticCurveTo(bx + lean * 0.3 + w * 0.6, H - h * 0.55, bx + w, H + 10); sharp_.fill();
  }
  const soft = canvas(W, H); soft.filter = "blur(7px)"; soft.drawImage(sharp_.canvas, 0, 0); return soft.canvas;
}

export function overlay(x, t, data, view) {
  if (t >= T.open) {
    fringe ??= grassFringe();
    const macro = smooth(seg(t, T.macro[0] - 0.2, T.macro[0])) * (1 - smooth(seg(t, T.pull, T.pull + 0.5))), rise = 1 - smooth(seg(t, T.open + 0.3, T.open + 1.4));
    x.save(); x.globalAlpha = 1 - macro; x.translate(540 + Math.sin(t * 1.3) * 14, 1920 + rise * 260 + macro * 120); x.transform(1, 0, Math.sin(t * 1.7) * 0.035, 1, 0, 0); x.drawImage(fringe, -620, -318); x.restore();
  }
  const shade = (y0, y1, a) => { if (a <= 0) return; const g = x.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, `rgba(14,8,0,${a})`); g.addColorStop(1, "rgba(14,8,0,0)"); x.fillStyle = g; x.fillRect(0, Math.min(y0, y1), 1080, Math.abs(y1 - y0)); };
  if (t < T.dive + 0.3) {
    data.hook.forEach((l, i) => word(x, l, 540, 420 + i * 150, i ? 130 : 108, t, 0.45 + i * 0.55, { out: T.dive - 0.1, fill: ["#fff8e2", "#ffc766", "#e8601a"], edge: "#160602" }));
  }
  if (t >= T.back && t < T.open) word(x, data.now, 540, 470, 150, t, T.now, { out: T.open - 0.12, step: 0.05 });
  if (t >= T.open && t < T.macro[0]) {
    shade(0, 720, 0.42 * smooth(seg(t, T.title, T.title + 0.4)));
    word(x, data.title[0], 540, 315, 190, t, T.title, { out: T.macro[0] - 0.3, tilt: -0.03 });
    word(x, data.title[1], 540, 510, 230, t, T.title + 0.28, { out: T.macro[0] - 0.25, tilt: -0.03 });
  }
  if (t >= T.macro[0] && t < T.pull) {
    const i = t < T.macro[1] ? 0 : t < T.macro[2] ? 1 : 2, t0 = T.macro[i];
    shade(1920, 1250, 0.5);
    word(x, data.taste[i], 540, 1640, 210, t, t0 + 0.12, { stamp: true, out: (T.macro[i + 1] ?? T.pull) - 0.14, tilt: i % 2 ? 0.045 : -0.045 });
  }
  if (view.tags && t < T.feast) view.tags.forEach(({ label, at }, k) => tag(x, label, at, t, T.land[k] + 0.12));
  if (data.full && t >= T.land[3] && t < T.feast + 0.3) { shade(0, 520, 0.4 * smooth(seg(t, T.land[3], T.land[3] + 0.2))); word(x, data.full, 540, 330, 200, t, T.land[3] + 0.14, { stamp: true, out: T.feast - 0.14, tilt: -0.05 }); }
  if (t >= T.feast && t < T.price + 0.3) {
    shade(0, 700, 0.45 * smooth(seg(t, T.feast, T.feast + 0.3)));
    word(x, data.feast[0], 540, 300, 170, t, T.feast + 0.05, { out: T.price - 0.25 });
    word(x, data.feast[1], 540, 480, 150, t, T.feast + 0.35, { out: T.price - 0.2 });
  }
  if (t >= T.price - 0.2) {
    shade(0, 640, 0.5 * smooth(seg(t, T.price - 0.2, T.price + 0.2)));
    word(x, data.name, 540, 340, 150, t, T.price, { max: 960 });
    const p = spring(t - T.price - 0.25, 1.6, 6.5);
    if (p > 0.001) {
      x.save(); x.translate(540, 1610 + (1 - p) * 500); x.rotate(-0.025 + Math.sin(t * 1.3) * 0.006); leafPlate(x, 1030, 420); x.restore();
      word(x, rupiah(data.price), 540, 1615, 150, t, T.price + 0.4, { max: 800 });
    }
    const q = spring(t - T.cta, 1.9, 7);
    if (q > 0.001) {
      const beat = 1 + Math.max(0, Math.sin((t - T.cta) * Math.PI * 2)) ** 8 * 0.045;
      x.save(); x.translate(540, 1716); x.scale(q * beat, q * beat);
      x.shadowColor = "rgba(30,8,0,.55)"; x.shadowBlur = 30; x.shadowOffsetY = 14;
      const g = x.createLinearGradient(0, -56, 0, 56); g.addColorStop(0, "#ff7a2a"); g.addColorStop(1, "#c9300c"); x.fillStyle = g; x.beginPath(); x.roundRect(-300, -56, 600, 112, 56); x.fill();
      x.shadowColor = "transparent"; x.strokeStyle = "#ffe2a0"; x.lineWidth = 5; x.stroke();
      x.fillStyle = "#fffaf0"; x.font = `48px ${BOLD}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(data.cta, 0, 4, 540); x.restore();
    }
  }
}
