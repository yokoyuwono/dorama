// The dive: a tunnel of Balinese spices turning in warm oil light, with two words hanging among them.
import * as THREE from "three";
import { seg, spring, rng, canvas } from "../util.js";
import { T } from "./waktu.mjs";
import { leafGeometry } from "./daun.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);

const skin = (base, streak, spots, seed, vertical = true) => {
  const S = 256, c = canvas(S, S), r = rng(seed); c.fillStyle = base; c.fillRect(0, 0, S, S);
  for (let i = 0; i < 130; i++) { c.strokeStyle = streak[i % streak.length]; c.lineWidth = 1 + r() * 4; const a = r() * S; c.beginPath(); if (vertical) { c.moveTo(a, 0); c.bezierCurveTo(a + r() * 16 - 8, S * 0.3, a + r() * 16 - 8, S * 0.7, a, S); } else { c.moveTo(0, a); c.bezierCurveTo(S * 0.3, a + r() * 12 - 6, S * 0.7, a + r() * 12 - 6, S, a); } c.stroke(); }
  for (let i = 0; i < 500; i++) { c.fillStyle = spots[i % spots.length]; c.fillRect(r() * S, r() * S, 1 + r() * 4, 1 + r() * 4); }
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; return t;
};
const lathe = (pts, seg_ = 28) => new THREE.LatheGeometry(pts.map(([a, b]) => new THREE.Vector2(a, b)), seg_);

