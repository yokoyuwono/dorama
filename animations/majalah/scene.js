// "LAHAP": a food magazine that comes alive. The dish on its cover rises off the paper and steams,
// and every page is turned like a real one.
import * as THREE from "three";
import { canvas, clamp, inOut, lerp, seg } from "../util.js";
import { plume } from "../buka-bungkus/asap.js";
import { DUR, T, TURN } from "./waktu.mjs";
import { makePages } from "./halaman.js";

THREE.ColorManagement.enabled = false; // what the 2D pages paint is what reaches the screen
const q = new URLSearchParams(location.search), json = async (u) => (await fetch(u)).json();
const [data, man] = await Promise.all([json(q.get("data")), json(q.get("foto"))]);
const base = q.get("foto").replace(/[^/]+$/, ""), image = async (name) => { const i = new Image(); i.src = base + name; await i.decode(); return i; };
const [photo, cut, soft, depth] = await Promise.all([man.photo, man.cut, man.soft, man.depth].map(image));
await Promise.all(["400 100px Abril", "italic 400 100px Instrument", "800 30px InterX"].map((f) => document.fonts.load(f)));

const pages = makePages({ data, man, photo, cut, soft }), th = pages.th;
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.setSize(1080, 1920, false); gl.outputColorSpace = THREE.LinearSRGBColorSpace;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(30, 1080 / 1920, 1, 300);
const D = 9.6 / Math.tan((15 * Math.PI) / 180); // at this distance a page fills the frame exactly
const out = document.getElementById("out").getContext("2d", { alpha: false });
const texture = (img) => { const t = new THREE.Texture(img); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t; };

/* ---------- paper ---------- */
const COLS = 96, ROWS = 8, WIDE = 10.8, ROLL = 1.25, SKEW = 2.6; // width of a page, radius of the roll, lean of the fold
function sheet() {
  const g = canvas(1080, 1920), map = new THREE.CanvasTexture(g.canvas); map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; map.anisotropy = 8;
  const geo = new THREE.PlaneGeometry(WIDE, 19.2, COLS, ROWS), n = geo.attributes.position.count;
  geo.setAttribute("lum", new THREE.BufferAttribute(new Float32Array(n).fill(1), 1)); geo.setAttribute("gloss", new THREE.BufferAttribute(new Float32Array(n), 1));
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { map: { value: map }, back: { value: new THREE.Color(th.paper) } },
    vertexShader: "attribute float lum, gloss; varying vec2 u; varying float l, s; void main(){ u = uv; l = lum; s = gloss; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "uniform sampler2D map; uniform vec3 back; varying vec2 u; varying float l, s; void main(){ vec3 c = texture2D(map, u).rgb; if (!gl_FrontFacing) c = mix(back, c, 0.09); gl_FragColor = vec4(c * l + s, 1.0); }",
  }));
  mesh.frustumCulled = false; scene.add(mesh);
  return { g, map, mesh, drawn: "" };
}
const top = sheet(), under = sheet();
function paint(s, page, t, lifted) { pages.draw[page](s.g, t, lifted); s.map.needsUpdate = true; }

// peel a sheet off: the fold travels from its right edge to past its left one, the lower corner first, and what has
// passed the fold rolls over it. p runs from 0 (flat) to 1 (gone). Returns how far right the sheet still reaches.
function curl(s, p) {
  const geo = s.mesh.geometry, pos = geo.attributes.position, lum = geo.attributes.lum, gloss = geo.attributes.gloss, bend = Math.sin(Math.PI * clamp(p));
  let reach = -WIDE / 2;
  for (let r = 0; r <= ROWS; r++) {
    const fold = lerp(WIDE + SKEW / 2, -ROLL * 1.7, p) - (r / ROWS - 0.5) * SKEW * bend;
    for (let c = 0; c <= COLS; c++) {
      const u = (c / COLS) * WIDE, a = (u - fold) / ROLL, i = r * (COLS + 1) + c;
      let x = u, z = 0, l = 1, g = 0;
      if (a <= 0) l = 1 - 0.3 * bend * Math.exp((u - fold) / 0.8); // the roll shades the flat part beside it
      else if (a < Math.PI) { x = fold + ROLL * Math.sin(a); z = ROLL * (1 - Math.cos(a)); l = 0.6 + 0.4 * Math.abs(Math.cos(a)); g = 0.17 * Math.exp(-(((a - 2.1) * 1.9) ** 2)); }
      else { x = fold - (u - fold - Math.PI * ROLL); z = 2 * ROLL; l = 0.94; }
      x -= WIDE / 2;
      pos.setXYZ(i, x, pos.getY(i), z + (p > 0 ? 0.05 : 0)); lum.setX(i, l); gloss.setX(i, g);
      reach = Math.max(reach, (x * D) / (D - z));
    }
  }
  pos.needsUpdate = lum.needsUpdate = gloss.needsUpdate = true;
  return reach;
}
const cast = new THREE.Mesh(new THREE.PlaneGeometry(10.8, 19.2), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: { edge: { value: 0 }, k: { value: 0 } },
  vertexShader: "varying float x; void main(){ x = position.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "uniform float edge, k; varying float x; void main(){ float d = x - edge; gl_FragColor = vec4(0.0, 0.0, 0.0, k * (d > 0.0 ? exp(-d / 1.1) : 1.0)); }",
}));
cast.position.z = 0.02; scene.add(cast);

