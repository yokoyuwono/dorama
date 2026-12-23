import * as THREE from "three";
import { Font } from "three/addons/loaders/FontLoader.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { clamp, seg, lerp, smooth, outCubic, inOut, spring, rng, canvas, rupiah } from "../util.js";
import { makeGlass, wipeAt, WIPE, HAND } from "./glass.js";

// 96 BPM, 24 beats = 15 s; sound.mjs uses the same clock.
export const BEAT = 0.625, DUR = 15;
const W = 1080, H = 1920, T = { through: [4.3, 5.02], name: 5, items: [7.5, 8.75, 10], lime: 11.25, end: 12.5 };
const q = new URLSearchParams(location.search), json = async (u) => (await fetch(u)).json();
const [data, relief, fontJson] = await Promise.all([json(q.get("data")), json(q.get("relief")), json("shrikhand.json")]);
await Promise.all([document.fonts.load('80px "Gochi Hand"'), document.fonts.load('80px "Shrikhand"')]);
const font = new Font(fontJson), photo = await new THREE.TextureLoader().loadAsync(q.get("warna")); photo.colorSpace = THREE.SRGBColorSpace; photo.anisotropy = 4;

const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.setSize(W, H, false); gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, W / H, 0.1, 60);
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c.canvas ?? c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
const V = (x, y, z) => new THREE.Vector3(x, y, z), SOUP = relief.soup;

/* ---------- light ---------- */
{ // warm bulbs and a cool street, for reflections only
  const c = canvas(512, 256), g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, "#0b1018"); g.addColorStop(0.5, "#1c2530"); g.addColorStop(1, "#140d08"); c.fillStyle = g; c.fillRect(0, 0, 512, 256); const r = rng(3);
  for (let i = 0; i < 16; i++) { const x = r() * 512, y = 40 + r() * 80, s = 6 + r() * 16, b = c.createRadialGradient(x, y, 0, x, y, s); b.addColorStop(0, "#fff3d0"); b.addColorStop(0.5, i % 4 ? "#ffb252" : "#8fc7ff"); b.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = b; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
  c.fillStyle = "#ffe2b0"; c.fillRect(214, 18, 84, 16); const t = tex(c); t.mapping = THREE.EquirectangularReflectionMapping; const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromEquirectangular(t).texture; scene.environmentIntensity = 0.55;
}
const hemi = new THREE.HemisphereLight(0xfffaf2, 0x5a4a3a, 0.95); scene.add(hemi);
const lamp = new THREE.SpotLight(0xffeed6, 60, 14, 0.62, 0.75, 1.7); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.radius = 5; lamp.shadow.bias = -0.0006; lamp.shadow.camera.near = 1; lamp.shadow.camera.far = 9; scene.add(lamp, lamp.target);
const signGlow = new THREE.PointLight(0xffa640, 0, 7, 1.6); signGlow.position.set(0, 1.5, -1.25); scene.add(signGlow);
const street = new THREE.DirectionalLight(0x7fb0ff, 0.35); street.position.set(-4, 2.5, -3); scene.add(street);

/* ---------- table ---------- */
{
  const S = 1024, c = canvas(S, S), b = canvas(S, S), r = rng(21), N = 6; b.fillStyle = "#808080"; b.fillRect(0, 0, S, S);
  for (let p = 0; p < N; p++) { const x0 = (p * S) / N, w = S / N, l = 20 + r() * 8; c.fillStyle = `hsl(${22 + r() * 6} 48% ${l}%)`; c.fillRect(x0, 0, w, S);
    for (let k = 0; k < 150; k++) { const x = x0 + r() * w, a = r() * 0.24, ph = r() * 9, am = 1 + r() * 5; for (const [q2, col] of [[c, r() > 0.45 ? `rgba(28,11,4,${a})` : `rgba(214,140,76,${a * 0.6})`], [b, `rgba(${r() > 0.5 ? "0,0,0" : "255,255,255"},${a * 0.5})`]]) { q2.strokeStyle = col; q2.lineWidth = 0.6 + r() * 2.4; q2.beginPath(); for (let y = 0; y <= S; y += 24) q2.lineTo(clamp(x + Math.sin(y * 0.006 + ph) * am * 3 + Math.sin(y * 0.021 + ph) * am * 0.5, x0, x0 + w), y); q2.stroke(); } }
    for (const q2 of [c, b]) { q2.fillStyle = "rgba(10,4,2,.9)"; q2.fillRect(x0 - 2, 0, 5, S); } }
  // rings and wet marks make the varnish catch light unevenly
  const w = canvas(512, 512); w.fillStyle = "#6e6e6e"; w.fillRect(0, 0, 512, 512); for (let i = 0; i < 260; i++) { const x = r() * 512, y = r() * 512, s = 3 + r() ** 3 * 60, g = w.createRadialGradient(x, y, 0, x, y, s), d = r() > 0.55; g.addColorStop(0, d ? "rgba(20,20,20,.5)" : "rgba(170,170,170,.28)"); g.addColorStop(1, "rgba(110,110,110,0)"); w.fillStyle = g; w.fillRect(x - s, y - s, 2 * s, 2 * s); }
  const map = tex(c), bump = tex(b, false), rough = tex(w, false); for (const t of [map, bump, rough]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.4); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(9, 0.16, 6.2), new THREE.MeshStandardMaterial({ map, bumpMap: bump, bumpScale: 1.4, roughnessMap: rough, roughness: 1, metalness: 0 })); top.position.set(0, -0.08, 0.3); top.receiveShadow = true; scene.add(top);
}

