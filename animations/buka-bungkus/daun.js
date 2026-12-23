// Banana leaf: a painted texture and a long pointed blade that can curl.
import * as THREE from "three";
import { canvas, rng } from "../util.js";

export function leafTexture(seed = 4, dark = false) {
  const W = 512, H = 1024, c = canvas(W, H), r = rng(seed);
  const g = c.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, dark ? "#0c2108" : "#14330d"); g.addColorStop(0.45, dark ? "#1b3b10" : "#2c5a1a"); g.addColorStop(0.55, dark ? "#17350e" : "#285217"); g.addColorStop(1, dark ? "#0a1c07" : "#112c0b");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // broad glossy bands, then the fine parallel veins running from the midrib to the edge
  for (let i = 0; i < 26; i++) { const y = r() * H * 1.2; c.strokeStyle = r() > 0.5 ? "rgba(150,200,90,.09)" : "rgba(0,12,0,.2)"; c.lineWidth = 14 + r() * 50; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * W * 0.28, y - 40, W / 2 + s * W * 0.55, y - 150); c.stroke(); } }
  for (let i = 0; i < 420; i++) { const y = r() * H * 1.2, a = 0.08 + r() * 0.2; c.strokeStyle = r() > 0.45 ? `rgba(176,214,110,${a})` : `rgba(4,18,2,${a})`; c.lineWidth = 0.8 + r() * 2.2; const s = r() > 0.5 ? 1 : -1; c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + s * W * 0.27, y - 46 - r() * 12, W / 2 + s * W * 0.54, y - 160 - r() * 20); c.stroke(); }
  const m = c.createLinearGradient(W / 2 - 14, 0, W / 2 + 14, 0); m.addColorStop(0, "rgba(40,70,20,0)"); m.addColorStop(0.5, dark ? "#557a2c" : "#8fb24e"); m.addColorStop(1, "rgba(40,70,20,0)");
  c.fillStyle = m; c.fillRect(W / 2 - 14, 0, 28, H);
  for (let i = 0; i < 2600; i++) { c.fillStyle = r() > 0.5 ? "rgba(190,220,120,.07)" : "rgba(0,0,0,.12)"; c.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// lies in the x-y plane, from y = 0 (stem end) to y = len (tip); cup bends the edges towards +z, curl lifts the tip
export function leafGeometry(len, width, cup = 0.25, curl = 0, ripple = 0.05, seed = 1) {
  const NU = 28, NV = 14, r = rng(seed), ph = r() * 9, pos = [], uv = [], idx = [];
  for (let i = 0; i <= NU; i++) {
    const u = i / NU, w = (width / 2) * Math.sin(Math.PI * (0.1 + 0.9 * u) ** 0.85) ** 0.6 * (1 - 0.15 * u ** 6);
    for (let j = 0; j <= NV; j++) {
      const v = (j / NV) * 2 - 1, edge = v * v;
      pos.push(v * w, u * len, cup * edge * width * 0.35 + curl * u * u * len * 0.25 + ripple * Math.sin(u * 11 + v * 3 + ph) * edge - 0.03 * Math.exp(-v * v * 60));
      uv.push(j / NV, u);
    }
  }
  for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
