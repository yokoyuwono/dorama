// The four pages of the magazine, drawn in 2D at 1080 x 1920. Each takes the time and redraws itself.
import { canvas, clamp, outCubic, rng, rupiah, seg, spring } from "../util.js";
import { T } from "./waktu.mjs";

export const THEMES = {
  cabai: { bg: "#a81f17", glow: "#d6412a", ink: "#fff3df", accent: "#ffc53d", paper: "#f4ecdd", text: "#1f1612" },
  daun: { bg: "#14432f", glow: "#2b7550", ink: "#fdf3dc", accent: "#ffc53d", paper: "#f2ecdc", text: "#13221a" },
  kopi: { bg: "#3b2317", glow: "#6c452b", ink: "#f9ebd9", accent: "#f2a65a", paper: "#f2e8da", text: "#2a1a10" },
  laut: { bg: "#123a55", glow: "#216089", ink: "#fdf1e0", accent: "#ffb257", paper: "#eef0ea", text: "#0f2030" },
};

const meta = (g, text, x, y, colour, align = "left", size = 27) => { g.font = `800 ${size}px InterX`; g.letterSpacing = "6px"; g.fillStyle = colour; g.textAlign = align; g.fillText(text.toUpperCase(), x, y); g.letterSpacing = "0px"; };
const rule = (g, y, colour, x0 = 70, x1 = 1010, h = 2) => { g.fillStyle = colour; g.fillRect(x0, y, x1 - x0, h); };
// shrink a line until it fits
const fitted = (g, text, font, size, max) => { g.font = font(size); const w = g.measureText(text).width; const s = w > max ? (size * max) / w : size; g.font = font(s); return s; };
const serif = (s) => `italic 400 ${s}px Instrument`, fat = (s) => `400 ${s}px Abril`;

// a hand-drawn underline that draws itself
function swash(g, x, y, w, p, colour, thick = 14) {
  if (p <= 0) return;
  g.strokeStyle = colour; g.lineCap = "round";
  for (let k = 0; k < 2; k++) {
    g.lineWidth = thick * (k ? 0.35 : 1); g.beginPath();
    for (let i = 0; i <= 40 * p; i++) { const u = i / 40, px = x + w * u, py = y + Math.sin(u * Math.PI) * -14 + Math.sin(u * 7 + k) * 3 + k * 20 - u * 6; i ? g.lineTo(px, py) : g.moveTo(px, py); }
    g.stroke();
  }
}