/* ---------- the dish: the seller's photo as a relief ---------- */
const drips = Array.from({ length: 7 }, (_, i) => { const r = rng(60 + i); return { t: T.lime + 0.34 + i * 0.13, x: -0.33 + (r() - 0.5) * 0.24, z: 0.36 + (r() - 0.5) * 0.16 }; });
const dishU = { time: { value: 0 }, soup: { value: SOUP }, drops: { value: drips.map((d) => new THREE.Vector4(d.x, d.z, d.t + 0.36, 0)) } };
{
  const [GX, GY] = relief.size, gw = Math.ceil(GX / 2), gh = Math.ceil(GY / 2), n = gw * gh, pos = new Float32Array(n * 3); // half the grid is plenty for the shape, the photo keeps the detail
  const AL = canvas(GX, GY), [rx, ry, rw, rh] = relief.uv; AL.drawImage(photo.image, rx, ry, rw, rh); const al = AL.getImageData(0, 0, GX, GY).data, solid = (x, y) => { for (let b = -1; b < 4; b++) for (let a = -1; a < 4; a++) if ((al[(clamp(y * 2 + b, 0, GY - 1) * GX + clamp(x * 2 + a, 0, GX - 1)) * 4 + 3] ?? 0) > 8) return true; return false; };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let c = 0; c < 3; c++) pos[(y * gw + x) * 3 + c] = relief.pos[(Math.min(GY - 1, y * 2) * GX + Math.min(GX - 1, x * 2)) * 3 + c];
  const uv = new Float32Array(n * 2), nor = new Float32Array(n * 3), idx = new Uint32Array((gw - 1) * (gh - 1) * 6), [ox, oy, uw, uh] = relief.uv; let k = 0;
  const at = (x, y) => { const i = (clamp(y, 0, gh - 1) * gw + clamp(x, 0, gw - 1)) * 3; return [pos[i], pos[i + 1], pos[i + 2]]; };
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const i = y * gw + x; uv[i * 2] = (Math.min(GX - 1, x * 2) + 0.5 - ox) / uw; uv[i * 2 + 1] = 1 - (Math.min(GY - 1, y * 2) + 0.5 - oy) / uh; const a = at(x - 2, y), b = at(x + 2, y), c = at(x, y - 2), d = at(x, y + 2), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - c[0], d[1] - c[1], d[2] - c[2]]; let N = [v[1] * u[2] - v[2] * u[1], v[2] * u[0] - v[0] * u[2], v[0] * u[1] - v[1] * u[0]]; const l = Math.hypot(...N) || 1; N = N.map((s) => s / l); N[1] += 0.55; const m = Math.hypot(...N); nor.set(N.map((s) => s / m), i * 3); }
  for (let y = 0; y < gh - 1; y++) for (let x = 0; x < gw - 1; x++) { if (!solid(x, y) || [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => relief.outer[Math.min(GY - 1, (y + b) * 2) * GX + Math.min(GX - 1, (x + a) * 2)] === "1")) continue; const a = y * gw + x; idx.set([a, a + gw, a + 1, a + 1, a + gw, a + gw + 1], k); k += 6; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx.slice(0, k), 1));
  const m = new THREE.MeshStandardMaterial({ map: photo, roughness: 0.6, color: 0xf4faff, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, envMapIntensity: 0.55 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, dishU);
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vW; varying vec3 vWN;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvW=position; vWN=normal;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vW; varying vec3 vWN; uniform float time,soup; uniform vec4 drops[7]; float gWet;
float wave(vec2 p){ float h=sin(p.x*21.+time*1.7)*sin(p.y*17.-time*1.3)*.5+sin(p.x*9.-time*.9+p.y*13.)*.5; h*=.0016; for(int i=0;i<7;i++){float a=time-drops[i].z; if(a>0.&&a<1.6){float r=length(p-drops[i].xy); h+=.0065*sin(r*62.-a*21.)*exp(-a*2.6)*exp(-pow((r-a*.33)*9.,2.));}} return h; }`)
      .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
gWet=(1.-smoothstep(.02,.055,abs(vW.y-soup)))*smoothstep(.72,.9,normalize(vWN).y)*(1.-smoothstep(.80,.9,length(vW.xz)));
if(gWet>.01){ vec2 e=vec2(.004,0.); vec3 r=vec3(-(wave(vW.xz+e.xy)-wave(vW.xz-e.xy))/.008,1.,-(wave(vW.xz+e.yx)-wave(vW.xz-e.yx))/.008); normal=normalize(mix(normal,normalize((viewMatrix*vec4(normalize(r),0.)).xyz),gWet)); }`)
      .replace("#include <roughnessmap_fragment>", "float roughnessFactor=roughness; { float w=(1.-smoothstep(.02,.055,abs(vW.y-soup)))*smoothstep(.72,.9,normalize(vWN).y); roughnessFactor=mix(roughness,.25,w); }")
      .replace("#include <map_fragment>", `#include <map_fragment>
{ float w=(1.-smoothstep(.02,.055,abs(vW.y-soup)))*smoothstep(.72,.9,normalize(vWN).y); if(w>.01){ vec2 e=vec2(.004,0.); vec2 gd=vec2(wave(vW.xz+e.xy)-wave(vW.xz-e.xy),wave(vW.xz+e.yx)-wave(vW.xz-e.yx))/.008; diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(map,vMapUv+gd*vec2(.05,-.05)).rgb*(1.+clamp(gd.x+gd.y,-.4,.6)*.35),w); } }`); };
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = false; scene.add(mesh);
  if (relief.shell) { // outer wall: a true round bowl wearing the photo
    const { na, nh, xyz, nor: nn, uv: q } = relief.shell, [cx, cy, cw, ch] = relief.crop, t = new Float32Array(q.length), I2 = []; for (let i = 0; i < q.length; i += 2) { t[i] = (((q[i] - cx) / cw) * (GX - 1) + 0.5 - ox) / uw; t[i + 1] = 1 - (((q[i + 1] - cy) / ch) * (GY - 1) + 0.5 - oy) / uh; }
    for (let h = 0; h < nh; h++) for (let a = 0; a < na; a++) { const i = h * (na + 1) + a; if (h >= 16 && Math.abs((a / na) * 2 - 1) * Math.PI > 1.62) continue; I2.push(i, i + 1, i + na + 1, i + 1, i + na + 2, i + na + 1); }
    const b = new THREE.BufferGeometry(); b.setAttribute("position", new THREE.BufferAttribute(new Float32Array(xyz), 3)); b.setAttribute("uv", new THREE.BufferAttribute(t, 2)); b.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(nn), 3)); b.setIndex(I2); scene.add(new THREE.Mesh(b, new THREE.MeshStandardMaterial({ map: photo, color: 0xf4faff, roughness: 0.3, envMapIntensity: 0.6 })));
  }
  // clean bowl shape that only casts the shadow
  const rim = relief.rim, [r0, pw] = relief.foot ?? [0.6, 0.5], prof = [0, 0.05, 0.15, 0.3, 0.5, 0.75, 1].map((h) => new THREE.Vector2(r0 + (1 - r0) * h ** pw - 0.02, h * rim)); prof.unshift(new THREE.Vector2(0, 0));
  const ghost = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); ghost.castShadow = true; scene.add(ghost);
}
const dishPoint = ([u, v]) => { const [cx, cy, cw, ch] = relief.crop, x = Math.round(clamp((u - cx) / cw) * (relief.size[0] - 1)), y = Math.round(clamp((v - cy) / ch) * (relief.size[1] - 1)), i = (y * relief.size[0] + x) * 3; return V(...relief.pos.slice(i, i + 3)); };

