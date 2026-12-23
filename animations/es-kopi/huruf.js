// Chunky 3D words, and letters that can shatter.
import * as THREE from "three";
import { Font } from "three/addons/loaders/FontLoader.js";
import { rng, clamp } from "../util.js";
let font; export const loadFont = async (u) => (font = new Font(await (await fetch(u)).json()));
const adv = (c) => (font.data.glyphs[c]?.ha ?? 300) / font.data.resolution;
export const widthOf = (s) => [...s].reduce((a, c) => a + adv(c), 0);
export const fit = (s, w, max) => Math.min(max, w / widthOf(s));

// slivers in the glyph outlines have no normal and would render as black specks
export const solidNormals = (g) => { const n = g.attributes.normal; for (let k = 0; k < n.count; k++) if (!(Math.hypot(n.getX(k), n.getY(k), n.getZ(k)) > 0.2)) n.setXYZ(k, 0, 0, 1); return g; };

// materials: [front, side]; returns a group whose letters each have their own origin (centre of the baseline)
export function word(str, size, mats, { depth = size * 0.3, bevel = 0.03, seg = 7, track = 0 } = {}) {
  const g = new THREE.Group(), letters = []; let x = 0; for (const c of str) { const w = adv(c) * size; if (c !== " ") { const sh = font.generateShapes(c, size); if ("ij".includes(c) && sh.length === 2) { const top = (q) => Math.max(...q.getPoints(3).map((v) => v.y)), d = size * (bevel * 2 + 0.045); sh.sort((a, b) => top(b) - top(a)); for (const k of sh[0].curves) for (const n of ["v0", "v1", "v2", "v3"]) if (k[n]) k[n] = k[n].clone().setY(k[n].y + d); } // keep the dot apart once the letters get fat
    const geo = new THREE.ExtrudeGeometry(sh, { depth, curveSegments: seg, bevelEnabled: bevel > 0, bevelSize: size * bevel, bevelThickness: size * bevel, bevelSegments: 2 }); geo.translate(-w / 2, 0, -depth / 2); solidNormals(geo); const m = new THREE.Mesh(geo, mats); m.position.x = x + w / 2; m.userData.x = m.position.x; letters.push(m); g.add(m); } x += w + track; }
  for (const m of letters) { m.position.x -= (x - track) / 2; m.userData.x = m.position.x; } return { g, letters, width: x - track, size };
}