export function makePages({ data, man, photo, cut, soft }) {
  const th = THEMES[data.theme] ?? THEMES.cabai, [PW, PH] = man.size, [bx, by, bw, bh] = man.bbox, aspect = bw / bh;
  const grain = (() => { const g = canvas(256, 256), d = g.createImageData(256, 256), r = rng(5); for (let i = 0; i < d.data.length; i += 4) { const v = 90 + r() * 165; d.data.set([v, v, v, 255], i); } g.putImageData(d, 0, 0); return g.canvas; })();

  // the dish fitted into a box: centred on cx, hanging from `top`
  const fit = (maxW, maxH, cx, top) => { let w = maxW, h = w / aspect; if (h > maxH) (h = maxH), (w = h * aspect); return { x: cx - w / 2, y: top, w, h }; };
  const mid = (maxW, maxH, cx, cy) => { const r = fit(maxW, maxH, cx, 0); r.y = cy - r.h / 2; return r; };
  // the masthead is partly behind the dish; the dish starts low enough to leave its letters readable
  const BASE = 540, measure = canvas(8, 8);
  // the order page's name sets how much room is left for the dish below it
  // one line when it can stay large, so the dish gets the room
  let lines = [data.name.join(" ")], nameSize = fitted(measure, lines[0], fat, 210, 940);
  if (nameSize < 120) { lines = data.name; nameSize = 250; for (const line of lines) nameSize = Math.min(nameSize, fitted(measure, line, fat, 250, 940)); }
  const under = 190 + nameSize * (0.86 * lines.length + 0.3), low = fit(940, 1212 - under, 540, under); low.y += (1212 - under - low.h) / 2; // clear of the price
  const listed = !(data.callouts ?? []).length; // without call-out points the contents page lists words under the dish
  const food = { cover: fit(1080, 850, 540, 470), isi: listed ? mid(820, 700, 540, 860) : mid(980, 760, 540, 1060), pesan: low };
  const soften = (r) => { const mx = r.w * man.shadow.margin, my = r.h * man.shadow.marginY; return { x: r.x - mx, y: r.y - my, w: r.w + 2 * mx, h: r.h + 2 * my }; };

  function sheet(g, colour, glow, gy = 960) {
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.textBaseline = "alphabetic";
    g.fillStyle = colour; g.fillRect(0, 0, 1080, 1920);
    if (glow) { const f = g.createRadialGradient(540, gy, 40, 540, gy, 1050); f.addColorStop(0, glow); f.addColorStop(1, colour); g.fillStyle = f; g.fillRect(0, 0, 1080, 1920); }
    g.globalCompositeOperation = "multiply"; g.globalAlpha = 0.09; g.fillStyle = g.createPattern(grain, "repeat"); g.fillRect(0, 0, 1080, 1920);
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  function dish(g, r, shadow = 0.5) {
    const s = soften(r); g.globalAlpha = shadow; g.drawImage(soft, s.x + 16, s.y + 34, s.w, s.h); g.globalAlpha = 1;
    g.drawImage(cut, r.x, r.y, r.w, r.h);
  }

  /* ---------- 1. the cover ---------- */
  function cover(g, t, lifted) {
    const r = food.cover;
    sheet(g, th.bg, th.glow, r.y + r.h / 2);
    g.font = fat(100); const size = Math.min(330, (100 * 970) / g.measureText(data.masthead).width), base = BASE, cap = size * 0.74;
    meta(g, data.strap ?? "Majalah rasa", 70, base - cap - 46, th.ink); meta(g, data.edition ?? "", 1010, base - cap - 46, th.accent, "right");
    rule(g, base - cap - 30, th.ink);
    g.font = fat(size); g.fillStyle = th.ink; g.textAlign = "center"; g.fillText(data.masthead, 540, base);
    if (!lifted) dish(g, r);
    const y = Math.max(r.y + r.h + 215, 1420);
    meta(g, data.name.join(" "), 540, y - 118, th.accent, "center", 31);
    data.hook.forEach((line, i) => {
      const u = outCubic(seg(t, T.hook + i * 0.32, T.hook + i * 0.32 + 0.45));
      const s = fitted(g, line, serif, 122, 960); g.globalAlpha = u; g.fillStyle = i ? th.accent : th.ink; g.textAlign = "center"; g.fillText(line, 540, y + i * s * 0.98 + (1 - u) * 46);
      if (i === data.hook.length - 1) { const w = g.measureText(line).width; g.globalAlpha = 1; swash(g, 540 - w / 2, y + i * s * 0.98 + 36, w, outCubic(seg(t, T.swash, T.swash + 0.45)), th.ink, 11); }
      g.globalAlpha = 1;
    });
  }

  /* ---------- 2. three close-ups, one word each ---------- */
  const FRAME = { x: 40, y: 190, w: 1000, h: 1400 };
  function shot(g, i, t, dx) {
    const [cx, cy, cw, ch] = man.crops[i], k = photo.width / PW, z = 1 - 0.09 * clamp((t - (T.words[i] - 0.5)) / 1.7);
    g.drawImage(photo, (cx + (cw * (1 - z)) / 2) * k, (cy + (ch * (1 - z)) / 2) * k, cw * z * k, ch * z * k, FRAME.x + dx, FRAME.y, FRAME.w, FRAME.h);
  }
  function rasa(g, t) {
    sheet(g, th.text);
    meta(g, data.masthead, 70, 132, th.ink); meta(g, `${data.tasteLabel ?? "Rasa"} · 02`, 1010, 132, th.accent, "right");
    const n = T.words.filter((w) => t >= w - 0.2).length, i = Math.max(0, n - 1);
    g.save(); g.beginPath(); g.rect(FRAME.x, FRAME.y, FRAME.w, FRAME.h); g.clip();
    const slide = i ? outCubic(seg(t, T.words[i] - 0.2, T.words[i] + 0.08)) : 1;
    if (slide < 1) shot(g, i - 1, t, -slide * 260);
    shot(g, i, t, (1 - slide) * FRAME.w);
    const shade = g.createLinearGradient(0, FRAME.y + FRAME.h - 520, 0, FRAME.y + FRAME.h); shade.addColorStop(0, "#0000"); shade.addColorStop(1, "#000b"); g.fillStyle = shade; g.fillRect(FRAME.x, FRAME.y, FRAME.w, FRAME.h);
    g.restore();
    g.strokeStyle = th.ink; g.lineWidth = 3; g.strokeRect(FRAME.x + 22, FRAME.y + 22, FRAME.w - 44, FRAME.h - 44);
    const word = data.taste[i], at = T.words[i];
    if (word && t >= at - 0.02) {
      const s = fitted(g, word, serif, 340, 930); g.textAlign = "left";
      let x = 74;
      [...word].forEach((c, k) => {
        const u = spring(t - at - k * 0.028, 1.5, 9);
        g.globalAlpha = clamp((t - at - k * 0.028) / 0.08); g.fillStyle = th.ink; g.shadowColor = "#000a"; g.shadowBlur = 34; g.shadowOffsetY = 10;
        g.fillText(c, x, 1640 + (1 - u) * 110);
        x += g.measureText(c).width;
      });
      g.globalAlpha = 1; g.shadowColor = "#0000"; g.shadowBlur = 0; g.shadowOffsetY = 0;
      swash(g, 80, 1640 + s * 0.2, Math.min(930, x - 74), outCubic(seg(t, at + 0.22, at + 0.6)), th.accent, 17);
    }
  }

  /* ---------- 3. what is in it ---------- */
  const points = (data.callouts ?? []).map((c) => ({ label: c.label, x: food.isi.x + ((c.at[0] * PW - bx) / bw) * food.isi.w, y: food.isi.y + ((c.at[1] * PH - by) / bh) * food.isi.h }));
  // labels go above the dish for points in its upper half and below it for the rest, in rows that never overlap
  function place(g) {
    const cy = food.isi.y + food.isi.h / 2, rows = [[], [], [], []];
    g.font = "800 38px InterX";
    for (const p of [...points].sort((a, b) => a.x - b.x)) {
      const top = p.y < cy, w = g.measureText(p.label.toUpperCase()).width + 20, x = clamp(p.x + (p.x < 540 ? -40 : 40), 62 + w / 2, 1018 - w / 2);
      const pair = top ? [0, 1] : [2, 3], clear = (row) => rows[row].every((q) => Math.abs(q.x - x) > (q.w + w) / 2 + 30);
      const row = pair.find(clear) ?? pair[1];
      rows[row].push({ x, w });
      p.lx = x; p.lw = w; p.top = top;
      p.ly = [food.isi.y - 80, food.isi.y - 200, food.isi.y + food.isi.h + 130, food.isi.y + food.isi.h + 260][row];
    }
  }
  let placed = false;
  function isi(g, t) {
    if (!placed) place(g), (placed = true);
    sheet(g, th.paper);
    meta(g, data.masthead, 70, 132, th.text); meta(g, "Isi · 03", 1010, 132, th.bg, "right"); rule(g, 158, th.text);
    const s = fitted(g, data.contents, serif, 138, 940); g.fillStyle = th.text; g.textAlign = "center"; g.fillText(data.contents, 540, 228 + s * 0.72);
    const r = food.isi, k = 1 + 0.02 * seg(t, T.turns[1], T.turns[2]);
    dish(g, { x: r.x - (r.w * (k - 1)) / 2, y: r.y - (r.h * (k - 1)) / 2, w: r.w * k, h: r.h * k }, 0.34);
    points.forEach((p, i) => {
      const at = T.labels + i * T.step, u = outCubic(seg(t, at, at + 0.3)); if (u <= 0) return;
      const from = { x: p.lx, y: p.top ? p.ly + 22 : p.ly - 66 }, knee = { x: p.lx, y: from.y + (p.top ? 28 : -28) };
      g.strokeStyle = th.text; g.lineWidth = 3; g.lineCap = "round"; g.beginPath(); g.moveTo(from.x, from.y);
      const a = Math.min(1, u * 2.5), b = clamp(u * 1.7 - 0.7);
      g.lineTo(from.x, from.y + (knee.y - from.y) * a); if (b > 0) g.lineTo(knee.x + (p.x - knee.x) * b, knee.y + (p.y - knee.y) * b); g.stroke();
      if (b > 0.95) {
        const ring = seg(t, at + 0.26, at + 0.8);
        g.fillStyle = th.bg; g.beginPath(); g.arc(p.x, p.y, 12 * spring(t - at - 0.26, 2, 10), 0, 7); g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 4; g.stroke();
        if (ring > 0 && ring < 1) { g.globalAlpha = 1 - ring; g.strokeStyle = th.bg; g.lineWidth = 6; g.beginPath(); g.arc(p.x, p.y, 14 + ring * 70, 0, 7); g.stroke(); g.globalAlpha = 1; }
      }
      g.globalAlpha = u; g.textAlign = "center";
      meta(g, String(i + 1).padStart(2, "0"), p.lx, p.ly - 44 + (1 - u) * 14, th.bg, "center", 25);
      g.font = "800 38px InterX"; g.fillStyle = th.text; g.fillText(p.label.toUpperCase(), p.lx, p.ly + (1 - u) * 14); g.globalAlpha = 1;
    });
    // without call-out points the page lists the taste words instead
    if (!points.length) data.taste.forEach((w, i) => {
      const u = outCubic(seg(t, T.labels + i * T.step, T.labels + i * T.step + 0.4)), y = 1360 + i * 118;
      g.globalAlpha = u; meta(g, String(i + 1).padStart(2, "0"), 250, y - 10 + (1 - u) * 20, th.bg, "left", 30); g.font = serif(108); g.fillStyle = th.text; g.textAlign = "left"; g.fillText(w, 370, y + (1 - u) * 20); rule(g, y + 30, th.text + "33", 250, 250 + 580 * u); g.globalAlpha = 1;
    });
    meta(g, data.foot ?? data.name.join(" "), 540, 1770, th.text, "center", 25);
  }

  /* ---------- 4. the order page ---------- */
  function pesan(g, t, lifted) {
    const r = food.pesan;
    sheet(g, th.bg, th.glow, r.y + r.h / 2);
    meta(g, data.masthead, 70, 132, th.ink); meta(g, "Pesan · 04", 1010, 132, th.accent, "right"); rule(g, 158, th.ink);
    const size = nameSize;
    lines.forEach((line, i) => {
      const u = spring(t - (T.name - 0.25) - i * 0.12, 1.3, 8);
      g.font = fat(size); g.fillStyle = th.ink; g.textAlign = "center"; g.globalAlpha = clamp((t - (T.name - 0.25) - i * 0.12) / 0.12); g.fillText(line, 540, 190 + size * 0.86 * (i + 1) + (1 - u) * 90); g.globalAlpha = 1;
    });
    if (!lifted) dish(g, r);
    const price = rupiah(data.price), pop = spring(t - T.price, 1.8, 8);
    if (t >= T.price - 0.01) {
      g.save(); g.translate(540, 1378); g.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop); g.globalAlpha = clamp((t - T.price) / 0.1);
      const s = fitted(g, price, fat, 185, 940); g.fillStyle = th.accent; g.textAlign = "center"; g.fillText(price, 0, 0);
      g.globalAlpha = 1; g.restore();
      swash(g, 540 - s * 1.9, 1418, s * 3.8, outCubic(seg(t, T.price + 0.25, T.price + 0.7)), th.ink, 9);
    }
    const u = outCubic(seg(t, T.cta, T.cta + 0.35));
    if (u > 0) {
      const w = 720, h = 132, x = 540 - w / 2, y = 1466 + (1 - u) * 50, nudge = Math.max(0, Math.sin((t - T.cta) * 5.2)) * 14;
      g.globalAlpha = u; g.fillStyle = "#0004"; g.fillRect(x + 12, y + 14, w, h); g.fillStyle = th.ink; g.fillRect(x, y, w, h);
      g.fillStyle = th.text; g.textAlign = "left"; g.font = "800 50px InterX";
      const label = data.cta, lw = g.measureText(label).width; g.fillText(label, 540 - (lw + 84) / 2, y + 84);
      g.strokeStyle = th.bg; g.lineWidth = 9; g.lineCap = "round"; g.lineJoin = "round"; const ax = 540 - (lw + 84) / 2 + lw + 26 + nudge; g.beginPath(); g.moveTo(ax, y + 66); g.lineTo(ax + 56, y + 66); g.moveTo(ax + 34, y + 44); g.lineTo(ax + 56, y + 66); g.lineTo(ax + 34, y + 88); g.stroke();
      if (data.shop) meta(g, data.shop, 540, y + 204, th.ink, "center", 28);
      g.globalAlpha = 1;
    }
  }

  return { th, food, soften, draw: [cover, rasa, isi, pesan] };
}