/* ---------- acrylic sign letters, lit from inside ---------- */
const signs = [];
function sign(str, size, { depth = size * 0.26, tint = 0xffc25a, side = 0x7a1410 } = {}) {
  const g = new THREE.Group(), face = new THREE.MeshStandardMaterial({ color: 0x8a7a66, emissive: tint, emissiveIntensity: 0, roughness: 0.35 }), edge = new THREE.MeshStandardMaterial({ color: side, roughness: 0.4, emissive: 0xff5a10, emissiveIntensity: 0 });
  const plate = new THREE.MeshStandardMaterial({ color: tint === 0xc9f26a ? 0x0d2a12 : 0x3a0a08, roughness: 0.45 }); let x = 0; const letters = []; for (const ch of str) { const gd = font.data.glyphs[ch] ?? font.data.glyphs[" "], adv = (gd.ha * size) / font.data.resolution; if (ch !== " ") { const geo = new TextGeometry(ch, { font, size, depth, curveSegments: 8, bevelEnabled: true, bevelSize: size * 0.022, bevelThickness: size * 0.03, bevelSegments: 2 }); const m = new THREE.Mesh(geo, [face.clone(), edge.clone()]); m.position.x = x; m.castShadow = true; letters.push(m); g.add(m); const pl = new THREE.Mesh(new TextGeometry(ch, { font, size, depth: size * 0.05, curveSegments: 6, bevelEnabled: true, bevelSize: size * 0.085, bevelThickness: size * 0.02, bevelSegments: 2 }), plate); pl.position.set(0, 0, -size * 0.09); m.add(pl); } x += adv; }
  for (const m of letters) m.position.x -= x / 2; const s = { g, letters, width: x, size, set(power) { letters.forEach((m, i) => { const p = typeof power === "function" ? power(i, letters.length) : power; m.material[0].emissiveIntensity = 1.75 * p; m.material[1].emissiveIntensity = 0.16 * p; }); } };
  scene.add(g); signs.push(s); return s;
}
const fitSign = (str, w, max, o) => { let x = 0; for (const c of str) x += (font.data.glyphs[c]?.ha ?? 300) / font.data.resolution; return sign(str, Math.min(max, w / x), o); };
const nameS = [fitSign(data.name[0], 1.95, 0.74), fitSign(data.name[1] ?? " ", 1.95, 0.74)];
nameS[0].g.position.set(0, 1.60, -1.5); nameS[1].g.position.set(0, 0.88, -1.38);
const items = data.items.map((it) => { const p = dishPoint(it.at), s = fitSign(it.word, 0.78, 0.24, { tint: 0xffd070 }); return { ...it, p, s }; });
const squeeze = [fitSign(data.squeeze[0], 1.45, 0.34, { tint: 0xc9f26a, side: 0x1c5a22 }), fitSign(data.squeeze[1], 1.45, 0.34, { tint: 0xc9f26a, side: 0x1c5a22 })];
squeeze[0].g.position.set(0, 1.72, -1.25); squeeze[1].g.position.set(0, 1.26, -1.2);
const price = fitSign(rupiah(data.price), 1.9, 0.6, { tint: 0xffc24a }); price.g.position.set(0, 1.42, -1.36);