/* ---------- fracture: glyph outline cut by random Voronoi cells, every piece a solid of its own ---------- */
const clip = (poly, nx, ny, d) => { const out = []; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], da = a.x * nx + a.y * ny - d, db = b.x * nx + b.y * ny - d; if (da <= 0) out.push(a); if (da < 0 !== db < 0) { const u = da / (da - db); out.push(new THREE.Vector2(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u)); } } return out; };
const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
function keyhole(outline, holes) { // one closed line that runs in and out of every hole
  let p = [...outline]; if (area(p) < 0) p.reverse(); for (const h0 of holes) { const h = [...h0]; if (area(h) > 0) h.reverse(); let best = [1e9, 0, 0]; p.forEach((a, i) => h.forEach((b, j) => { const d = a.distanceToSquared(b); if (d < best[0]) best = [d, i, j]; })); const [, i, j] = best; p = [...p.slice(0, i + 1), ...h.slice(j), ...h.slice(0, j + 1), ...p.slice(i)]; } return p;
}
export function shatter(str, size, mats, { depth = size * 0.34, cells = 8, seed = 3 } = {}) {
  const r = rng(seed), g = new THREE.Group(), letters = []; let x = 0;
  for (const c of str) {
    const w = adv(c) * size, pos = [], nor = [], C = [], V = [], S = [], groups = [[], []];
    for (const sh of font.generateShapes(c, size)) {
      const { shape, holes } = sh.extractPoints(6), poly = keyhole(shape.slice(0, shape[0].equals(shape.at(-1)) ? -1 : undefined), holes.map((h) => h.slice(0, h[0].equals(h.at(-1)) ? -1 : undefined)));
      const bb = new THREE.Box2().setFromPoints(poly), n = Math.max(2, Math.round((cells * (bb.max.y - bb.min.y)) / size)), sites = Array.from({ length: n }, () => [bb.min.x + r() * (bb.max.x - bb.min.x), bb.min.y + r() * (bb.max.y - bb.min.y)]);
      sites.forEach((s, i) => {
        let q = poly; sites.forEach((o, j) => { if (i === j || !q.length) return; const nx = o[0] - s[0], ny = o[1] - s[1], l = Math.hypot(nx, ny) || 1; q = clip(q, nx / l, ny / l, ((o[0] + s[0]) / 2) * (nx / l) + ((o[1] + s[1]) / 2) * (ny / l)); });
        q = q.filter((a, k) => a.distanceToSquared(q[(k + 1) % q.length]) > 1e-9); if (q.length < 3 || Math.abs(area(q)) < size * size * 0.0006) return;
        const geo = new THREE.ExtrudeGeometry(new THREE.Shape(q), { depth, bevelEnabled: false, curveSegments: 1 }).toNonIndexed(), P = geo.attributes.position, N = geo.attributes.normal, cx = s[0] - w / 2, cy = s[1], v = [cx * 1.5 + (r() - 0.5) * 2.4, 1.2 + r() * 3.4, 1.2 + r() * 4.2], sp = [(r() - 0.5) * 11, (r() - 0.5) * 11, (r() - 0.5) * 11], base = pos.length / 3;
        for (let k = 0; k < P.count; k++) { pos.push(P.getX(k) - w / 2, P.getY(k), P.getZ(k) - depth / 2); nor.push(N.getX(k), N.getY(k), N.getZ(k)); C.push(cx, cy, 0); V.push(...v); S.push(...sp); }
        for (const gr of geo.groups) for (let k = 0; k < gr.count; k++) groups[gr.materialIndex].push(base + gr.start + k);
      });
    }
    const geo = new THREE.BufferGeometry(), put = (k, a) => geo.setAttribute(k, new THREE.Float32BufferAttribute(a, 3)); put("position", pos); put("normal", nor); put("aC", C); put("aV", V); put("aS", S); geo.setIndex([...groups[0], ...groups[1]]); geo.addGroup(0, groups[0].length, 0); geo.addGroup(groups[0].length, groups[1].length, 1);
    const u = { tau: { value: 0 }, sq: { value: 1 }, push: { value: new THREE.Vector2() } }, m = new THREE.Mesh(geo, mats.map((b) => { const k = b.clone(); k.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace("#include <common>", `#include <common>
attribute vec3 aC,aV,aS; uniform float tau,sq; uniform vec2 push; vec3 spin(vec3 p,vec3 w){float l=length(w);if(l<1e-4)return p;vec3 k=w/l;return p*cos(l)+cross(k,p)*sin(l)+k*dot(k,p)*(1.-cos(l));}`).replace("#include <beginnormal_vertex>", "vec3 objectNormal=spin(normal,aS*tau);").replace("#include <begin_vertex>", "vec3 tp=position;tp.y*=sq;vec3 tc=aC;tc.y*=sq;vec3 transformed=tc+spin(tp-tc,aS*tau)+(aV+vec3(push.x,0.,push.y))*tau;transformed.y-=3.4*tau*tau;"); }; k.customProgramCacheKey = () => "shatter"; return k; }));
    m.frustumCulled = false; m.position.x = x + w / 2; m.userData.u = u; letters.push(m); g.add(m); x += w;
  }
  for (const m of letters) { m.position.x -= x / 2; m.userData.u.push.value.set(m.position.x * 1.6, 0); m.userData.x = m.position.x; } return { g, letters, width: x, size };
}

// signed distance field of a word, for the milk to gather into
export function wordField(str, W = 256, H = 96) {
  const K = 2, w = W * K, h = H * K, c = Object.assign(document.createElement("canvas"), { width: w, height: h }).getContext("2d", { willReadFrequently: true }); c.fillStyle = "#000"; c.fillRect(0, 0, w, h); let s = h * 0.86; do c.font = `${s}px "Gasoek One"`; while (c.measureText(str).width > w * 0.9 && (s -= 2) > 10); c.fillStyle = "#fff"; c.textAlign = "center"; c.textBaseline = "alphabetic"; const m = c.measureText(str); c.fillText(str, w / 2, h / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  const px = c.getImageData(0, 0, w, h).data, edt = (inside) => { const f = new Float64Array(w * h); for (let i = 0; i < w * h; i++) f[i] = px[i * 4] > 127 === inside ? 1e9 : 0; const run = (n, get, set) => { const v = new Int32Array(n), z = new Float64Array(n + 1), g = Float64Array.from({ length: n }, (_, i) => get(i)); let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20; for (let q = 1; q < n; q++) { let a; do { a = (g[q] + q * q - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (a <= z[k] && --k > -1); k++; v[k] = q; z[k] = a; z[k + 1] = 1e20; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + g[v[k]]); } }; for (let x = 0; x < w; x++) run(h, (y) => f[y * w + x], (y, a) => (f[y * w + x] = a)); for (let y = 0; y < h; y++) run(w, (x) => f[y * w + x], (x, a) => (f[y * w + x] = a)); return f; }, a = edt(true), b = edt(false), d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * K * w + x * K, v = (Math.sqrt(b[i]) - Math.sqrt(a[i])) / h, o = ((H - 1 - y) * W + x) * 4; d[o] = clamp(v / 0.5 + 0.5) * 255; d[o + 3] = 255; } // ±0.25 of the height
  const t = new THREE.DataTexture(d, W, H); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
