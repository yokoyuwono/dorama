// The daylight world: the seller's own photo lifted into relief, the grass behind it, the side dishes that drop in,
// steam and oil glints, and the leaves that open. 1 unit = 100 photo pixels; the photo camera sits at (0, 0, D).
import * as THREE from "three";
import { clamp, seg, lerp, smooth, outCubic, inOut, rng, canvas } from "../util.js";
import { T } from "./waktu.mjs";
import { leafTexture, leafGeometry } from "./daun.js";
import { plume } from "./asap.js";

const D = 24, K = 4.2, U = 0.01, ZBG = -4.5;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function makeFoto(man, url) {
  const dir = url.slice(0, url.lastIndexOf("/") + 1), loader = new THREE.TextureLoader();
  const load = async (f, srgb = true) => { const t = await loader.loadAsync(dir + f); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const [tanpa, tray, latar, ...sisi] = await Promise.all([load(man.tanpa), load(man.tray, false), load(man.latar), ...man.sides.map((s) => load(s.png))]);
  const depthImg = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = dir + man.depth; });
  const W = man.w, H = man.h, HX = man.hx, dc = canvas(W, HX); dc.drawImage(depthImg, 0, 0); const px = dc.getImageData(0, 0, W, HX).data;
  const depth = (x, y, ch = 0) => { const a = clamp(x, 0, W - 1.001), b = clamp(y, 0, HX - 1.001), i = a | 0, j = b | 0, u = a - i, v = b - j, at = (p, q) => px[(q * W + p) * 4 + ch]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const samples = []; for (let y = H * 0.45; y < H * 0.8; y += 8) for (let x = W * 0.35; x < W * 0.8; x += 8) samples.push(depth(x, y));
  const dref = samples.sort((a, b) => a - b)[samples.length >> 1];
  // a photo pixel at a given depth, placed so that the photo camera sees it exactly where it was
  const place = (x, y, z, out = V()) => { const f = (D - z) / D; return out.set((x - W / 2) * U * f, (H / 2 - y) * U * f, z); };
  const lift = (x, y, ch = 0, out = V()) => place(x, y, ((depth(x, y, ch) - dref) / 255) * K, out);

  const relief = (x0, y0, w, h, step, ch, texBox) => {
    const nx = Math.ceil(w / step), ny = Math.ceil(h / step), pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), ph = new Float32Array((nx + 1) * (ny + 1) * 2), idx = [], p = V(), [tx, ty, tw, th] = texBox;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, x = x0 + (w * i) / nx, y = y0 + (h * j) / ny; lift(x, y, ch, p); pos.set([p.x, p.y, p.z], k * 3); uv.set([(x - tx) / tw, 1 - (y - ty) / th], k * 2); ph.set([x, y], k * 2); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("ph", new THREE.BufferAttribute(ph, 2)); g.setIndex(idx); return g;
  };

  // shared look of the photo layers
  const G = { exposure: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, sweep: { value: -999 }, sweepK: { value: 0 }, shine: { value: 0.1 }, shadows: { value: man.sides.map(() => new THREE.Vector4()) } };
  const photoMat = (map, alpha) => new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide,
    uniforms: { ...G, map: { value: map }, alpha: { value: alpha }, own: { value: alpha ? 0 : 1 }, shade: { value: alpha ? 1 : 0 } },
    vertexShader: "attribute vec2 ph; varying vec2 u, q; void main(){ u = uv; q = ph; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D map, alpha; uniform float own, shade, exposure, sweep, sweepK, shine; uniform vec3 tint; uniform vec4 shadows[${man.sides.length}]; varying vec2 u, q;