/* ---------- menu board on chains ---------- */
const board = new THREE.Group(); let bulbs = [];
{
  const c = canvas(1200, 900), r = rng(8), g = c.createLinearGradient(0, 0, 0, 900); g.addColorStop(0, "#173b34"); g.addColorStop(1, "#0e2925"); c.fillStyle = g; c.fillRect(0, 0, 1200, 900);
  for (let i = 0; i < 500; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.03})`; c.fillRect(r() * 1200, r() * 900, 40 + r() * 260, 1 + r() * 2); }
  c.textAlign = "center"; c.fillStyle = "#ffe9bf"; const put = (s, y, max, w) => { let z = max; do c.font = `${z}px Shrikhand`; while (c.measureText(s).width > w && (z -= 4) > 20); c.fillText(s, 600, y); }; put(data.shop, 178, 138, 1000);
  c.strokeStyle = "rgba(255,214,140,.7)"; c.lineWidth = 5; c.beginPath(); c.moveTo(170, 228); c.quadraticCurveTo(600, 252, 1030, 228); c.stroke();
  c.fillStyle = "#ffe9bf"; put(data.info, 655, 78, 900); c.fillStyle = "#d8301c"; c.beginPath(); c.roundRect(150, 700, 900, 150, 40); c.fill(); c.fillStyle = "#fff3d6"; put(data.cta, 805, 104, 820);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.72, 2.04, 0.08), [0, 1, 2, 3, 4, 5].map((i) => (i === 4 ? new THREE.MeshStandardMaterial({ map: tex(c), emissiveMap: tex(c), emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.55 }) : new THREE.MeshStandardMaterial({ color: 0x5a3418, roughness: 0.6 })))); panel.castShadow = true; board.add(panel);
  const wood = new THREE.MeshStandardMaterial({ color: 0x8a4f22, roughness: 0.5 }); for (const [x, y, w, h] of [[0, 1.05, 2.9, 0.12], [0, -1.05, 2.9, 0.12], [-1.4, 0, 0.12, 2.2], [1.4, 0, 0.12, 2.2]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), wood); m.position.set(x, y, 0.02); m.castShadow = true; board.add(m); }
  const iron = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 1, roughness: 0.35 }); for (const x of [-1, 1]) for (let i = 0; i < 26; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 6, 12), iron); m.scale.y = 1.5; m.position.set(x, 1.16 + i * 0.105, 0); m.rotation.y = i % 2 ? Math.PI / 2 : 0.2; board.add(m); }
  const spots = []; for (let i = 0; i <= 10; i++) spots.push([-1.4 + i * 0.28, 1.05], [-1.4 + i * 0.28, -1.05]); for (let i = 1; i < 8; i++) spots.push([-1.4, -1.05 + i * 0.2625], [1.4, -1.05 + i * 0.2625]);
  for (const [x, y] of spots) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffd48a })); m.position.set(x, y, 0.13); board.add(m); bulbs.push({ m, k: Math.round((Math.atan2(y, x) / Math.PI) * 18 + 18) }); }
  board.scale.setScalar(0.83); scene.add(board);
}

/* ---------- things on the table ---------- */
const lathe = (pts, mat, x, z, s = 1) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 40), mat); m.position.set(x, 0, z); m.scale.setScalar(s); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
const std = (o) => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, ...o });
lathe([[0, 0], [0.17, 0], [0.18, 0.04], [0.18, 0.5], [0.15, 0.62], [0.065, 0.74], [0.06, 0.92]], std({ color: 0x1a0905, roughness: 0.12 }), -1.42, -0.98); lathe([[0.075, 0.9], [0.08, 1.0], [0.03, 1.03], [0.02, 1.12], [0, 1.12]], std({ color: 0xc3161a, roughness: 0.35 }), -1.42, -0.98); lathe([[0.183, 0.12], [0.183, 0.42]], std({ color: 0xe8b53a, roughness: 0.6 }), -1.42, -0.98);
lathe([[0, 0.02], [0.14, 0.02], [0.16, 0], [0.24, 0.1], [0.3, 0.22], [0.285, 0.225], [0.22, 0.1], [0, 0.08]], std({ color: 0xe9e3d6, roughness: 0.3 }), 1.42, 0.62); { const c = canvas(256, 256), r = rng(4); c.fillStyle = "#a81408"; c.fillRect(0, 0, 256, 256); for (let i = 0; i < 700; i++) { c.fillStyle = ["#d42a10", "#7c0a04", "#ef7a2a", "#f0c060"][i % 9 === 0 ? 3 : i % 3]; c.beginPath(); c.ellipse(r() * 256, r() * 256, 1 + r() * 6, 1 + r() * 3, r() * 3, 0, 7); c.fill(); } const m = new THREE.Mesh(new THREE.CircleGeometry(0.255, 32), std({ map: tex(c), bumpMap: tex(c, false), bumpScale: 3, roughness: 0.25 })); m.rotation.x = -Math.PI / 2; m.position.set(1.42, 0.17, 0.62); scene.add(m); }
{ // tin spoon
  const g = new THREE.SphereGeometry(0.17, 28, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); g.scale(0.72, 0.34, 1); const tin = std({ color: 0xdadada, metalness: 1, roughness: 0.2 }), a = new THREE.Mesh(g, tin), h = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.95, 4, 10), tin), s = new THREE.Group(); a.position.y = 0.065; h.rotation.x = Math.PI / 2 - 0.05; h.scale.set(1.3, 1, 0.5); h.position.set(0, 0.075, 0.66); s.add(a, h); s.position.set(-1.12, 0, 1.0); s.rotation.y = 0.5; s.traverse((m) => (m.castShadow = true)); scene.add(s);
}

/* ---------- night behind the stall ---------- */
const bokeh = [];
{
  const c = canvas(540, 540), g = c.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, "#060b14"); g.addColorStop(0.55, "#132235"); g.addColorStop(1, "#20160f"); c.fillStyle = g; c.fillRect(0, 0, 540, 540); const r = rng(14); for (let i = 0; i < 26; i++) { const x = r() * 540, y = 150 + r() * 300, s = 40 + r() * 90, b = c.createRadialGradient(x, y, 0, x, y, s), k = ["255,160,60", "70,140,200", "255,90,50"][i % 3]; b.addColorStop(0, `rgba(${k},.24)`); b.addColorStop(1, `rgba(${k},0)`); c.fillStyle = b; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 18), new THREE.MeshBasicMaterial({ map: tex(c) })); m.position.set(0, 0, -9); scene.add(m);
  const d = canvas(128, 128), e = d.createRadialGradient(64, 64, 0, 64, 64, 62); e.addColorStop(0, "rgba(255,255,255,.62)"); e.addColorStop(0.8, "rgba(255,255,255,.72)"); e.addColorStop(0.93, "rgba(255,255,255,1)"); e.addColorStop(1, "rgba(255,255,255,0)"); d.fillStyle = e; d.fillRect(0, 0, 128, 128); const t = tex(d);
  for (let i = 0; i < 64; i++) { const z = -3.6 - r() * 5, col = new THREE.Color([0xffa53a, 0xffc878, 0xff6a30, 0x6fb7e8, 0xffe0a8][Math.floor(r() * 5)]), p = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, color: col, transparent: true, opacity: 0.1 + r() * 0.4, blending: THREE.AdditiveBlending, depthWrite: false })); p.position.set((r() - 0.5) * 11, -1.2 + r() * 4.6, z); p.scale.setScalar(0.14 + r() * 0.5); scene.add(p); bokeh.push({ p, o: Math.min(0.75, p.material.opacity * 1.35), ph: r() * 9 }); }
}
const rainU = { time: { value: 0 }, amt: { value: 0.12 } };
for (const [z, k] of [[-2.7, 1], [-4.4, 1.6]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(9, 8), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...rainU, k: { value: k } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 u;uniform float time,k,amt;float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}void main(){vec2 p=vec2(u.x*150.*k+u.y*6.,u.y*3.*k);float c=floor(p.x);p.y+=time*(4.5+h(vec2(c,1.))*2.)+h(vec2(c,2.))*9.;float on=step(.72,h(vec2(c,floor(p.y))));float f=fract(p.y);float s=on*smoothstep(0.,.1,f)*smoothstep(.55,.12,f)*smoothstep(.5,.1,abs(fract(p.x)-.5));gl_FragColor=vec4(vec3(.62,.72,.85)*s*amt,1.);}" })); m.position.set(0, 1.5, z); scene.add(m); }

/* ---------- steam: soft sheets at different depths ---------- */
const steamU = { time: { value: 0 }, noise: { value: null }, amount: { value: 1 } }, steam = [];
{
  const N = 256, d = new Uint8Array(N * N * 4), r = rng(77), layer = (f) => { const g = Array.from({ length: f * f }, r); return (x, y) => { const X = (x / N) * f, Y = (y / N) * f, i = Math.floor(X), j = Math.floor(Y), u = smooth(X - i), v = smooth(Y - j), G = (a, b) => g[(((b % f) + f) % f) * f + (((a % f) + f) % f)]; return lerp(lerp(G(i, j), G(i + 1, j), u), lerp(G(i, j + 1), G(i + 1, j + 1), u), v); }; }, Ls = [4, 8, 16, 32].map(layer), Ms = [4, 8, 16, 32].map(layer);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4, s = (L) => L.reduce((a, l, k) => a + l(x, y) * 0.5 ** (k + 1), 0) / 0.9375; d[i] = s(Ls) * 255; d[i + 1] = s(Ms) * 255; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; steamU.noise.value = t;
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.9), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...steamU, id: { value: i } }, vertexShader: "varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: `varying vec2 u;uniform float time,id,amount;uniform sampler2D noise;void main(){vec2 p=u*vec2(.55,.42)+id*vec2(.37,.21);vec2 w=texture2D(noise,p*.7+vec2(.02*time,-.055*time)).rg-.5;float a=texture2D(noise,p+w*.42+vec2(.01*time,-.085*time)).r,b=texture2D(noise,p*2.3+w*.7+vec2(0.,-.14*time)).g;float d=smoothstep(.40,.78,a*.72+b*.34);float c=(u.x-.5)*2.+(w.x)*.9*u.y;d*=smoothstep(.95,.1,abs(c))*smoothstep(0.,.16,u.y)*smoothstep(1.,.35,u.y);gl_FragColor=vec4(vec3(1.,.93,.84)*1.05,d*.27*amount);}` })); m.position.set((i % 2 ? 0.16 : -0.14) * (i - 1), SOUP + 1.32, -0.62 + i * 0.3); m.renderOrder = 20 + i; scene.add(m); steam.push(m); }
}

/* ---------- lime ---------- */
const lime = new THREE.Group(), limeDrops = [];
{
  const S = 512, c = canvas(S, S), b = canvas(S, S), r = rng(9); c.translate(256, 256); b.translate(256, 256); const disc = (q2, R, col) => { q2.fillStyle = col; q2.beginPath(); q2.arc(0, 0, R, 0, 7); q2.fill(); }; disc(c, 256, "#3f8a1e"); disc(c, 243, "#e9f3b4"); disc(b, 256, "#777"); disc(b, 243, "#999");
  for (let k = 0; k < 10; k++) { const a0 = (k / 10) * 6.283 + 0.035, a1 = ((k + 1) / 10) * 6.283 - 0.035, path = (q2, i) => { const m = (a0 + a1) / 2; q2.beginPath(); q2.moveTo(Math.cos(m) * 24, Math.sin(m) * 24); q2.lineTo(Math.cos(a0 + 0.03) * (212 - i), Math.sin(a0 + 0.03) * (212 - i)); q2.quadraticCurveTo(Math.cos(m) * 248, Math.sin(m) * 248, Math.cos(a1 - 0.03) * (212 - i), Math.sin(a1 - 0.03) * (212 - i)); q2.closePath(); }; const g = c.createRadialGradient(0, 0, 20, 0, 0, 230); g.addColorStop(0, "#dff07a"); g.addColorStop(0.6, "#b4d93c"); g.addColorStop(1, "#8fc224"); c.fillStyle = g; path(c, 0); c.fill(); b.fillStyle = "#c8c8c8"; path(b, 0); b.fill(); c.save(); path(c, 0); c.clip(); b.save(); path(b, 0); b.clip();
    for (let i = 0; i < 46; i++) { const a = lerp(a0, a1, r()), R = 40 + r() * 180, l = 14 + r() * 30; for (const [q2, col] of [[c, r() > 0.5 ? "rgba(245,255,190,.42)" : "rgba(110,160,20,.3)"], [b, r() > 0.5 ? "rgba(255,255,255,.5)" : "rgba(60,60,60,.4)"]]) { q2.save(); q2.rotate(a); q2.translate(R, 0); q2.fillStyle = col; q2.beginPath(); q2.ellipse(0, 0, l, 3 + r() * 5, 0, 0, 7); q2.fill(); q2.restore(); } } c.restore(); b.restore(); }
  const rind = canvas(256, 256); rind.fillStyle = "#4c9a22"; rind.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { rind.fillStyle = r() > 0.5 ? "rgba(20,70,10,.35)" : "rgba(170,220,90,.25)"; rind.beginPath(); rind.arc(r() * 256, r() * 256, 1 + r() * 1.6, 0, 7); rind.fill(); }
  const cut = new THREE.Mesh(new THREE.CircleGeometry(0.4, 64), std({ map: tex(c), bumpMap: tex(b, false), bumpScale: 2, roughness: 0.16, emissiveMap: tex(c), emissive: 0xffffff, emissiveIntensity: 0.42 })), skin = new THREE.Mesh(new THREE.SphereGeometry(0.4, 48, 24, 0, 6.2832, 0, Math.PI / 2), std({ map: tex(rind), bumpMap: tex(rind, false), bumpScale: 1.5, roughness: 0.38 })); skin.rotation.x = -Math.PI / 2; cut.castShadow = true; skin.castShadow = true; lime.add(cut, skin); scene.add(lime);
  const dm = new THREE.MeshPhysicalMaterial({ color: 0xe6f59a, roughness: 0.04, transparent: true, opacity: 0.85, emissive: 0x8aa52a, emissiveIntensity: 0.35 }); for (const d of drips) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.034, 16, 12), dm), sp = Array.from({ length: 6 }, () => { const s = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), dm); scene.add(s); return s; }); scene.add(m); limeDrops.push({ ...d, m, sp }); }
}

/* ---------- camera ---------- */
// azimuth, elevation (deg), distance, target, focus target, aperture
const I = items.map((i) => i.p), sh = (az, el, d, x, y, z, ap, fx = 0, fy = SOUP + 0.15, fz = 0.25) => ({ az, el, d, tg: V(x, y, z), ap, f: V(fx, fy, fz) });
const close = (p, az, el, d, up = 0.16) => ({ az, el, d, tg: V(p.x * 0.9, p.y + up, p.z - 0.04), ap: 0.8, f: p.clone().add(V(0, 0.05, 0.02)) });
const K = [
  [0, sh(-3, 31, 7.1, 0, 0.62, 0, 0.35)], [WIPE[1], sh(1, 31, 6.7, 0, 0.62, 0, 0.35)], [T.through[0], sh(3, 31, 6.4, 0, 0.66, 0, 0.4)], [5.05, sh(-9, 27, 6.3, 0, 0.98, -0.2, 0.42, 0, 0.7, -0.3)],
  [7.32, sh(9, 26, 5.9, 0, 0.98, -0.2, 0.42, 0, 0.7, -0.3)], [7.58, close(I[0], 9, 33, 3.1)], [8.58, close(I[0], 1, 36, 2.8)], [8.83, close(I[1], -12, 32, 3.1)], [9.83, close(I[1], -3, 35, 2.75)], [10.08, close(I[2], 5, 37, 3.5, 0.42)], [11.08, close(I[2], -6, 34, 3.2, 0.42)],
  [11.42, sh(-9, 25, 4.9, 0, 1.0, 0, 0.9, -0.3, 1.0, 0.5)], [12.36, sh(-3, 26, 4.7, 0, 1.0, 0, 0.9, -0.3, 0.75, 0.5)], [12.78, sh(7, 24, 6.9, 0, 1.03, -0.4, 0.55, 0, 0.8, -0.2)], [15, sh(-6, 25, 6.35, 0, 1.05, -0.4, 0.5, 0, 0.8, -0.2)],
];
const linear = new Set([0, 1, 3, 5, 7, 9, 11, 13]);
const shot = { focus: V(0, 0, 0), ap: 1 };
function camera(t) {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const [a, A] = K[i], [b, B] = K[i + 1], r = seg(t, a, b), u = linear.has(i) ? r : inOut(r), az = (lerp(A.az, B.az, u) * Math.PI) / 180, el = (lerp(A.el, B.el, u) * Math.PI) / 180, d = lerp(A.d, B.d, u), tg = A.tg.clone().lerp(B.tg, u);
  cam.position.set(tg.x + Math.sin(az) * Math.cos(el) * d, tg.y + Math.sin(el) * d, tg.z + Math.cos(az) * Math.cos(el) * d); cam.position.x += Math.sin(t * 0.9) * 0.012 * d; cam.position.y += Math.sin(t * 1.3 + 1) * 0.008 * d; cam.lookAt(tg); cam.updateMatrixWorld();
  shot.focus.copy(A.f).lerp(B.f, u); shot.ap = lerp(A.ap, B.ap, u);
}

/* ---------- post ---------- */
const SW = Math.round(W * 0.8), SH = Math.round(H * 0.8), target = new THREE.WebGLRenderTarget(SW, SH, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(SW, SH), generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), lens = new THREE.WebGLRenderTarget(SW, SH, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; qs.add(quad);
const vs = "varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}";
const dof = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, uniforms: { c: { value: target.texture }, z: { value: target.depthTexture }, near: { value: 0.1 }, far: { value: 60 }, focus: { value: 5 }, ap: { value: 1 } }, fragmentShader: `varying vec2 u;uniform sampler2D c,z;uniform float near,far,focus,ap;
float dist(vec2 p){float d=texture2D(z,p).r;return near*far/(far-d*(far-near));} float coc(float d){return clamp(abs(d-focus)/d*ap*46./focus*2.2,0.,26.);}
void main(){float d0=dist(u),r0=coc(d0),am=r0;vec3 s=textureLod(c,u,0.).rgb;float n=1.;vec2 px=1./vec2(1080.,1920.);float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5)*6.283;float R=max(r0,8.);float N=ap>.6?22.:12.;
 if(r0<.6){vec2 o=px*14.;if(max(max(coc(dist(u+o*vec2(1,0))),coc(dist(u-o*vec2(1,0)))),max(coc(dist(u+o*vec2(0,1))),coc(dist(u-o*vec2(0,1)))))<3.){gl_FragColor=vec4(s,0.);return;}}
 for(int i=1;i<22;i++){if(float(i)>=N)break;float q=sqrt(float(i)/N)*R,a=float(i)*2.39996+j;vec2 p=u+vec2(cos(a),sin(a))*q*px;float d=dist(p),k=coc(d);if(d>d0+.03)k=min(k,r0);else am=max(am,k*smoothstep(q-2.,q+1.,k));float w=smoothstep(q-2.,q+1.,k);s+=textureLod(c,p,log2(max(1.,R*.28))).rgb*w;n+=w;}
 gl_FragColor=vec4(s/n,smoothstep(.7,2.6,am));}` });
const half = new THREE.WebGLRenderTarget(SW >> 1, SH >> 1, { type: THREE.HalfFloatType }), join = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, uniforms: { c: { value: target.texture }, b: { value: half.texture } }, fragmentShader: "varying vec2 u;uniform sampler2D c,b;void main(){vec4 q=texture2D(b,u);gl_FragColor=vec4(mix(textureLod(c,u,0.).rgb,q.rgb,q.a),1.);}" });
const glass = makeGlass(data), clearT = tex(glass.clear, false), waterT = tex(glass.water, false); for (const t of [clearT, waterT]) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
const final = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, uniforms: { c: { value: lens.texture }, cl: { value: clearT }, wa: { value: waterT }, on: { value: 1 }, zoom: { value: 1 }, fade: { value: 1 }, t: { value: 0 }, hp: { value: new THREE.Vector4(0, 0, 0, 0) }, streak: { value: 0 } }, fragmentShader: `varying vec2 u;uniform sampler2D c,cl,wa,bl,fo;uniform float on,zoom,fade,t,streak;uniform vec4 hp;
${HAND}
float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 soft(vec2 p,float l,float r){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854+.4;s+=textureLod(c,p+vec2(cos(a),sin(a)*.5625)*r*(mod(float(i),2.)<.5?1.:.55),l).rgb;}return s/8.;}
vec3 bloom(vec2 p){return texture2D(bl,p).rgb;}
void main(){ vec3 col;
 if(on>.5){ vec2 g=(u-vec2(.5,.42))/zoom+vec2(.5,.42); vec4 w=texture2D(wa,g); float clr=texture2D(cl,g).r; clr=smoothstep(.06,.9,clr); vec2 n=(w.rg*2.-1.)*step(.01,w.b); float wet=w.b;
  float fog=(1.-clr)*fade; vec3 sharp=(textureLod(c,u,0.).rgb+bloom(u))*mix(1.,.34,fade*smoothstep(.66,.76,g.y)); if(fog>.01&&fog<.99&&fade>.2)sharp=mix(sharp,soft(u,3.,.012),.25*fade);
  vec3 blur=texture2D(fo,u).rgb; float grain=h1(floor(g*vec2(720.,1280.)))*.05;
  vec3 fogc=blur*.60+vec3(.17,.205,.23)*(.70+.75*g.y)+grain*(.5+blur); col=mix(sharp,fogc,fog*.985);
  if(wet>.01){ vec2 rp=clamp(u+vec2(-n.x,n.y)*vec2(.14,.09),0.,1.); vec3 rc=textureLod(c,rp,3.2).rgb*1.12; float sp=pow(clamp(dot(normalize(vec3(n.x,-n.y,.55)),normalize(vec3(-.45,.62,.62))),0.,1.),26.); rc*=1.-.55*pow(length(n),3.); rc+=vec3(.75,.88,1.)*sp*.7; col=mix(col,rc,wet*fade); }
  if(hp.w>.5){ vec2 q=(u-hp.xy)*vec2(1.,1.7778)/.205; float a=.52; q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; vec3 glow=texture2D(fo,hp.xy).rgb*1.7+vec3(.10,.06,.03); vec4 hd=hand(q,glow); col=mix(col,hd.rgb,hd.a); }
 } else col=textureLod(c,u,0.).rgb+bloom(u);
 // filmic shoulder that keeps food colour, cool shadows, warm lights
 col=max(col,0.); col*=1.10; float L=dot(col,vec3(.3,.59,.11)); col=mix(vec3(L),col,1.02); col=col/(1.+max(max(col.r,max(col.g,col.b))-.72,0.)*.62); col=mix(col*vec3(.92,.99,1.10)+vec3(.0,.002,.006),col,smoothstep(0.,.28,L));
 vec2 v=(u-vec2(.5,.5))*vec2(1.,1.12); col*=1.-.62*smoothstep(.30,.86,length(v));
 col=pow(clamp(col,0.,1.),vec3(1./2.2)); col=mix(col,col*col*(3.-2.*col),.22); col+=(h1(u*vec2(1080.,1920.)+floor(t*24.)*7.3)-.5)*.028; gl_FragColor=vec4(col,1.);}` });
const small = () => new THREE.WebGLRenderTarget(270, 480, { type: THREE.HalfFloatType }), bloomT = small(), fogT = small();
const SOFT = `varying vec2 u;uniform sampler2D c;vec3 soft(vec2 p,float l,float r){vec3 s=vec3(0.);for(int i=0;i<8;i++){float a=float(i)*.7854+.4;s+=textureLod(c,p+vec2(cos(a),sin(a)*.5625)*r*(mod(float(i),2.)<.5?1.:.55),l).rgb;}return s/8.;}`;
const bloomM = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, uniforms: { c: { value: lens.texture } }, fragmentShader: SOFT + "void main(){vec3 s=vec3(0.);for(int k=0;k<3;k++){float l=3.2+float(k)*1.3,r=pow(2.,l)*1.35/1080.;vec3 b=soft(u,l,r);s+=max(b-.62,0.)*(k==0?.34:k==1?.30:.26);}gl_FragColor=vec4(s,1.);}" }), fogM = new THREE.ShaderMaterial({ vertexShader: vs, depthTest: false, uniforms: { c: { value: lens.texture } }, fragmentShader: SOFT + "void main(){gl_FragColor=vec4(soft(u,5.9,.055),1.);}" });
Object.assign(final.uniforms, { bl: { value: bloomT.texture }, fo: { value: fogT.texture }, glow: { value: new THREE.Vector3() } });
const post = (on) => { pass(bloomM, bloomT); if (on) pass(fogM, fogT); };
const pass = (m, rt) => { quad.material = m; gl.setRenderTarget(rt); gl.render(qs, qc); };

/* ---------- timeline ---------- */
const buzz = (l) => (l < 0 ? 0 : l < 0.05 ? 1 : l < 0.11 ? 0.1 : l < 0.17 ? 0.85 : l < 0.21 ? 0.3 : 1 + 0.5 * Math.exp(-(l - 0.21) * 6));
const beat = (t) => Math.exp(-((t % BEAT) / BEAT) * 3.5);
function world(t) {
  camera(t); dishU.time.value = steamU.time.value = rainU.time.value = t + 20;
  const sw = Math.sin(t * 1.9) * 0.32 + (t > T.end ? Math.sin((t - T.end) * 5) * 0.35 * Math.exp(-(t - T.end) * 1.6) : 0); lamp.position.set(0.5 + sw, 4.6, 1.1 + Math.cos(t * 1.4) * 0.12); lamp.target.position.set(sw * 0.4, 0, -0.1); lamp.intensity = 38;
  const shown = (s, v, p = 0) => { s.g.visible = v; if (v) s.set(p); };
  const nm = t < 7.7 && t > T.through[0] + 0.1; nameS.forEach((s, i) => { const l = t - T.name - i * BEAT; shown(s, nm, buzz(l) * (0.92 + 0.12 * beat(t))); s.g.rotation.x = -0.12; });
  items.forEach((it, i) => { const l = t - T.items[i], v = l > -0.25 && l < 1.3; it.s.g.visible = v; if (!v) return; const e = outCubic(clamp((l + 0.06) / 0.4)); const c = K[6 + i * 2][1], el = (c.el * Math.PI) / 180, a2 = (c.az * Math.PI) / 180, up = c.d * (i === 2 ? 0.225 : 0.185), back = c.d * 0.10; const rt = V(Math.sin(a2), 0, Math.cos(a2)); it.s.g.position.copy(c.tg).add(V(0, up * Math.cos(el), 0)).addScaledVector(rt, -up * Math.sin(el) + back * Math.cos(el)).add(V(0, back * Math.sin(el), 0)); it.s.g.rotation.order = 'YXZ'; it.s.g.rotation.set(-el * 0.8 - (1 - e) * 1.3, a2, 0); it.s.g.scale.setScalar((0.55 + 0.45 * e) * c.d * 0.36); it.s.set((k, n) => buzz(l - 0.02 - (k / n) * 0.22) * 0.95); });
  const ll = t - T.lime; squeeze.forEach((s, i) => { const l = ll - 0.12 - i * 0.3, v = ll > -0.05 && t < T.end - 0.12; shown(s, v, buzz(l) * 0.8); s.g.rotation.x = -0.15; s.g.position.y = [1.62, 1.22][i]; });
  // lime swings in, is pressed twice, leaves
  lime.visible = ll > -0.2 && ll < 1.75; if (lime.visible) { const i = spring(ll + 0.15, 1.1, 6), o = inOut(seg(ll, 1.2, 1.7)), pr = Math.max(Math.exp(-(((ll - 0.42) / 0.13) ** 2)), Math.exp(-(((ll - 0.86) / 0.15) ** 2))); lime.position.set(lerp(-1.6, -0.33, i) - o * 1.4, 1.16 + (1 - i) * 0.8 + o * 1.3, 0.46); lime.rotation.set(0.12 + pr * 0.16, 0.28 + (1 - i) * 1.6, 0.35 * (1 - i) + Math.sin(ll * 5) * 0.04); lime.scale.set(1 + pr * 0.13, 1 - pr * 0.30, 1 + pr * 0.05); }
  for (const d of limeDrops) { const l = t - d.t, f = 0.36; d.m.visible = l > -0.06 && l < f; if (d.m.visible) { const y0 = 1.0, y = y0 - (y0 - SOUP) * clamp(l / f) ** 2; d.m.position.set(d.x, y, d.z); const s = 1 + 0.9 * clamp(l / f); d.m.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s)).multiplyScalar(clamp((l + 0.06) / 0.06)); } d.sp.forEach((s, k) => { const e = l - f; s.visible = e > 0 && e < 0.34; if (s.visible) { const a = k * 1.05 + d.x * 9; s.position.set(d.x + Math.cos(a) * e * 0.34, SOUP + e * (1.15 + (k % 3) * 0.2) - e * e * 3.7, d.z + Math.sin(a) * e * 0.34); } }); }
  // the menu board drops in and swings on its chains
  const lb = t - T.end + 0.12; board.visible = price.g.visible = lb > 0; if (lb > 0) { const y = 1.50 + 3.2 * (1 - spring(lb, 0.95, 6.5)), rz = 0.05 * Math.sin(lb * 6.2) * Math.exp(-lb * 1.7), rx = -0.1 + 0.12 * Math.sin(lb * 5) * Math.exp(-lb * 1.9); board.position.set(0, y, -1.5); board.rotation.set(rx, 0, rz); price.g.position.set(0, y - 0.10, -1.40); price.g.rotation.set(rx, 0, rz); price.set((k, n) => buzz(t - T.end - 0.42 - (k / n) * 0.35) * (0.95 + 0.14 * beat(t))); const on = t > T.end + 0.3; for (const b of bulbs) { const c = on ? (((Math.floor(t / (BEAT / 2)) + b.k) % 3 === 0) ? 2.6 : 0.7) : 0.12; b.m.material.color.setRGB(c, c * 0.72, c * 0.36); } }
  const g = nm ? Math.max(buzz(t - T.name) * 0.6, 0) + buzz(t - T.name - BEAT) * 0.4 : lb > 0 ? 0 : ll > 0 && t < T.end ? 0.15 : 0; signGlow.intensity = 3.2 * g; signGlow.color.set(ll > 0 && t < T.end ? 0xc8f070 : 0xffa640);
  steamU.amount.value = (t < 5 ? 1 : t > 7.45 && t < 11.2 ? 0.26 : t > T.end ? 0.42 : 0.62); steam.forEach((m) => { m.rotation.y = Math.atan2(cam.position.x, cam.position.z); });
  bokeh.forEach(({ p, o, ph }) => { p.quaternion.copy(cam.quaternion); p.material.opacity = o * (0.8 + 0.2 * Math.sin(t * 2 + ph)); });
}
const out = document.getElementById("out").getContext("2d", { alpha: false });
window.DUR = DUR; window.H_ = H;
const whips = [[7.3, 7.6], [8.56, 8.85], [9.81, 10.1], [11.06, 11.44], [12.34, 12.8]];
function one(t) {
  world(t); const d = new THREE.Vector3().subVectors(shot.focus, cam.position).dot(cam.getWorldDirection(new THREE.Vector3())); dof.uniforms.focus.value = d; dof.uniforms.ap.value = shot.ap;
  gl.setRenderTarget(target); gl.render(scene, cam); pass(dof, half); pass(join, lens); post(t < T.through[1]);
}
window.frame = (t, fps = 30) => {
  const F = final.uniforms, on = t < T.through[1]; F.on.value = on ? 1 : 0; F.t.value = t;
  let n = 1, sub = 1; if (on) { const z = inOut(seg(t, ...T.through)); glass.paint(t); clearT.needsUpdate = waterT.needsUpdate = true; F.zoom.value = 1 + z * z * 7 + 0.02 * t; F.fade.value = 1 - smooth(seg(t, T.through[0] + 0.12, T.through[1] - 0.05)); }
  if (whips.some(([a, b]) => t > a && t < b)) n = 5; const handOn = t > WIPE[0] - 0.4 && t < WIPE[1] + 0.45; if (handOn) sub = t > WIPE[0] - 0.4 && t < WIPE[1] + 0.45 ? 5 : 1;
  for (let i = 0; i < n; i++) { one(Math.min(t + ((i / n) * 0.55) / fps, DUR - 1e-3));
    for (let j = 0; j < sub; j++) { const th = t + ((j / sub) * 0.5) / fps; F.hp.value.w = handOn ? 1 : 0; if (handOn) { const p = wipeAt(th), a = 1 - smooth(seg(th, WIPE[0] - 0.38, WIPE[0])), o = smooth(seg(th, WIPE[1], WIPE[1] + 0.42)); F.hp.value.set(p.x - a * 0.5 + o * 0.75 + 0.0, 1 - (p.y + a * 0.55 + o * 0.35) - 0.035, 0, 1); } pass(final, null); out.globalAlpha = 1 / (i * sub + j + 1); out.drawImage(gl.domElement, 0, 0); } }
  out.globalAlpha = 1;
};
window.bench = (t) => { const px = new Uint8Array(4), T0 = performance.now(), mark = () => { const g = gl.getContext(); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px); return performance.now(); }; world(t); const a = performance.now(); gl.setRenderTarget(target); gl.render(scene, cam); gl.setRenderTarget(null); const b = mark(); pass(dof, half); pass(join, lens); gl.setRenderTarget(null); const c = mark(); post(true); pass(final, null); const d = mark(); glass.paint(t); const e = performance.now(); return { world: a - T0, scene: b - a, dof: c - b, final: d - c, paint: e - d }; };
window.ready = true;