export function makeRempah(data) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(46, 9 / 16, 0.3, 60), r = rng(77);
  scene.add(new THREE.HemisphereLight(0xffe4b0, 0x5a1c04, 1.5));
  const key = new THREE.DirectionalLight(0xfff0d0, 2.4); key.position.set(3, 4, 5); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a2a, 3.0); rim.position.set(-4, -1, -5); scene.add(rim);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.45, ...o });

  /* ---------- the spices ---------- */
  const chiliSkin = skin("#c3150b", ["rgba(255,90,40,.25)", "rgba(110,0,0,.3)"], ["rgba(255,160,90,.18)"], 2);
  const chili = () => {
    const g = new THREE.Group(), body = lathe([[0, 0], [0.05, 0.03], [0.14, 0.2], [0.2, 0.55], [0.23, 0.95], [0.22, 1.25], [0.17, 1.42], [0.09, 1.5], [0, 1.52]]), p = body.attributes.position, bend = 0.1 + r() * 0.35;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) + bend * (1 - y / 1.52) ** 2); p.setY(i, y - 0.76); }
    body.computeVertexNormals();
    g.add(new THREE.Mesh(body, std({ map: chiliSkin, roughness: 0.18 })));
    const green = std({ color: 0x4f7d1f, roughness: 0.6 }), cap = new THREE.Mesh(lathe([[0, 0.02], [0.17, -0.02], [0.13, 0.08], [0.04, 0.12]], 14), green); cap.position.y = 0.74; g.add(cap);
    const stem = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V(0, 0.82, 0), V(0.02, 1.02, 0), V(0.18, 1.1, 0.03)), 12, 0.032, 8), green); g.add(stem);
    return g;
  };
  const shallotSkin = skin("#9c2f55", ["rgba(255,190,210,.35)", "rgba(80,8,40,.35)", "rgba(230,120,150,.3)"], ["rgba(255,220,230,.14)"], 4);
  const shallot = () => new THREE.Mesh(lathe([[0, -0.46], [0.2, -0.43], [0.4, -0.26], [0.46, -0.02], [0.39, 0.22], [0.22, 0.4], [0.08, 0.54], [0.025, 0.72], [0, 0.74]]), std({ map: shallotSkin, roughness: 0.3 }));
  const garlicSkin = skin("#efe4c8", ["rgba(170,120,110,.25)", "rgba(255,255,255,.4)"], ["rgba(150,120,80,.1)"], 6);
  const garlic = () => { const g = lathe([[0, -0.38], [0.26, -0.34], [0.4, -0.12], [0.34, 0.14], [0.14, 0.34], [0.04, 0.55], [0, 0.56]], 36), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.09 * Math.abs(Math.sin(a * 3)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return new THREE.Mesh(g, std({ map: garlicSkin })); };
  const turSkin = skin("#b4641a", ["rgba(70,28,0,.45)", "rgba(240,160,60,.35)"], ["rgba(60,25,0,.3)", "rgba(255,200,110,.2)"], 8, false);
  const turmeric = () => {
    const g = new THREE.Group(), m = std({ map: turSkin, roughness: 0.62 }), face = std({ map: skin("#ff9d0a", ["rgba(255,206,60,.5)", "rgba(210,90,0,.35)"], ["rgba(255,230,120,.3)"], 9), roughness: 0.32 });
    const finger = (len, rad) => { const gg = new THREE.CapsuleGeometry(rad, len, 8, 20), p = gg.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.09 * Math.sin(p.getY(i) * 17) + 0.07 * Math.sin(p.getX(i) * 23 + p.getZ(i) * 19); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); p.setX(i, p.getX(i) + 0.12 * Math.sin(p.getY(i) * 2.2)); } gg.computeVertexNormals(); return new THREE.Mesh(gg, m); };
    const a = finger(1.0, 0.2); g.add(a); const b = finger(0.35, 0.14); b.position.set(0.26, 0.18, 0); b.rotation.z = -0.95; g.add(b); const c = finger(0.25, 0.12); c.position.set(-0.2, -0.2, 0.06); c.rotation.z = 1.15; g.add(c);
    const cut = new THREE.Mesh(new THREE.CircleGeometry(0.17, 24), face); cut.rotation.x = Math.PI / 2; cut.position.set(-0.1, -0.69, 0); g.add(cut);
    return g;
  };
  const grassSkin = skin("#c9d490", ["rgba(255,255,220,.45)", "rgba(110,140,40,.4)"], ["rgba(90,110,30,.15)"], 12);
  const serai = () => { const g = new THREE.Group(), m = std({ map: grassSkin, roughness: 0.5 }); const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 1.9, 18, 1, true), m); g.add(stalk); for (const [y, rad] of [[-0.95, 0.158], [0.95, 0.102]]) for (let k = 1; k <= 3; k++) { const ring = new THREE.Mesh(new THREE.TorusGeometry((rad * k) / 3, rad / 8, 8, 24), std({ color: k % 2 ? 0xe9e6b0 : 0xbfa8c8 })); ring.rotation.x = Math.PI / 2; ring.position.y = y; g.add(ring); } return g; };
  const limeTex = skin("#1f4d12", ["rgba(150,210,80,.2)", "rgba(0,20,0,.3)"], ["rgba(200,240,130,.12)"], 15);
  const lime = () => { const g = new THREE.Group(), m = std({ map: limeTex, roughness: 0.22, side: THREE.DoubleSide }); for (const [len, wid, y] of [[0.55, 0.45, -0.62], [0.75, 0.6, -0.09]]) { const l = new THREE.Mesh(leafGeometry(len, wid, 0.3, 0.1, 0.015, 3), m); l.position.y = y; g.add(l); } return g; };
  const sliceMat = std({ color: 0xd41e0e, roughness: 0.22 }), seedMat = std({ color: 0xffe7a0 });
  const slice = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.065, 12, 32), sliceMat)); for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), seedMat); s.position.set(Math.cos(i * 1.3) * 0.11, Math.sin(i * 1.3) * 0.11, (i % 2) * 0.02); s.scale.z = 0.45; g.add(s); } return g; };
  const pepperMat = std({ color: 0x6b4a26, roughness: 0.8 }), pepper = () => new THREE.Mesh(new THREE.IcosahedronGeometry(0.085 + r() * 0.04, 1), pepperMat);
  const ringMat = std({ color: 0xc4587e, roughness: 0.3 }), ringIn = std({ color: 0xf3d6dd, roughness: 0.3 });
  const onion = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.035, 10, 36), ringMat)); g.add(new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.03, 10, 30), ringIn)); return g; };

  const kinds = [chili, shallot, turmeric, lime, serai, chili, garlic, turmeric, slice, onion, shallot, chili];
  const things = [];
  const add = (make, x, y, z, s) => { const o = make(); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.set(r() * 6.3, r() * 6.3, r() * 6.3); scene.add(o); things.push({ o, x, y, z, rx: (r() - 0.5) * 2.2, ry: (r() - 0.5) * 2.2, rz: (r() - 0.5) * 1.6, ph: r() * 6 }); };
  // a spiral of the big ones, then small bits filling the gaps
  for (let i = 0; i < 84; i++) { const a = i * 2.39996, q = 1.05 + r() * 1.6, z = 5 - i * 0.34 - r() * 0.3; add(kinds[i % kinds.length], Math.cos(a) * q, Math.sin(a) * q * 1.55, z, 0.72 + r() * 0.4); }
  for (let i = 0; i < 120; i++) { const a = r() * 6.28, q = 0.45 + r() * 3.2; add(i % 3 ? pepper : slice, Math.cos(a) * q, Math.sin(a) * q * 1.5, 5 - r() * 30, i % 3 ? 1 : 0.45 + r() * 0.3); }

  /* ---------- warm oil light behind ---------- */
  const bgU = { time: { value: 0 } };
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: bgU, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }", fragmentShader: `uniform float time; varying vec2 u;
float h(float n){ return fract(sin(n) * 43758.5453); }
void main(){
  vec2 p = (u - 0.5) * vec2(1.0, 1.7778); float d = length(p);
  vec3 col = mix(vec3(1.05, 0.45, 0.04), vec3(0.085, 0.012, 0.002), smoothstep(0.02, 0.78, d));
  float ray = 0.5 + 0.5 * sin(atan(p.y, p.x) * 13.0 + time * 0.7) * sin(atan(p.y, p.x) * 7.0 - time * 0.4);
  col += vec3(0.5, 0.22, 0.02) * ray * exp(-d * 4.0) * 0.6;
  for (int i = 0; i < 34; i++) { float n = float(i) + 1.0; float a = h(n) * 6.283, s = fract(h(n * 1.7) + time * (0.04 + h(n * 2.3) * 0.08)); vec2 c = vec2(cos(a), sin(a)) * s * 0.95; float rr = 0.006 + h(n * 3.1) * 0.026 * s; col += vec3(1.0, 0.55, 0.08) * smoothstep(rr, rr * 0.7, length(p - c)) * 0.22 * sin(3.14159 * s); }
  gl_FragColor = vec4(col, 1.0);
}` }));
  bg.frustumCulled = false; bg.renderOrder = -1; scene.add(bg);

  /* ---------- the words ---------- */
  const label = (text) => {
    const W = 1400, H = 360, c = canvas(W, H); let s = 210; c.font = `${s}px "Shrikhand"`; s *= Math.min(1, 1300 / c.measureText(text).width); c.font = `${s}px "Shrikhand"`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    c.shadowColor = "rgba(40,6,0,.8)"; c.shadowBlur = 40; c.strokeStyle = "#2a0d02"; c.lineWidth = 40; c.strokeText(text, W / 2, H / 2 + 12); c.shadowBlur = 0;
    c.fillStyle = "#9a3405"; for (let d = 16; d > 0; d -= 2) c.fillText(text, W / 2, H / 2 + d);
    const g = c.createLinearGradient(0, H / 2 - s * 0.5, 0, H / 2 + s * 0.45); g.addColorStop(0, "#fffdf0"); g.addColorStop(0.55, "#ffd84e"); g.addColorStop(1, "#ff9416"); c.fillStyle = g; c.fillText(text, W / 2, H / 2);
    const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.86, (2.86 * H) / W), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.04 })); m.renderOrder = 3; scene.add(m); return m;
  };
  const words = data.seep.map(label);

  return {
    scene, cam,
    update(t) {
      bgU.time.value = t;
      const u = seg(t, T.tunnel, T.back), travel = u * 18 + 3.4 * (1 - Math.exp(-(t - T.tunnel) * 2.6)) + 6 * seg(t, T.back - 0.35, T.back) ** 3;
      const cz = 10.5 - travel;
      cam.position.set(Math.sin(t * 0.9) * 0.18, Math.cos(t * 0.7) * 0.14, cz); cam.rotation.set(0, 0, Math.sin(t * 0.5) * 0.09); cam.updateProjectionMatrix();
      for (const p of things) { const k = t - T.tunnel; p.o.position.set(p.x + Math.sin(k * 1.3 + p.ph) * 0.12, p.y + Math.cos(k * 1.1 + p.ph) * 0.12, p.z); p.o.rotation.x += 0; p.o.rotation.set(p.ph + p.rx * k, p.ph * 2 + p.ry * k, p.ph * 3 + p.rz * k); p.o.visible = p.z < cz - 0.7 && p.z > cz - 22; }
      words.forEach((m, i) => {
        const s = spring(t - T.seep[i], 1.5, 6);
        m.visible = s > 0.001; m.position.set(cam.position.x, i ? -0.45 : 0.55, cz - 6.4); m.scale.setScalar(Math.max(0.001, s) * (0.98 + seg(t, T.seep[i], T.back) * 0.08)); m.rotation.z = (i ? 0.035 : -0.045) + (1 - s) * 0.3;
      });
      return { scene, camera: cam, focus: 6.4, aperture: 7, grade: { exposure: 1, sat: 1.1, contrast: 0.18, warm: 0.01, vignette: 0.42, bloom: 0.55 } };
    },
  };
}