/* ---------- the dish, off the page ---------- */
const food = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 180, 180), new THREE.ShaderMaterial({
  transparent: true, uniforms: { map: { value: texture(cut) }, deep: { value: texture(depth) }, relief: { value: 0 } },
  vertexShader: "uniform sampler2D deep; uniform float relief; varying vec2 u; void main(){ u = uv; vec3 p = position; p.z += relief * (texture2D(deep, uv).r - 0.45); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }",
  fragmentShader: "uniform sampler2D map; varying vec2 u; void main(){ vec4 c = texture2D(map, u); if (c.a < 0.03) discard; gl_FragColor = c; }",
}));
const shade = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: texture(soft), transparent: true, depthWrite: false }));
food.renderOrder = 3; shade.renderOrder = 2; scene.add(shade, food);
const steam = [-0.24, -0.02, 0.2, 0.34].map((off, i) => ({ off, p: plume(scene, [1, 0.99, 0.96], i + 2, 1.35) }));

/* ---------- the magazine as an object, seen only while it swings in ---------- */
const desk = new THREE.Group(); scene.add(desk);
const flat = (w, h, color, x, y, z, opacity = 1) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity })); m.position.set(x, y, z); desk.add(m); return m; };
flat(90, 120, new THREE.Color(th.bg).multiplyScalar(0.34), 0, 0, -3.4);
for (let i = 6; i >= 0; i--) flat(10.8 + i * 0.16, 19.2 + i * 0.16, new THREE.Color(0, 0, 0), 0.5, -0.6, -1.5 - i * 0.02, 0.09);
for (let i = 5; i >= 1; i--) flat(10.8, 19.2, new THREE.Color(th.paper).multiplyScalar(i % 2 ? 0.93 : 0.8), i * 0.035, -i * 0.035, -i * 0.11);

/* ---------- time ---------- */
const liftOf = (page, t) => (page === 0 ? inOut(seg(t, T.lift, T.lift + 0.6)) * (1 - inOut(seg(t, T.drop, T.drop + 0.34))) : page === 3 ? inOut(seg(t, T.price - 0.1, T.price + 0.7)) : 0);
const pageAt = (t) => T.turns.filter((s) => t >= s).length;

function pose(t, page) {
  const turning = page > 0 && t < T.turns[page - 1] + TURN, L = turning ? 0 : liftOf(page, t);
  // paper
  top.mesh.visible = turning; cast.visible = turning;
  if (turning) {
    const u = clamp((t - T.turns[page - 1]) / TURN), p = inOut(u) * 0.65 + u * 0.35, reach = curl(top, p);
    cast.material.uniforms.edge.value = reach; cast.material.uniforms.k.value = 0.36 * Math.sin(Math.PI * p);
  }
  // camera: swings in at the start, then drifts while the dish is in the air
  const inn = inOut(seg(t, 0, 0.95)), yaw = -0.34 * (1 - inn) + Math.sin((t - T.lift) * 1.6) * 0.07 * L, pitch = 0.18 * (1 - inn) - 0.05 * L, dist = D * (1 + 0.11 * (1 - inn));
  camera.position.set(dist * Math.sin(yaw) * Math.cos(pitch), -dist * Math.sin(pitch), dist * Math.cos(yaw) * Math.cos(pitch));
  camera.lookAt(0, 0, 0); camera.rotation.z += 0.05 * (1 - inn);
  desk.visible = t < 1.1;
  under.mesh.scale.setScalar(1 + 0.05 * L); // so the drifting camera never looks past the paper
  // the dish
  food.visible = shade.visible = L > 0.001;
  const r = pages.food[page === 3 ? "pesan" : "cover"], w = r.w / 100, h = r.h / 100, cx = (r.x + r.w / 2 - 540) / 100, cy = (960 - r.y - r.h / 2) / 100, high = page === 3 ? 1.4 : 2.7, deep = page === 3 ? 1.2 : 1.9, up = page === 3 ? 0.08 : 0.42; // the far side of the dish must stay in front of the paper
  if (food.visible) {
    food.position.set(cx, cy + up * L, 0.05 + high * L); food.scale.set(w, h, 1);
    food.rotation.set(-0.1 * L, Math.sin((t - T.lift) * 1.9) * 0.12 * L, 0);
    food.material.uniforms.relief.value = deep * L;
    const s = pages.soften(r), grow = 1 + 0.05 * L;
    shade.position.set((s.x + s.w / 2 - 540 + 16) / 100 + 0.5 * L, (960 - s.y - s.h / 2 - 34) / 100 - 0.75 * L, 0.03); shade.scale.set((s.w / 100) * grow, (s.h / 100) * grow, 1);
    shade.material.opacity = 0.5 - 0.08 * L;
  }
  steam.forEach(({ off, p }, i) => p.set(t + i * 1.7, camera, cx + off * w, cy - h * 0.14, high * L + 1.1, 3.6, 6.4 + (i % 2), data.steam === false ? 0 : 0.5 * L));
}

window.DUR = DUR;
window.frame = (t, fps = 30) => {
  const page = pageAt(t), turning = page > 0 && t < T.turns[page - 1] + TURN;
  // the page leaving keeps the look it had when it was grabbed
  if (turning && top.drawn !== String(page - 1)) { paint(top, page - 1, T.turns[page - 1], false); top.drawn = String(page - 1); }
  paint(under, page, t, !turning && liftOf(page, t) > 0.001);
  const n = turning ? 12 : 1; // a turning page is exposed many times, like a real shutter
  for (let i = 0; i < n; i++) {
    pose(Math.min(DUR - 1e-3, t + ((i / n) * 0.6) / fps), page);
    gl.render(scene, camera);
    out.globalAlpha = 1 / (i + 1); out.drawImage(gl.domElement, 0, 0);
  }
  out.globalAlpha = 1;
};
window.ready = true;