void main(){
  vec4 c = texture2D(map, u); float a = own > .5 ? c.a : texture2D(alpha, u).r; if (a < .02) discard;
  vec3 col = c.rgb; float L = dot(col, vec3(.3, .59, .11));
  col += col * smoothstep(.18, .65, L) * shine;                                             // wet, oily highlights
  float band = exp(-pow((q.x * .8 + q.y * .6 - sweep) / 34.0, 2.0)); col += vec3(1.0, .82, .5) * band * sweepK * smoothstep(.06, .5, L) * (.16 + L);
  if (shade > .5) for (int i = 0; i < ${man.sides.length}; i++) { vec4 s = shadows[i]; if (s.w > 0.0) { vec2 d = (q - s.xy) / vec2(s.z, s.z * .6); col *= 1.0 - s.w * exp(-dot(d, d) * 1.5); } }
  gl_FragColor = vec4(col * tint * exposure, a);
}`,
  });

  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 9 / 16, 0.5, 80);
  scene.add(cam);
  scene.background = new THREE.Color(0x52631c);

  /* ---------- the grass plate ---------- */
  {
    const { mx, mtop, mbot } = man.plate, f = (D - ZBG) / D, w = (W + mx * 2) * U * f, h = (H + mtop + mbot) * U * f;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ uniforms: { ...G, map: { value: latar } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }", fragmentShader: "uniform sampler2D map; uniform float exposure; uniform vec3 tint; varying vec2 u; void main(){ vec3 c = texture2D(map, u).rgb; c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, 0.92) * vec3(0.66, 0.56, 0.4); c *= 0.62 + 0.75 * exp(-dot(u - vec2(0.62, 0.72), u - vec2(0.62, 0.72)) * 5.0); gl_FragColor = vec4(c * tint * exposure, 1.0); }" }));
    m.position.set(0, ((mtop - mbot) / 2) * U * f, ZBG); scene.add(m);
  }

  /* ---------- the tray without its bowls, then each bowl ---------- */
  const base = new THREE.Mesh(relief(0, 0, W, HX, 3, 1, [0, 0, W, HX]), photoMat(tanpa, tray)); base.renderOrder = 1; scene.add(base);
  const bowls = man.sides.map((s, k) => {
    const g = relief(s.box.x, s.box.y, s.box.w, s.box.h, 3, 0, [s.box.x, s.box.y, s.box.w, s.box.h]), c = lift(...s.center);
    g.translate(-c.x, -c.y, -c.z);
    const mat = photoMat(sisi[k], null); mat.depthFunc = THREE.AlwaysDepth;
    const mesh = new THREE.Mesh(g, mat), grp = new THREE.Group(); mesh.renderOrder = [3.2, 3.4, 3.0, 3.1][k] ?? 3; mesh.position.z = 0.02; grp.add(mesh); grp.position.copy(c); scene.add(grp);
    return { grp, c, s };
  });

  /* ---------- steam ---------- */
  const puff = (() => { const S = 128, c = canvas(S, S), g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, "rgba(255,255,255,.5)"); g.addColorStop(0.5, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); return new THREE.CanvasTexture(c.canvas); })();
  const sprite = (tex, color, add) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color, transparent: true, depthWrite: false, opacity: 0, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); s.renderOrder = 5; scene.add(s); return s; };
  const sr = rng(17), sources = [[470, 385], [405, 455], [560, 445], [390, 345], [330, 500], [500, 500], [600, 405]];
  const steam = sources.map((p, i) => ({ v: plume(scene, [1.0, 0.95, 0.86], i + 1, 1.25 + sr() * 0.5), at: lift(...p), w: 1.15 + sr() * 0.6, h: 2.3 + sr() * 1.1 }));
  const burst = [-1.5, -0.4, 0.7, 1.7].map((x, i) => ({ v: plume(scene, [1.0, 0.97, 0.9], 11 + i, 3.4), x, d: i * 0.07 }));
  const puffs = Array.from({ length: 18 }, () => ({ s: sprite(puff, 0xfff6e8), a: sr() * 6.28, q: 2.2 + sr() * 2.4, up: sr(), size: 1.4 + sr() * 1.8, d: sr() * 0.25 }));

  const bokehTex = (() => { const S = 128, c = canvas(S, S), g = c.createRadialGradient(64, 64, 0, 64, 64, 62); g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(0.78, "rgba(255,255,255,.45)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); return new THREE.CanvasTexture(c.canvas); })();
  const bokeh = Array.from({ length: 34 }, () => { const s = sprite(bokehTex, 0xffcf6a, true), x = (sr() - 0.5) * 9, y = -2 + sr() * 9; return { s, x, y, size: 0.09 + sr() * sr() * 0.42, ph: sr() * 6.3, z: -3.6 + sr() }; });

  /* ---------- glints of oil ---------- */
  const star = (() => { const S = 128, c = canvas(S, S), g = c.createRadialGradient(64, 64, 0, 64, 64, 34); g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.25, "rgba(255,236,170,.55)"); g.addColorStop(1, "rgba(255,200,90,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); for (const [w, h] of [[124, 3], [3, 124]]) { const q = c.createRadialGradient(64, 64, 0, 64, 64, 62); q.addColorStop(0, "rgba(255,250,220,.9)"); q.addColorStop(1, "rgba(255,220,140,0)"); c.fillStyle = q; c.fillRect(64 - w / 2, 64 - h / 2, w, h); } return new THREE.CanvasTexture(c.canvas); })();
  const glints = man.glints.map((p, i) => { const s = sprite(star, 0xffffff, true); lift(p[0], p[1], 0, s.position); s.position.z += 0.08; return { s, ph: sr() * 6.3, f: 1.6 + sr() * 1.8, i }; });

  /* ---------- the leaves of the parcel, opening ---------- */
  const leafTex = [leafTexture(4), leafTexture(9, true)], centre = lift(345, 345);
  const shade = new THREE.MeshBasicMaterial({ color: 0x050d02, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide });
  const petals = Array.from({ length: 11 }, (_, i) => {
    const inner = i >= 6, k = inner ? i - 6 : i, a = inner ? (k / 5) * Math.PI * 2 + 1.25 : (k / 6) * Math.PI * 2 + 0.35;
    const R = inner ? 2.7 : 4.3, len = inner ? 3.3 : 5.2, wid = inner ? 2.5 : 3.7, g = leafGeometry(len, wid, -0.16, -0.05, 0.08, i + 1);
    // darker towards the stem and along the fold, bright at the rim
    const uv = g.attributes.uv, col = new Float32Array(uv.count * 3); for (let q = 0; q < uv.count; q++) { const u = uv.getY(q), v = Math.abs(uv.getX(q) * 2 - 1), c = (0.45 + 0.75 * u ** 0.6) * (0.8 + 0.2 * v) * (v > 0.93 ? 1.75 : 1); col.set([c, c, c], q * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: leafTex[i % 2], bumpMap: leafTex[i % 2], bumpScale: 1.4, color: new THREE.Color(1.3, 1.32, 1.05), vertexColors: true, roughness: 0.34, side: THREE.DoubleSide }));
    const under = new THREE.Mesh(g, shade); under.position.z = -0.14; under.scale.set(1.09, 1.03, 1);
    const pivot = new THREE.Group(), arm = new THREE.Group(), z = centre.z + (inner ? 2.45 : 1.75) + k * 0.085;
    pivot.rotation.z = a + Math.PI / 2; arm.add(m, under); pivot.add(arm); scene.add(pivot);
    return { pivot, arm, under, a, R, z, delay: (inner ? 0.24 : 0.04) + ((k * 2) % (inner ? 5 : 6)) * 0.05 };
  });
  scene.add(new THREE.HemisphereLight(0xfff2d8, 0x1c2a0a, 1.15));
  const sun = new THREE.DirectionalLight(0xffdf9e, 3.1); sun.position.set(-5, 6, 5); scene.add(sun);
  const back = new THREE.DirectionalLight(0xfff0c0, 1.6); back.position.set(4, -2, 4); scene.add(back);

  /* ---------- camera ---------- */
  // [time, photo x, photo y, zoom, yaw°, pitch°, roll°]; two keys at one time make a cut
  const [a, b, c] = man.macro;
  const KEYS = [
    [T.open, 345, 345, 1.16, -9, 9, -3], [T.open + 1.15, 352, 352, 1.27, -5, 5, -1.5], [T.open + 2.5, 341, 318, 1.04, -1, 0, 0], [T.macro[0], 341, 318, 1.09, 4, 0, 0],
    [T.macro[0], a[0] + 6, a[1] + 6, 2.9, 11, 3, 4], [T.macro[1], a[0] - 26, a[1] - 14, 3.2, 1, -2, 1],
    [T.macro[1], b[0] + 30, b[1] + 8, 2.75, -11, 5, -4], [T.macro[2], b[0] - 30, b[1] - 6, 3.1, -2, 1, -1],
    [T.macro[2], c[0] - 42, c[1] - 6, 2.7, 10, -4, 3], [T.pull, c[0] + 22, c[1] - 22, 3.1, 2, 2, 0],
    // the camera leans towards each side dish as it comes down
    [T.pull + 0.55, 330, 320, 1.1, -7, 3, 0], [T.land[0] + 0.05, 268, 372, 1.27, -6, 3, -1], [T.land[1] + 0.05, 276, 305, 1.27, -2, 2, 0],
    [T.land[2] + 0.05, 352, 270, 1.25, 2, 2, 0.5], [T.land[3] + 0.05, 418, 300, 1.23, 6, 1, 1], [T.feast, 372, 312, 1.13, 5, 1, 0],
    [T.feast + 1.6, 341, 330, 1.0, 0, 0, 0], [30, 341, 330, 1.07, 3.5, -1, 0],
  ];
  const at = (t) => {
    let i = KEYS.length - 2; while (i > 0 && t < KEYS[i][0]) i--;
    const A = KEYS[i], B = KEYS[i + 1], u = seg(t, A[0], B[0]), e = A[0] >= T.macro[0] && B[0] <= T.pull ? u * 0.55 + smooth(u) * 0.45 : inOut(u) * 0.6 + smooth(u) * 0.4;
    return A.map((v, k) => lerp(v, B[k], e));
  };
  const frameCam = (t) => {
    const [, x, y, zoom, yaw, pitch, roll] = at(t), target = lift(x, y), dist = D / zoom ** 0.45, hh = 6.06 / zoom; // hh: half the visible height at the target
    let sx = 0, sy = 0; for (const l of T.land) { const k = t - l; if (k > 0 && k < 0.5) { sx += Math.sin(k * 83) * Math.exp(-k * 11) * 0.045; sy += Math.cos(k * 97) * Math.exp(-k * 11) * 0.06; } }
    const Y = (yaw * Math.PI) / 180, P = (pitch * Math.PI) / 180;
    cam.fov = (2 * Math.atan(hh / dist) * 180) / Math.PI; cam.position.set(target.x + Math.sin(Y) * Math.cos(P) * dist + sx, target.y + Math.sin(P) * dist + sy, target.z + Math.cos(Y) * Math.cos(P) * dist);
    cam.up.set(Math.sin((roll * Math.PI) / 180), Math.cos((roll * Math.PI) / 180), 0); cam.lookAt(target.x + sx, target.y + sy, target.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    return { zoom, target, dist: cam.position.distanceTo(target) };
  };

  return {
    scene, cam,
    project(x, y, t) { frameCam(t); const p = lift(x, y).project(cam); return [(p.x * 0.5 + 0.5) * 1080, (0.5 - p.y * 0.5) * 1920]; },
    update(t) {
      const shot = frameCam(t), macro = t >= T.macro[0] && t < T.pull + 0.25, day = smooth(seg(t, T.open - 0.01, T.open + 0.55));
      G.exposure.value = lerp(0.5, 1, day); G.tint.value.setRGB(lerp(1.25, 1.02, day), 1.0, lerp(0.62, 0.97, day));
      G.shine.value = macro ? 0.2 : 0.09;
      // a band of light runs over the food at every new shot
      const starts = [T.open + 0.9, T.macro[0], T.macro[1], T.macro[2], T.feast + 0.3, T.price, T.cta + 0.9]; let sw = -999, sk = 0;
      for (const s of starts) if (t >= s && t < s + 1.3) { const u = (t - s) / 1.3; sw = lerp(200, 900, u); sk = Math.sin(u * Math.PI) * (macro ? 0.34 : 0.5); }
      G.sweep.value = sw; G.sweepK.value = sk;

      bowls.forEach(({ grp, c, s }, k) => {
        const l = T.land[k], u = seg(t, l - 0.55, l), fall = 1 - u * u * u * 0.4 - u * u * 0.6, after = t - l;
        grp.visible = t >= l - 0.55;
        const squash = after > 0 ? Math.exp(-after * 9) * Math.cos(after * 26) : 0;
        grp.position.set(c.x, c.y + fall * 3.6, c.z + fall * 5.5);
        grp.scale.set(1 + squash * 0.07, 1 - squash * 0.1, 1); grp.rotation.z = fall * (k % 2 ? 0.34 : -0.34);
        G.shadows.value[k].set(s.center[0] + 6, s.center[1] + s.box.h * 0.2, s.box.w * 0.55, t > l - 0.55 ? u * u * 0.5 * (after > 0 ? Math.max(0.12, 1 - after * 3) : 1) : 0);
      });

      for (const b of bokeh) { b.s.position.set(b.x + Math.sin(t * 0.4 + b.ph) * 0.25, b.y + ((t * 0.12 + b.ph) % 1.2), b.z); b.s.scale.set(b.size, b.size, 1); b.s.material.opacity = (0.16 + 0.12 * Math.sin(t * 1.6 + b.ph * 3)) * day; }
      const rising = smooth(seg(t, T.open + 0.5, T.open + 1.6));
      for (const p of steam) p.v.set(t, cam, p.at.x, p.at.y - 0.1, p.at.z + 0.45, p.w * (macro ? 0.8 : 1), p.h * (macro ? 0.8 : 1), rising * (macro ? 0.3 : 0.5));
      for (const p of burst) { const u = seg(t, T.open + p.d, T.open + p.d + 1.7), e = outCubic(u); p.v.set(t, cam, centre.x + p.x * (1 + e * 0.35), centre.y - 1.6 + e * 1.4, centre.z + 1.3, 2.4 + e * 1.6, 3.2 + e * 3, u > 0 && u < 1 ? (1 - u) ** 1.3 * 1.1 * smooth(seg(u, 0, 0.08)) : 0); }
      for (const p of puffs) {
        const u = seg(t, T.open + p.d, T.open + p.d + 1.3), e = outCubic(u);
        p.s.visible = u > 0 && u < 1;
        p.s.position.set(centre.x + Math.cos(p.a) * p.q * e, centre.y + Math.sin(p.a) * p.q * e * 0.9 + p.up * 1.6 * e, centre.z + 1.4 + e * 1.5);
        const size = p.size * (0.4 + e * 1.1); p.s.scale.set(size, size, 1); p.s.material.opacity = (1 - u) ** 1.5 * 0.75 * smooth(seg(u, 0, 0.1));
      }
      for (const g of glints) {
        const w = Math.max(0, Math.sin(t * g.f * 2 + g.ph)) ** 14, on = seg(t, T.open + 1.4, T.open + 2) * (macro ? 1 : 0.7);
        const s = (macro ? 0.3 : 0.42) * (0.3 + w); g.s.scale.set(s, s, 1); g.s.material.opacity = w * on * 0.9;
      }
      for (const [i, p] of petals.entries()) {
        const u = seg(t, T.open + p.delay, T.open + p.delay + 0.66), e = u * u * (3 - 2 * u), out = p.R + e * e * 2.6, wob = Math.sin(t * 8 + i * 2) * 0.012 * (1 - e);
        p.pivot.visible = t < T.open + p.delay + 0.74;
        p.pivot.position.set(centre.x + Math.cos(p.a) * out, centre.y + Math.sin(p.a) * out * 1.12, p.z - e * 0.6);
        p.arm.rotation.x = e * 2.15 + Math.sin(e * Math.PI) * 0.14 + wob; p.under.visible = e < 0.3;
      }
      return { scene, camera: cam, focus: shot.dist, aperture: macro ? 24 : t < T.open + 2 ? 18 : 15, grade: { exposure: 1, sat: 1.1, contrast: 0.2, warm: 0.035, vignette: macro ? 0.34 : 0.22 } };
    },
  };
}
