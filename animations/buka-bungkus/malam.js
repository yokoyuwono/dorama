// Night: the leaf parcel, tied with bamboo string, on glowing embers. Sparks, smoke, and the string that snaps.
import * as THREE from "three";
import { clamp, seg, lerp, smooth, inOut, rng, canvas } from "../util.js";
import { T } from "./waktu.mjs";
import { leafTexture, leafGeometry } from "./daun.js";
import { plume } from "./asap.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z), AX = 1.75, AY = 0.78, AZ = 1.25;
const pw = (v, e) => Math.sign(v) * Math.abs(v) ** e;
// a soft box: the folded parcel
const hull = (u, v, k = 1) => V(AX * pw(Math.cos(v), 0.5) * pw(Math.cos(u), 0.55) * k, AY * pw(Math.sin(v), 0.75) * k, AZ * pw(Math.cos(v), 0.5) * pw(Math.sin(u), 0.55) * k);

export function makeMalam() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x060309);
  const cam = new THREE.PerspectiveCamera(34, 9 / 16, 0.3, 60), r = rng(31);
  const glow = [V(-1.5, -0.75, 1.5), V(1.7, -0.8, 1.0), V(0.1, -0.8, -1.6)].map((p, i) => { const l = new THREE.PointLight(i ? 0xff6412 : 0xff8a1e, 9, 9, 1.7); l.position.copy(p); scene.add(l); return l; });
  const key = new THREE.DirectionalLight(0xffe6bc, 2.5); key.position.set(-2.5, 4.5, 4); scene.add(key);
  const rim = new THREE.DirectionalLight(0xff9a34, 2.6); rim.position.set(3, 2.5, -4); scene.add(rim);
  scene.add(new THREE.HemisphereLight(0x9a8a70, 0x4a1c04, 0.9));

  /* ---------- the parcel ---------- */
  const tex = leafTexture(14), texTop = leafTexture(21);
  const wrap = new THREE.Group(); scene.add(wrap);
  {
    const NU = 128, NV = 48, pos = [], uv = [], col = [], idx = [];
    for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
      const u = (i / NU) * Math.PI * 2, v = (j / NV - 0.5) * Math.PI, p = hull(u, v, 1 + 0.018 * Math.sin(u * 13 + v * 7) + 0.014 * Math.sin(u * 29 - v * 17) + 0.02 * Math.sin(v * 9 + u * 3));
      pos.push(p.x, p.y, p.z); uv.push((i / NU) * 3, j / NV);
      const burn = clamp((-p.y - 0.1) / 0.6); col.push(1 - burn * 0.55, 1 - burn * 0.8, 1 - burn * 0.9);
    }
    for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = j * (NU + 1) + i, b = a + NU + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    tex.wrapS = THREE.RepeatWrapping;
    wrap.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 2.6, color: new THREE.Color(1.5, 1.55, 1.2), vertexColors: true, roughness: 0.38, side: THREE.DoubleSide })));
  }
  // the two ends folded over the top, held by a bamboo pin
  const flapMat = new THREE.MeshStandardMaterial({ map: texTop, bumpMap: texTop, bumpScale: 1.8, color: new THREE.Color(1.75, 1.8, 1.3), roughness: 0.32, side: THREE.DoubleSide });
  for (const s of [-1, 1]) { const m = new THREE.Mesh(leafGeometry(2.0, 2.15, -0.2, 0, 0.03, 4 + s), flapMat); m.rotation.set(0, 0, s * (Math.PI / 2)); m.rotateX(-0.04); m.position.set(s * 1.72, AY * 0.95 + (s > 0 ? 0.075 : 0.035), 0); const q = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), -Math.PI / 2); m.quaternion.premultiply(q); wrap.add(m); }
  const bamboo = new THREE.MeshStandardMaterial({ color: 0xd2b477, roughness: 0.62 });
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.012, 1.35, 8), bamboo); pin.position.set(0.02, AY + 0.19, 0); pin.rotation.set(Math.PI / 2, 0, 0.42); wrap.add(pin);
  // the loose ends of the leaf stick out, pinned like a pepes
  for (const s of [-1, 1]) for (const [dz, up, len, wid, seed] of [[0.18, 0.2, 1.25, 1.25, 7], [-0.42, 0.42, 0.95, 0.8, 8]]) {
    const m = new THREE.Mesh(leafGeometry(len, wid, 0.28, 0.25, 0.04, seed + s), flapMat), holder = new THREE.Group();
    m.rotation.set(-Math.PI / 2, 0, -s * (Math.PI / 2)); holder.position.set(s * (AX - 0.14), 0.08 + up * 0.3, dz); holder.rotation.z = s * up; holder.add(m); wrap.add(holder);
  }
  // two strings, each cut in the middle of the top so they can spring apart; they follow the surface at x0
  const strings = [-0.82, 0.82].map((x0) => [-1, 1].map((side) => {
    const k = x0 / AX, vmax = Math.acos(k * k), pts = [];
    for (let i = 0; i <= 36; i++) { const v = vmax - (i / 36) * 2 * vmax, c = Math.sqrt(Math.max(0, Math.cos(v))), u = Math.acos(clamp(Math.abs(k) / c) ** (1 / 0.55)); pts.push(V(x0, AY * pw(Math.sin(v), 0.75) * 1.045, side * AZ * c * pw(Math.sin(u), 0.55) * 1.045)); }
    const foot = pts.at(-1).y, pivot = new THREE.Group(), curve = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().sub(V(x0, foot, 0))));
    pivot.position.set(x0, foot, 0); const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 72, 0.042, 8), bamboo); tube.scale.x = 1.9; pivot.add(tube); wrap.add(pivot);
    return { pivot, side, x0 };
  }));
  const shards = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.09 + r() * 0.14), bamboo); scene.add(m); return { m, x: (r() < 0.5 ? -0.82 : 0.82), v: V((r() - 0.5) * 2.4, 0.8 + r() * 2.6, (r() - 0.3) * 2.4), w: V(r() * 20, r() * 20, r() * 20) }; });

  /* ---------- embers ---------- */
  const emberU = { time: { value: 0 }, heat: { value: 1 } };
  {
    const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.4 * Math.abs(Math.sin(p.getX(i) * 5.3 + p.getY(i) * 3.1 + p.getZ(i) * 4.7)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k); }
    g.computeVertexNormals();
    const N = 520, ph = new Float32Array(N), m = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      uniforms: emberU,
      vertexShader: "attribute float ph; varying vec3 o; varying float vp, ny, dist; void main(){ o = position; vp = ph; ny = normalize(mat3(instanceMatrix) * normal).y; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); dist = length(w.xz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: `uniform float time, heat; varying vec3 o; varying float vp, ny, dist;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(mix(h(i), h(i+vec3(1,0,0)), f.x), mix(h(i+vec3(0,1,0)), h(i+vec3(1,1,0)), f.x), f.y), mix(mix(h(i+vec3(0,0,1)), h(i+vec3(1,0,1)), f.x), mix(h(i+vec3(0,1,1)), h(i+vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  float a = n(o * 2.6 + vp * 7.0), b = n(o * 6.0 - vp * 3.0);
  float flick = 0.72 + 0.28 * sin(time * (2.0 + fract(vp) * 5.0) + vp * 17.0);
  float hot = smoothstep(0.42, 0.78, a * 0.7 + b * 0.3 + 0.16 * (1.0 - ny)) * flick * smoothstep(5.5, 1.2, dist) * heat;
  vec3 col = vec3(0.012, 0.008, 0.008) + vec3(0.05, 0.045, 0.045) * smoothstep(0.55, 0.9, b) * max(ny, 0.0);
  col += vec3(1.0, 0.16, 0.012) * hot * 1.5 + vec3(1.0, 0.62, 0.1) * smoothstep(0.55, 1.0, hot) * 1.8;
  gl_FragColor = vec4(col, 1.0);
}`,
    }), N);
    const o = new THREE.Object3D();
    for (let i = 0; i < N; i++) { const a = r() * 6.28, q = Math.sqrt(r()) * 5.2; o.position.set(Math.cos(a) * q, -AY - 0.22 + (r() - 0.5) * 0.12 - (q < 2 ? 0.02 : 0), Math.sin(a) * q * 0.85); o.rotation.set(r() * 3, r() * 6, r() * 3); o.scale.setScalar(0.1 + r() * r() * 0.26); o.updateMatrix(); m.setMatrixAt(i, o.matrix); ph[i] = r() * 9; }
    g.setAttribute("ph", new THREE.InstancedBufferAttribute(ph, 1)); scene.add(m);
    const ash = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x0b0503 })); ash.rotation.x = -Math.PI / 2; ash.position.y = -AY - 0.34; scene.add(ash);
  }

  /* ---------- sparks and smoke ---------- */
  const soft = (inner) => { const S = 128, c = canvas(S, S), g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(255,255,255,${inner})`); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(0, 0, S, S); return new THREE.CanvasTexture(c.canvas); };
  const dot = soft(1);
  const sprite = (map, color, add) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending })); scene.add(s); return s; };
  const sparks = Array.from({ length: 150 }, () => { const s = sprite(dot, 0xffffff, true); s.material.color.setRGB(3.0, 1.1 + r() * 0.9, 0.25); return { s, x: (r() - 0.5) * 6.4, z: (r() - 0.45) * 4.5, ph: r(), life: 1.6 + r() * 2.4, sw: r() * 6, size: 0.022 + r() * r() * 0.06 }; });
  const smoke = [[-1.55, 0.1, 0.5], [1.6, 0.0, 0.3], [-0.5, 0.7, -0.6], [0.7, 0.75, -0.4], [0.1, 0.6, -1.3]].map(([x, y, z], i) => ({ v: plume(scene, [0.55, 0.47, 0.45], i + 3, 1.0 + r() * 0.4), x, y, z, w: 1.3 + r() * 0.8, h: 2.8 + r() * 1.4 }));
  const halo = sprite(soft(0.9), 0xff7a1c, true); halo.material.opacity = 0.2; halo.position.set(0, 0.6, -3.2); halo.scale.set(8, 6, 1);

  return {
    scene, cam,
    update(t) {
      const late = t >= T.back;
      let pos, look;
      if (!late) {
        // slow push-in, then straight into the leaf
        const u = seg(t, 0, T.dive), d = seg(t, T.dive, T.tunnel);
        const dist = lerp(15.2, 12.4, smooth(u)) - 10.6 * d * d * d, el = lerp(0.52, 0.42, u) + d * 0.1, az = lerp(-0.42, -0.1, u);
        look = V(0, lerp(0.35, 0.1, u) + d * 0.5, 0); pos = V(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + look.y, Math.cos(az) * Math.cos(el) * dist);
      } else {
        const u = seg(t, T.back, T.open), snap = Math.max(0, t - T.snap);
        const dist = lerp(11.8, 10.2, inOut(u)) + snap * 0.6, el = 0.64, az = 0.26 - u * 0.14;
        look = V(0, 0.25, 0); pos = V(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist + 0.25, Math.cos(az) * Math.cos(el) * dist);
      }
      cam.position.copy(pos); cam.lookAt(look); cam.updateProjectionMatrix();
      const snapped = t >= T.snap, k = Math.max(0, t - T.snap);
      // the parcel swells just before the string gives way
      const strain = seg(t, T.now + 0.4, T.snap);
      wrap.scale.set(1, 1 + (snapped ? 0.12 * (1 - Math.exp(-k * 9)) : strain * 0.035), 1);
      wrap.position.x = t > T.now + 0.5 && !snapped ? Math.sin(t * 71) * 0.012 * strain : 0;
      for (const pair of strings) for (const { pivot, side } of pair) { const e = snapped ? 1 - Math.exp(-k * 7) : 0; pivot.rotation.set(side * e * 1.25, 0, e * side * 0.12); }
      for (const s of shards) { s.m.visible = snapped; s.m.position.set(s.x + s.v.x * k, AY + 0.1 + s.v.y * k - 4.5 * k * k, s.v.z * k); s.m.rotation.set(s.w.x * k, s.w.y * k, s.w.z * k); }
      emberU.time.value = t; emberU.heat.value = late ? 0.8 + (snapped ? 0.6 * Math.exp(-k * 3) : 0) : 1;
      glow.forEach((l, i) => (l.intensity = (i === 2 ? 14 : 8.5) * (0.82 + 0.18 * Math.sin(t * (7 + i * 2.3) + i * 4) * Math.sin(t * (3.1 + i)))));
      for (const p of sparks) { const u = (t / p.life + p.ph) % 1; p.s.position.set(p.x + Math.sin(u * 9 + p.sw) * 0.35 * u, -AY + u * u * 2.5 + u * 2.6, p.z + Math.cos(u * 7 + p.sw) * 0.3 * u); const f = 0.6 + 0.4 * Math.sin(t * 23 + p.sw * 9); p.s.scale.set(p.size * f, p.size * f * (1 + u * 1.4), 1); p.s.material.opacity = Math.sin(Math.PI * Math.min(1, u * 1.1)) * f; }
      for (const p of smoke) p.v.set(t, cam, p.x, p.y, p.z, p.w, p.h, 0.6 + (snapped ? 0.5 * Math.exp(-k * 2) : 0));
      halo.material.opacity = 0.18 + 0.04 * Math.sin(t * 5.3) + (snapped ? 0.3 * Math.exp(-k * 2.5) : 0);
      return { scene, camera: cam, focus: cam.position.distanceTo(look) - 0.7, aperture: 20, grade: { exposure: 1.04, sat: 1.08, contrast: 0.18, warm: 0.012, vignette: 0.46, bloom: 0.7 } };
    },
  };
}
