import * as THREE from "three";
import { C, clamp, seg, lerp, outCubic, inCubic, inOut, outBack, spring, rng, rupiah, fit, lettering, brush, motif, rays, burst, basket, besek } from "./art.js";

// 144 BPM, 9 bars = 15 s. All cues below are in bars so picture and music share one clock (see sound.mjs).
export const BAR = 60 / 144 * 4, BEAT = BAR / 4, DUR = BAR * 9;
const W = 1080, H = 1920, D = 9.6 / Math.tan((17.5 * Math.PI) / 180);
const CUE = { strike: 0.5, joke: 1, yank: 1.86, stall: 2, ben: [3, 4, 5], price: 6, cta: 7.5 };
const q = new URLSearchParams(location.search);
const data = await (await fetch(q.get("data") || "keripik.json")).json();
await document.fonts.load('80px "Titan One"');

THREE.ColorManagement.enabled = false;
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
gl.outputColorSpace = THREE.LinearSRGBColorSpace;
gl.setSize(W, H, false);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, W / H, 1, 100);
const canvas = (w, h) => { const c = Object.assign(document.createElement("canvas"), { width: w, height: h }); return c.getContext("2d"); };
const tex = (ctx) => { const t = new THREE.CanvasTexture(ctx.canvas); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };

/* ---------- night backdrop ---------- */
{
  const c = canvas(540, 960), g = c.createLinearGradient(0, 0, 0, 960);
  g.addColorStop(0, "#0a0f2e"); g.addColorStop(0.6, "#1d1440"); g.addColorStop(1, "#341a33"); c.fillStyle = g; c.fillRect(0, 0, 540, 960);
  const r = rng(9); for (let i = 0; i < 60; i++) { const x = r() * 540, y = 260 + r() * 640, s = 8 + r() * 34, b = c.createRadialGradient(x, y, 0, x, y, s); const col = ["255,190,90", "255,110,90", "120,190,255", "255,225,150"][i % 4]; b.addColorStop(0, `rgba(${col},.42)`); b.addColorStop(0.8, `rgba(${col},.3)`); b.addColorStop(1, `rgba(${col},0)`); c.fillStyle = b; c.fillRect(x - s, y - s, 2 * s, 2 * s); }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(24, 40), new THREE.MeshBasicMaterial({ map: tex(c) })); m.position.z = -8; scene.add(m);
}

/* ---------- cloth ---------- */
const clothVS = `
uniform float t,amp,ripple,seed; varying vec2 vUv; varying vec3 vN; varying vec2 vP;
float Z(vec2 p,float k){ return amp*(.25+.75*k)*(sin(p.x*.85+t*2.0+seed)*.30+sin(p.x*1.9-t*2.7+p.y*.45+seed*2.)*.13+sin(p.y*.8+t*1.7+seed)*.12)+ripple*(.15+k)*sin(p.y*1.25+t*17.)*.55; }
void main(){ vUv=uv; vP=position.xy; float k=1.-uv.y; float e=.05; vec3 p=position; float z=Z(p.xy,k);
 vN=normalize(vec3(-(Z(p.xy+vec2(e,0.),k)-z)/e,-(Z(p.xy+vec2(0.,e),k)-z)/e,1.)); p.z+=z; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); vec4 f=projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z=f.z/f.w*gl_Position.w; }`;
const clothFS = `
uniform sampler2D map; uniform vec2 size; uniform vec4 shadow; uniform float light,dim; varying vec2 vUv; varying vec3 vN; varying vec2 vP;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 px=vUv*size*100.; vec3 c=texture2D(map,vUv).rgb;
 float wear=n(px*vec2(.035,.012))*.6+n(px*vec2(.16,.05))*.4; c*=.93+.10*wear; c+=(sin(px.x*2.1)*sin(px.y*2.1))*.012;
 vec3 N=normalize(vN); float d=dot(N,normalize(vec3(-.55,.5,.8))); float s=.42+.76*d;
 float r=length((vP-vec2(0.,1.2))*vec2(.13,.085)); float back=exp(-r*r*2.2);
 c*=(s*mix(.80,1.10,back)+.05)*light; c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.14); c+=vec3(1.,.66,.26)*back*.05*light;
 float sh=length((vP-shadow.xy)/shadow.zw); c*=1.-.42*(1.-smoothstep(.45,1.15,sh));
 float hem=min(min(px.x,size.x*100.-px.x),px.y); c*=mix(.72,1.,smoothstep(3.,8.,abs(hem-24.)));
 gl_FragColor=vec4(c*dim,1.); }`;
class Cloth {
  constructor(paint, { w = 12.4, h = 17, z = 0, k = 1, top = 10.2, seed = 0, live = false } = {}) {
    Object.assign(this, { paint, w, h, live, top, k, stamp: -1 });
    this.ctx = canvas(w * 100, h * 100);
    this.map = tex(this.ctx);
    this.u = { map: { value: this.map }, size: { value: new THREE.Vector2(w, h) }, t: { value: 0 }, amp: { value: 1 }, ripple: { value: 0 }, seed: { value: seed }, light: { value: 1 }, dim: { value: 1 }, shadow: { value: new THREE.Vector4(0, -99, 1, 1) } };
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h, 90, 110), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: clothVS, fragmentShader: clothFS }));
    this.mesh.scale.setScalar(k); this.mesh.position.z = z; this.y0 = (top - h / 2) * k;
    // soft shadow the cloth casts on whatever hangs behind it, below its hem
    const s = canvas(8, 128), g = s.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, "rgba(10,4,20,.55)"); g.addColorStop(1, "rgba(10,4,20,0)"); s.fillStyle = g; s.fillRect(0, 0, 8, 128);
    this.sh = new THREE.Mesh(new THREE.PlaneGeometry(w, 2.2), new THREE.MeshBasicMaterial({ map: tex(s), transparent: true, depthWrite: false })); this.sh.position.set(0, -h / 2 - 1, -0.02); this.mesh.add(this.sh);
    scene.add(this.mesh);
  }
  // y = extra height; key = repaint only when it changes
  set(t, y, o = {}, key = 0) {
    this.mesh.visible = true; this.mesh.position.y = this.y0 + y;
    this.u.t.value = t; this.u.amp.value = o.amp ?? 0.8; this.u.ripple.value = o.ripple ?? 0; this.u.light.value = o.light ?? 1; this.u.dim.value = o.dim ?? 1;
    if (key !== this.stamp) { this.stamp = key; const c = this.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.save(); c.translate(this.w * 50 - 540, this.top * 100 - 960); this.paint(c, t); c.restore(); this.map.needsUpdate = true; }
  }
}
const ground = (c, col) => { c.fillStyle = col; c.fillRect(-200, -300, 1500, 2600); };
const bands = (c, y, cols, h = 26) => cols.forEach((k, i) => { c.fillStyle = k; c.fillRect(-200, y + i * h, 1500, h + 1); });
const paintIn = (t0, step, dur) => (t) => (i) => seg(t, t0 + i * step, t0 + i * step + dur);

// A: the old price, struck out, then the punchline
const oldTxt = rupiah(data.oldPrice), newTxt = rupiah(data.newPrice);
const tS = CUE.strike * BAR, tJ = CUE.joke * BAR;
const clothA = new Cloth((c, t) => {
  ground(c, C.cream); rays(c, 540, 700, 30, [C.cream, "#ffe9bd"], 0.05); bands(c, -70, [C.pink, C.yellow, C.green], 34); bands(c, 1700, [C.green, C.yellow, C.pink]);
  lettering(c, "HARGA LAMA", 540, 440, fit(c, "HARGA LAMA", 760, 150), { fill: ["#3f7bff", C.blue], arch: 26, seed: 2 });
  lettering(c, oldTxt, 540, 780, fit(c, oldTxt, 880, 330), { fill: ["#ff5aa5", C.pink], seed: 5, pop: (i) => 1 + [0, 3, 6].reduce((a, n) => { const u = t - (n * BEAT) / 4 - i * 0.02; return a + (u > 0 ? 0.13 * Math.exp(-u * 9) * Math.cos(u * 26) : 0); }, 0) });
  brush(c, 75, 800, 1005, 600, 62, C.red, outCubic(seg(t, tS, tS + 0.26)), { drip: seg(t, tS + 0.2, tS + 1.5), bow: 26 });
  const s1 = fit(c, data.joke[0], 560, 300), s2 = fit(c, data.joke[1], 900, 270);
  lettering(c, data.joke[0], 540, 1210, s1, { fill: [C.yellow, C.orange], p: paintIn(tJ, 0.06, 0.3)(t), pop: (i) => lerp(1.25, 1, outBack(seg(t, tJ + i * 0.06, tJ + i * 0.06 + 0.3))), seed: 7, arch: 14 });
  lettering(c, data.joke[1], 540, 1475, s2, { fill: ["#3fd672", C.green], p: paintIn(tJ + BEAT * 0.9, 0.045, 0.28)(t), pop: (i) => lerp(1.25, 1, outBack(seg(t, tJ + BEAT * 0.9 + i * 0.045, tJ + BEAT * 0.9 + i * 0.045 + 0.28))), seed: 8, arch: 14 });
}, { w: 12.6, h: 24, z: 6.9, k: (D - 6.9) / D, top: 13, seed: 1 });

// B: the stall's own banner with the product name
const tN = CUE.stall * BAR + 0.12;
const clothB = new Cloth((c, t) => {
  ground(c, C.cream); rays(c, 540, 1000, 28, [C.cream, "#ffe3a3"], t * 0.06); bands(c, 60, [C.red, C.yellow, C.red], 24);
  const [a, b] = data.name, sa = fit(c, a, 860, 250), sb = b ? fit(c, b, 720, 250) : 0;
  lettering(c, a, 540, 400, sa, { fill: ["#ff5b3c", C.red], arch: 34, seed: 3, p: paintIn(tN, 0.045, 0.3)(t), pop: (i) => lerp(1.3, 1, outBack(seg(t, tN + i * 0.045, tN + i * 0.045 + 0.32))) });
  if (b) lettering(c, b, 540, 400 + sb * 0.8 + 10, sb, { fill: [C.yellow, C.orange], arch: 26, seed: 4, p: paintIn(tN + 0.3, 0.05, 0.3)(t), pop: (i) => lerp(1.3, 1, outBack(seg(t, tN + 0.3 + i * 0.05, tN + 0.62 + i * 0.05))) });
  lettering(c, data.nameSub, 540, (b ? 410 + sb * 0.8 : 400) + 112, fit(c, data.nameSub, 640, 84), { fill: ["#3fd672", C.green], depth: 0.05, p: (i) => (t > tN + 0.55 + i * 0.014 ? 1 : 0), pop: (i) => lerp(0.4, 1, outBack(seg(t, tN + 0.55 + i * 0.014, tN + 0.75 + i * 0.014))), seed: 6 });
}, { z: 0, seed: 2 });

// C: one cloth per benefit, dropped on the downbeat behind the product
const benStyle = [
  { bg: "#1f49c8", alt: "#2a58e2", fill: [C.yellow, C.orange], sub: ["#ffffff", "#ffe9b0"] },
  { bg: "#d41620", alt: "#e4262a", fill: [C.yellow, "#ff9d0a"], sub: ["#ffffff", "#ffe0c0"] },
  { bg: "#0b8a46", alt: "#0f9b50", fill: ["#ff7bb8", C.pink], sub: [C.yellow, "#ffe98a"] },
];
const benCloth = data.benefits.map((b, n) => {
  const t0 = CUE.ben[n] * BAR, st = benStyle[n % 3];
  return new Cloth((c, t) => {
    const l = t - t0, two = Math.floor(l * 12) / 12;
    ground(c, st.bg);
    if (n === 0) rays(c, 540, 1080, 24, [st.bg, st.alt], 0.1); else if (n === 1) for (let i = 0; i < 9; i++) { c.fillStyle = st.alt; c.beginPath(); for (let k = 0; k <= 40; k++) c.lineTo(-100 + k * 32, 760 + i * 105 + Math.sin(k * 0.55 + i + two * 7) * 30); for (let k = 40; k >= 0; k--) c.lineTo(-100 + k * 32, 812 + i * 105 + Math.sin(k * 0.55 + i + two * 7) * 30); c.fill(); }
    else for (let i = 0; i < 7; i++) { c.strokeStyle = st.alt; c.lineWidth = 44; c.beginPath(); c.arc(540, 1080, 240 + i * 130, 0, 7); c.stroke(); }
    bands(c, 60, [st.fill[1], C.cream, st.fill[1]], 22);
    const pops = (i) => { const u = l - 0.06 - i * 0.05; return u < 0 ? 1.35 : lerp(1.35, 1, outBack(clamp(u / 0.3))); };
    lettering(c, b.word, 540, 500, fit(c, b.word, 880, 300), { fill: st.fill, arch: n === 1 ? -30 : 34, seed: 11 + n, p: (i) => seg(l, 0.06 + i * 0.05, 0.36 + i * 0.05), pop: pops });
    lettering(c, b.sub, 540, 640, fit(c, b.sub, 720, 92), { fill: st.sub, depth: 0.05, seed: 12, p: (i) => (l > 0.36 + i * 0.012 ? 1 : 0), pop: (i) => lerp(0.4, 1, outBack(seg(l, 0.36 + i * 0.012, 0.54 + i * 0.012))) });
    // painted motifs dance on twos around the product, bouncing on each beat
    const r = rng(40 + n), beat = Math.exp(-((l % BEAT) / BEAT) * 3.2);
    const spots = [[165, 850, 1.05], [915, 830, 0.95], [140, 1100, 0.82], [945, 1090, 1.05], [180, 1345, 0.95], [915, 1350, 0.84]];
    spots.forEach(([x, y, s], i) => { const g = outBack(seg(l, 0.12 + i * 0.05, 0.42 + i * 0.05)); if (g <= 0) return; const j = (r() - 0.5) * 0.9; motif(c, b.motif, x, y - beat * 26 * (i % 2 ? 1 : -1), s * g * (1 + beat * 0.09), j + Math.sin(two * 6 + i) * 0.14, i + 1); });
  }, { z: 0.35 + n * 0.35, seed: 3 + n, live: true });
});

// D: the new price
const tP = CUE.price * BAR, tC = CUE.cta * BAR, save = data.oldPrice - data.newPrice;
const clothP = new Cloth((c, t) => {
  const l = t - tP;
  ground(c, C.yellow); rays(c, 540, 1000, 26, [C.yellow, "#ffb916"], Math.floor(l * 12) / 12 * 0.16); bands(c, 60, [C.red, C.cream, C.red], 24);
  const so = fit(c, oldTxt, 400, 120);
  c.save(); c.translate(540, 330); c.rotate(-0.03); lettering(c, oldTxt, 0, 40, so, { fill: ["#fff", "#f4d9d0"], depth: 0.05, seed: 5 }); brush(c, -235, 34, 235, -26, 26, C.red, 1, { bow: 6, seed: 8 }); c.restore();
  const s = fit(c, newTxt, 930, 380);
  const hit = (i) => l - 0.1 - i * 0.055;
  if (t < tC + 0.35) lettering(c, newTxt, 540, 690, s, { fill: ["#ff4a3a", "#c90f1c"], gap: C.white, seed: 21, arch: 20, depth: 0.12, p: (i) => (hit(i) >= 0 ? 1 : 0), pop: (i) => lerp(1.7, 1, clamp(spring(hit(i), 2.1, 9))) * (1 + 0.035 * Math.max(0, Math.sin((t / BEAT) * Math.PI * 2 - i * 0.55)) * seg(l, 0.9, 1.1)) });
  const h = seg(l, BEAT * 2, BEAT * 2 + 0.3);
  if (h > 0) { c.save(); c.translate(222, 1085); const k = outBack(h) * (1 + 0.03 * Math.sin((t / BEAT) * Math.PI * 2)); c.scale(k, k); c.rotate(-0.13); burst(c, 0, 0, 205, C.pink, 15, t * 0.25); lettering(c, "HEMAT", 0, -14, 82, { fill: [C.white, C.cream], depth: 0.05, seed: 1 }); lettering(c, rupiah(save), 0, 66, fit(c, rupiah(save), 285, 74), { fill: [C.yellow, "#ffb916"], depth: 0.05, seed: 2 }); c.restore(); }
}, { z: 1.45, seed: 8, live: true });

// E: short call-to-action cloth, hung in front of the price banner
const clothE = new Cloth((c, t) => {
  const l = t - tC;
  ground(c, C.pink); rays(c, 540, 420, 24, [C.pink, "#ee2c8b"], 0.1); bands(c, 60, [C.yellow, C.green, C.yellow], 22);
  const pulse = Math.exp(-((t % BEAT) / BEAT) * 3), quick = (t0) => ({ p: (i) => (l > t0 + i * 0.012 ? 1 : 0), pop: (i) => lerp(0.4, 1, outBack(seg(l, t0 + i * 0.012, t0 + 0.2 + i * 0.012))) });
  lettering(c, newTxt, 540, 425, fit(c, newTxt, 800, 250), { fill: [C.yellow, C.orange], seed: 21, arch: 16, depth: 0.1, pop: (i) => 1 + 0.03 * Math.sin((t / BEAT) * Math.PI * 2 - i * 0.5) });
  lettering(c, data.cta[0], 430, 580, fit(c, data.cta[0], 620, 110), { fill: [C.white, C.cream], depth: 0.06, seed: 31, ...quick(0.2) });
  lettering(c, data.cta[1], 430, 725, fit(c, data.cta[1], 560, 150), { fill: [C.yellow, C.orange], seed: 32, ...quick(0.38) });
  if (l > 0.3) basket(c, 890, 640, 0.98 * outBack(seg(l, 0.3, 0.6)) * (1 + pulse * 0.1), Math.sin((t / BEAT) * Math.PI) * 0.12);
}, { w: 12.4, h: 8.9, z: 1.9, top: 10.4, seed: 11, live: true, k: 1 });

/* ---------- table with waxed-cloth check ---------- */
{
  const c = canvas(1400, 620), n = 100;
  for (let y = 0; y < 7; y++) for (let x = 0; x < 14; x++) { c.fillStyle = (x + y) % 2 ? "#d9222c" : "#fff4e2"; c.fillRect(x * n, y * n, n, n); }
  c.globalAlpha = 0.16; c.fillStyle = "#7c0d18"; for (let x = 0; x < 28; x += 2) c.fillRect(x * 50, 0, 25, 620); for (let y = 0; y < 14; y += 2) c.fillRect(0, y * 50, 1400, 25);
  c.globalAlpha = 1; let g = c.createRadialGradient(700, 330, 40, 700, 330, 760); g.addColorStop(0, "rgba(255,214,140,.22)"); g.addColorStop(0.45, "rgba(40,8,30,.12)"); g.addColorStop(1, "rgba(20,4,26,.78)"); c.fillStyle = g; c.fillRect(0, 0, 1400, 620);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(14, 6.2), new THREE.MeshBasicMaterial({ map: tex(c) })); top.rotation.x = -Math.PI / 2; top.position.set(0, -5.2, 4.9); scene.add(top);
  const f = canvas(1400, 500); f.drawImage(c.canvas, 0, 0); g = f.createLinearGradient(0, 0, 0, 500); g.addColorStop(0, "rgba(24,4,24,.28)"); g.addColorStop(0.7, "rgba(16,3,22,.86)"); f.fillStyle = g; f.fillRect(0, 0, 1400, 500);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(14, 5), new THREE.MeshBasicMaterial({ map: tex(f) })); front.position.set(0, -7.7, 8); scene.add(front);
}

/* ---------- the product: its own photo, gently inflated and lit ---------- */
const img = await new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.src = q.get("cut") || data.product; });
const photo = q.has("cut"); // a real seller photo: gets a die-cut border, and a basket if its bottom is cropped
const product = (() => {
  const S = 800, c = canvas(S, S); c.drawImage(img, 0, 0, S, S);
  const id = c.getImageData(0, 0, S, S), d = id.data, solid = new Uint8Array(S * S);
  let native = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 20) native++;
  if (photo || native > S * S * 0.05) for (let i = 0; i < S * S; i++) solid[i] = d[i * 4 + 3] > 128 ? 1 : 0;
  else {
    // flood fill from the border through light, low-contrast background
    const bg = new Uint8Array(S * S), st = [];
    const ok = (i) => { const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]; const mn = Math.min(r, g, b), mx = Math.max(r, g, b); return mx > 150 && (mx - mn < 75 || (mn > 125 && mx - mn < 125)); };
    for (let i = 0; i < S; i++) st.push(i, (S - 1) * S + i, i * S, i * S + S - 1);
    while (st.length) { const i = st.pop(); if (i < 0 || i >= S * S || bg[i] || !ok(i)) continue; bg[i] = 1; const x = i % S; if (x) st.push(i - 1); if (x < S - 1) st.push(i + 1); st.push(i - S, i + S); }
    for (let i = 0; i < S * S; i++) solid[i] = bg[i] ? 0 : 1;
  }
  let x0 = S, x1 = 0, y0 = S, y1 = 0;
  for (let y = 0; y < S; y++) { let run = 0; for (let x = 0; x < S; x++) run += solid[y * S + x]; if (run > 40) { y0 = Math.min(y0, y); y1 = y; } }
  // cut the painted floor shadow: rows below the widest body edge that are grey
  if (!photo) for (let y = y1; y > y0; y--) { let sat = 0; for (let x = 0; x < S; x++) if (solid[y * S + x]) { const i = (y * S + x) * 4; sat += Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 45 ? 1 : 0; } if (sat > 90) { y1 = y; break; } }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x; if (y > y1 || y < y0) solid[i] = 0; if (solid[i]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, K = 2.2, pad = 6, ar = img.width / img.height;
  const cropped = photo && y1 > S - 6, B = photo ? 34 : 0;
  const mask = canvas(S, S), md = mask.createImageData(S, S); for (let i = 0; i < S * S; i++) { md.data[i * 4] = md.data[i * 4 + 1] = md.data[i * 4 + 2] = 255; md.data[i * 4 + 3] = solid[i] * 255; } mask.putImageData(md, 0, 0);
  const cw = Math.round(w * K * Math.max(1, ar)), ch = Math.round(h * K * Math.max(1, 1 / ar)), o = canvas(cw + 2 * B, ch + 2 * B); o.imageSmoothingQuality = "high";
  if (photo) {
    const cut = canvas(cw, ch); cut.imageSmoothingQuality = "high"; cut.drawImage(img, (x0 * img.width) / S, (y0 * img.height) / S, (w * img.width) / S, (h * img.height) / S, 0, 0, cw, ch);
    // smooth silhouette for the border, so a ragged cut-out still gets a clean die-cut line
    const sil = canvas(cw + 2 * B, ch + 2 * B); sil.filter = "blur(9px)"; for (let k = 0; k < 3; k++) sil.drawImage(cut.canvas, B, B); sil.filter = "none";
    const id2 = sil.getImageData(0, 0, sil.canvas.width, sil.canvas.height); for (let i = 3; i < id2.data.length; i += 4) { id2.data[i] = clamp((id2.data[i] - 120) / 60) * 255; id2.data[i - 1] = id2.data[i - 2] = id2.data[i - 3] = 255; } sil.putImageData(id2, 0, 0);
    const ink = canvas(sil.canvas.width, sil.canvas.height); ink.drawImage(sil.canvas, 0, 0); ink.globalCompositeOperation = "source-in"; ink.fillStyle = C.ink; ink.fillRect(0, 0, 9999, 9999);
    const ring = (c, R) => { for (let k = 0; k < 48; k++) o.drawImage(c, Math.cos((k / 48) * 6.2832) * R, Math.sin((k / 48) * 6.2832) * R); };
    ring(ink.canvas, 32); ring(sil.canvas, 23); o.drawImage(sil.canvas, 0, 0); o.drawImage(cut.canvas, B, B);
  } else {
    o.filter = "blur(2.6px)"; o.drawImage(mask.canvas, x0, y0, w, h, pad, pad, cw - 2 * pad, ch - 2 * pad); o.filter = "none"; o.globalCompositeOperation = "source-in"; o.drawImage(img, (x0 * img.width) / S, (y0 * img.height) / S, (w * img.width) / S, (h * img.height) / S, 0, 0, cw, ch);
  }
  // height field: product of blurred masks, a cheap "pillow"
  const HW = 128, HH = Math.round((HW * o.canvas.height) / o.canvas.width), hm = canvas(HW, HH); hm.fillStyle = "#000"; hm.fillRect(0, 0, HW, HH); hm.filter = "blur(11px)"; hm.drawImage(mask.canvas, x0, y0, w, h, 5, 5, HW - 10, HH - 10); hm.filter = "none";
  const map = tex(o), hmap = tex(hm), asp = o.canvas.width / o.canvas.height, pw = Math.min(6.7 * asp, 5.4), ph = pw / asp;
  const u = { map: { value: map }, hm: { value: hmap }, sweep: { value: -1 }, px: { value: new THREE.Vector2(1 / HW, 1 / HH) }, warm: { value: 1 }, flat_: { value: photo ? 1 : 0 } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, transparent: true,
    vertexShader: `uniform sampler2D hm; uniform float flat_; varying vec2 vUv; varying vec3 vV; void main(){vUv=uv; vec3 p=position; float a=texture2D(hm,uv).r; p.z+=a*a*mix(.95,.5,flat_); vec4 m=modelViewMatrix*vec4(p,1.); vV=m.xyz; gl_Position=projectionMatrix*m;}`,
    fragmentShader: `uniform sampler2D map,hm; uniform float sweep,warm,flat_; uniform vec2 px; varying vec2 vUv; varying vec3 vV; uniform mat3 normalMatrix;
      void main(){ vec4 c=texture2D(map,vUv); c.a=smoothstep(.45,.85,c.a); if(c.a<.02) discard; float a=texture2D(hm,vUv).r;
      float dx=texture2D(hm,vUv+vec2(px.x*2.,0.)).r-texture2D(hm,vUv-vec2(px.x*2.,0.)).r, dy=texture2D(hm,vUv+vec2(0.,px.y*2.)).r-texture2D(hm,vUv-vec2(0.,px.y*2.)).r;
      float cr=sin(vUv.y*23.+sin(vUv.x*7.)*1.4)*.055*(1.-smoothstep(.0,.35,abs(vUv.x-.5)-.14)); cr*=1.-flat_; vec3 N=normalize(normalMatrix*normalize(vec3(-dx*2.6+cr*.4,-dy*1.7+cr,1.)));
      float k=dot(N,normalize(vec3(-.45,.55,.75))); vec3 col=c.rgb*mix(.80+.42*k,.93+.16*k,flat_); col*=mix(.8,1.,smoothstep(0.,.3,vUv.y));
      vec3 R=reflect(normalize(vV),N); float sp=pow(max(0.,dot(R,normalize(vec3(-.5,.62,.65)))),26.); float sp2=pow(max(0.,dot(R,normalize(vec3(.75,.2,.6)))),14.);
      col+=vec3(1.,.93,.78)*sp*mix(.55,.05,flat_)+vec3(1.,.55,.3)*sp2*mix(.16,.0,flat_); float b=vUv.x+vUv.y*.42-sweep; col+=vec3(1.,.97,.86)*(exp(-b*b*150.)*.42+exp(-(b-.13)*(b-.13)*900.)*.3);
      gl_FragColor=vec4(col*warm,c.a);} ` });
  const g = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph, 36, 60), mat); m.position.y = ph / 2 - (photo && !cropped ? 0.12 : 0); m.renderOrder = 5; g.add(m);
  if (cropped) { // woven besek in front hides the cropped edge
    const bw = pw * 1.1, bh = 1.4, c = canvas(1000, Math.round((1000 * bh) / bw)); besek(c, 1000, c.canvas.height);
    const k = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true })); k.position.set(0, bh / 2 - 0.04, 0.85); k.renderOrder = 6; g.add(k); m.position.y += 0.32;
  } g.position.set(0, -5.2, 5.4); scene.add(g);
  const s = canvas(256, 128), rg = s.createRadialGradient(128, 64, 6, 128, 64, 126); rg.addColorStop(0, "rgba(30,2,14,.85)"); rg.addColorStop(0.45, "rgba(30,2,14,.5)"); rg.addColorStop(1, "rgba(30,2,14,0)"); s.setTransform(1, 0, 0, 0.5, 0, 32); s.fillStyle = rg; s.fillRect(0, -64, 256, 256);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(pw * 1.75, 3.2), new THREE.MeshBasicMaterial({ map: tex(s), transparent: true, depthWrite: false })); sh.rotation.x = -Math.PI / 2; sh.position.set(0.15, -5.17, 5.5); sh.renderOrder = 4; scene.add(sh);
  return { g, u, sh, pw, ph };
})();

/* ---------- string lights ---------- */
const bulbs = [];
{
  const cols = ["#ffd34d", "#ff6a5a", "#6fd3ff", "#8bea7a", "#ff8ad0"], N = 9, Y = (x) => 8.35 + 0.018 * x * x - 0.35 + Math.abs(Math.sin(x * 0.9)) * 0.12;
  const w = canvas(1400, 260); w.strokeStyle = "#120a20"; w.lineWidth = 7; w.beginPath(); for (let i = 0; i <= 60; i++) { const x = -7 + (14 * i) / 60; w.lineTo((x + 7) * 100, 130 - (Y(x) - 8.6) * 100); } w.stroke();
  const wire = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.6), new THREE.MeshBasicMaterial({ map: tex(w), transparent: true, depthWrite: false })); wire.position.set(0, 8.6, 3.4); wire.renderOrder = 6; scene.add(wire);
  const gc = canvas(256, 256), g = gc.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, "rgba(255,255,255,.95)"); g.addColorStop(0.13, "rgba(255,255,255,.55)"); g.addColorStop(0.4, "rgba(255,255,255,.14)"); g.addColorStop(1, "rgba(255,255,255,0)"); gc.fillStyle = g; gc.fillRect(0, 0, 256, 256); const gt = tex(gc);
  for (let i = 0; i < N; i++) {
    const x = -5.2 + (10.4 * i) / (N - 1), y = Y(x) - 0.42, col = new THREE.Color(cols[i % 5]), b = canvas(96, 140);
    b.fillStyle = "#1a1128"; b.fillRect(33, 0, 30, 42); b.beginPath(); b.ellipse(48, 82, 36, 46, 0, 0, 7); b.fillStyle = cols[i % 5]; b.fill(); b.beginPath(); b.ellipse(37, 68, 10, 17, 0.4, 0, 7); b.fillStyle = "rgba(255,255,255,.85)"; b.fill();
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.9), new THREE.MeshBasicMaterial({ map: tex(b), transparent: true, depthWrite: false })); m.position.set(x, y, 3.45); m.renderOrder = 7; scene.add(m);
    const h = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), new THREE.MeshBasicMaterial({ map: gt, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); h.position.set(x, y - 0.12, 3.5); h.renderOrder = 6; scene.add(h);
    bulbs.push({ m, h, i });
  }
}

/* ---------- tossed painted pieces + big brush ---------- */
const sprite = (name, seed) => { const c = canvas(260, 260); motif(c, name, 130, 130, 1.12, 0, seed); return tex(c); };
const pieces = [];
{
  const r = rng(77), kinds = data.toss.map((k, i) => sprite(k, i + 1));
  const add = (t0, x, y, z, vx, vy, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: kinds[pieces.length % kinds.length], transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = z > 5.4 ? 9 : 4; scene.add(m); pieces.push({ m, t0, x, y, z, vx, vy, s, ry: (r() - 0.5) * 9, rz: (r() - 0.5) * 7, a: r() * 6 }); };
  for (const [t0, n] of [[CUE.stall * BAR + 0.08, 22], [tP + 0.02, 24]]) for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + r() * 0.8) / n) * Math.PI * 2, f = i % 4 === 0; add(t0 + r() * 0.08, Math.cos(a) * 1.2, t0 > 9 ? -3.4 : -1.5 + r() * 2, f ? 8.5 : 4.6, Math.cos(a) * (f ? 11 + r() * 5 : 7 + r() * 6), t0 > 9 ? 6 + r() * 7 : f ? 5 + r() * 5 : 10 + r() * 10, f ? 2.1 + r() * 0.7 : 1.2 + r() * 0.7); }
}
const bigBrush = (() => {
  const c = canvas(300, 760); c.lineJoin = "round"; c.strokeStyle = C.ink; c.lineWidth = 11;
  c.beginPath(); c.moveTo(118, 20); c.quadraticCurveTo(150, -6, 182, 20); c.lineTo(196, 300); c.quadraticCurveTo(230, 340, 236, 400); c.lineTo(64, 400); c.quadraticCurveTo(70, 340, 104, 300); c.closePath(); let g = c.createLinearGradient(80, 0, 220, 0); g.addColorStop(0, "#ffd98f"); g.addColorStop(0.5, "#e09a3c"); g.addColorStop(1, "#a8611a"); c.fillStyle = g; c.fill(); c.stroke();
  c.beginPath(); c.arc(150, 52, 12, 0, 7); c.fillStyle = C.ink; c.fill();
  g = c.createLinearGradient(50, 0, 250, 0); g.addColorStop(0, "#f5f5f7"); g.addColorStop(0.35, "#a9b0bd"); g.addColorStop(0.6, "#eef0f4"); g.addColorStop(1, "#747c8b"); c.beginPath(); c.roundRect(50, 392, 200, 100, 10); c.fillStyle = g; c.fill(); c.stroke();
  c.beginPath(); c.moveTo(56, 492); c.lineTo(244, 492); c.quadraticCurveTo(268, 600, 238, 690); c.lineTo(214, 660); c.lineTo(190, 724); c.lineTo(160, 676); c.lineTo(132, 738); c.lineTo(108, 676); c.lineTo(80, 712); c.quadraticCurveTo(34, 590, 56, 492); c.closePath(); g = c.createLinearGradient(0, 490, 0, 640); g.addColorStop(0, "#3a2331"); g.addColorStop(0.4, "#a81320"); g.addColorStop(1, C.red); c.fillStyle = g; c.fill(); c.stroke();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3, 7.6), new THREE.MeshBasicMaterial({ map: tex(c), transparent: true, depthWrite: false })); m.geometry.translate(0, 3.5, 0); m.renderOrder = 12; scene.add(m); return m;
})();

/* ---------- timeline ---------- */
const beatPulse = (t) => Math.exp(-((t % BEAT) / BEAT) * 4);
const keys = [ // bar, camera x, y, z-offset, look x, look y
  [0, 0, 2.7, -0.9, 0, 2.7], [0.48, 0, 2.7, -2.0, 0, 2.7], [0.62, 0.2, 2.5, -1.6, 0.05, 2.5], [1, 0, 1.2, -1.0, 0, 1.2], [1.86, 0, 0.1, -1.7, 0, 0.1],
  [2.1, 0, 0.6, 1.4, 0, -0.1], [3, 0.3, 0.5, 0.2, 0, 0], [3.1, -1.6, 0.4, -0.6, -0.12, 0], [3.95, -0.9, 0.3, -1.3, -0.06, 0], [4.1, 1.8, -0.9, -0.6, 0.14, 0], [4.95, 1.1, -0.6, -1.3, 0.07, 0], [5.1, -1.2, 1.6, -0.6, -0.1, 0], [5.95, -0.5, 1.0, -1.2, 0, 0], [6.02, 0, 0.3, 0.9, 0, -0.1], [6.5, 0, 0.3, 0, 0, 0], [7.5, 0, 0.2, -0.7, 0, 0.1], [9, 0, 0.2, -0.2, 0, 0.05],
];
function camera(t) {
  const b = t / BAR; let i = 0; while (i < keys.length - 2 && b > keys[i + 1][0]) i++;
  const A = keys[i], B = keys[i + 1], u = inOut(seg(b, A[0], B[0])), v = A.map((x, k) => lerp(x, B[k], u));
  const hit = [[tS + 0.05, 0.2], [CUE.ben[0] * BAR + 0.12, 0.1], [CUE.ben[1] * BAR + 0.12, 0.1], [CUE.ben[2] * BAR + 0.12, 0.1], [tP + 0.12, 0.3]].reduce((s, [h, a]) => s + (t > h ? a * Math.exp(-(t - h) * 9) : 0), 0);
  cam.position.set(v[1] + Math.sin(t * 61) * hit + Math.sin(t * 1.1) * 0.05, v[2] + Math.cos(t * 73) * hit + Math.sin(t * 0.8) * 0.05, D + v[3]);
  cam.lookAt(v[4], v[5], 0); cam.rotation.z += Math.sin(t * 47) * hit * 0.03;
}
const drop = (l) => (l < 0 ? 19 : 19 * (1 - spring(l, 1.15, 9.5)) * (l < 0.5 ? 1 : 0.6)); // falls, stretches past, settles
const rip = (l) => (l < 0 ? 0 : 0.95 * Math.exp(-l * 5.5));

function draw(t) {
  const b = t / BAR, tY = CUE.yank * BAR, tT = CUE.stall * BAR;
  camera(t);
  for (const k of [clothA, clothB, ...benCloth, clothP, clothE]) k.mesh.visible = false;
  const back = clamp((t - tT + 0.1) / 0.2);
  if (t < tY + 0.5) { const y = inCubic(seg(t, tY, tY + 0.34)) * 26; if (y < 25) clothA.set(t, y, { amp: 0.55 + 0.6 * seg(t, tY - 0.1, tY), ripple: 1.1 * Math.exp(-Math.max(0, t - tS - 0.08) * 6) * (t > tS + 0.08 ? 1 : 0) + seg(t, tY, tY + 0.2) * 0.7 }, Math.round(t * 60)); }
  const pr = product, sP = [pr.g.position.x + 0.5, 0, pr.pw * 0.86, 4.3];
  const shadow = (k) => k.u.shadow.value.set(sP[0], -3.0 - (k.top - k.h / 2), sP[2], sP[3]);
  if (t > tY && b < CUE.ben[0] + 0.35) { clothB.set(t, 0, { amp: 0.7, light: lerp(0.35, 1, back), ripple: 0.3 * rip(t - tT) }, Math.min(t, tT + 1.3)); shadow(clothB); }
  benCloth.forEach((k, n) => { const l = t - CUE.ben[n] * BAR; const end = (CUE.ben[n + 1] ?? CUE.price) * BAR + 0.4; if (l > -0.16 && t < end) { k.set(t, drop(l + 0.16), { amp: 0.75, ripple: rip(l) }, Math.round(t * 30)); shadow(k); } });
  if (t > tP - 0.16) { clothP.set(t, drop(t - tP + 0.16), { amp: 0.6, ripple: rip(t - tP) }, Math.round(t * 30)); shadow(clothP); }
  if (t > tC - 0.16) clothE.set(t, drop(t - tC + 0.16) * 0.6, { amp: 0.55, ripple: rip(t - tC) }, Math.round(t * 30));

  // product: sways and hops on the beat like it hears the kendang
  const on = b >= CUE.yank, ph = t / BEAT, hop = Math.abs(Math.sin(ph * Math.PI)) ** 0.8, land = Math.exp(-((t % BEAT) / BEAT) * 7);
  pr.g.visible = pr.sh.visible = on;
  const inn = spring(t - tT + 0.05, 1.5, 6), big = 1 + 0.1 * inCubic(clamp(1 - Math.abs(b - CUE.price - 0.06) / 0.1));
  const calm = 1 - 0.45 * seg(b, CUE.cta, CUE.cta + 0.2);
  pr.g.position.set(lerp(0, 1.55, inOut(seg(b, CUE.price + 0.02, CUE.price + 0.2))), -5.2 + hop * 0.26 * calm, 5.4);
  pr.g.rotation.set(0, Math.sin(ph * Math.PI * 0.5) * 0.3 * calm, Math.sin(ph * Math.PI) * 0.045 * calm);
  const sx = 1 + land * 0.035, base = lerp(0.6, 1, clamp(inn, 0, 1.2)) * big * lerp(1, 0.86, inOut(seg(b, CUE.price + 0.02, CUE.price + 0.2)));
  pr.g.scale.set(base * sx, base * (2 - sx), base);
  pr.sh.position.x = pr.g.position.x + 0.15; pr.sh.material.opacity = 1 - hop * 0.3; pr.sh.scale.setScalar(base * (1 - hop * 0.08));
  const sw = [CUE.stall + 0.25, ...CUE.ben.map((x) => x + 0.12), CUE.price + 0.35, CUE.cta + 0.3].map((x) => (b - x) / 0.42).find((x) => x >= 0 && x <= 1);
  pr.u.sweep.value = sw === undefined ? -2 : lerp(-0.5, 1.9, sw);

  bulbs.forEach(({ m, h, i }) => { const lit = t > tT + 0.05 + i * 0.045 ? 1 : 0, chase = (Math.floor(t / BEAT) + i) % 2 ? 1 : 0.45; m.visible = h.visible = b > CUE.yank; m.material.color.setScalar(lit ? 1 : 0.28); h.material.opacity = lit * (0.55 * chase + 0.4 * beatPulse(t)); });
  pieces.forEach((p) => { const l = t - p.t0; p.m.visible = l > 0 && l < 1.5; if (!p.m.visible) return; if (p.z < 5 && p.y + p.vy * l - 14 * l * l < -4.4) { p.m.visible = false; return; } const drag = (1 - Math.exp(-l * 1.5)) / 1.5; p.m.position.set(p.x + p.vx * drag, p.y + p.vy * l - 14 * l * l, p.z); p.m.rotation.set(0, Math.sin(l * p.ry + p.a) * 0.9, p.a + l * p.rz); p.m.scale.setScalar(p.s * outBack(seg(l, 0, 0.16))); });

  // the brush sweeps in, strikes, flies out
  const s = seg(t, tS - 0.16, tS + 0.5); bigBrush.visible = s > 0 && s < 1;
  if (bigBrush.visible) { const u = outCubic(seg(t, tS, tS + 0.26)), i = 1 - outCubic(seg(t, tS - 0.16, tS)), o = inCubic(seg(t, tS + 0.28, tS + 0.5)), z = 7.4, k = (D - z) / D; const px = lerp(70, 1010, u) - i * 420 + o * 700, py = lerp(800, 600, u) - Math.sin(u * Math.PI) * -10 - i * 240 - o * 700; bigBrush.position.set(((px - 540) / 100) * k, ((960 - py) / 100) * k, z); bigBrush.rotation.z = lerp(0.5, -0.75, u) - o * 0.6; bigBrush.scale.setScalar(k * 0.95); }
  gl.render(scene, cam);
}

/* ---------- finishing: motion blur on fast moves, vignette, grain ---------- */
const out = document.getElementById("out").getContext("2d", { alpha: false });
const grain = [0, 1, 2, 3].map((k) => { const c = canvas(270, 480), d = c.createImageData(270, 480), r = rng(500 + k); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 6; } c.putImageData(d, 0, 0); return c.canvas; });
const vig = out.createRadialGradient(540, 900, 620, 540, 960, 1240); vig.addColorStop(0, "rgba(12,4,30,0)"); vig.addColorStop(1, "rgba(12,4,30,.34)");
const fast = [[tS - 0.16, tS + 0.02], [tS + 0.28, tS + 0.5], [CUE.yank * BAR + 0.03, CUE.yank * BAR + 0.36], ...[...CUE.ben, CUE.price, CUE.cta].map((x) => [x * BAR - 0.16, x * BAR + 0.04])];
window.DUR = DUR;
window.frame = (t, fps = 30) => {
  const n = fast.some(([a, b]) => t >= a && t <= b) ? 4 : 1;
  for (let i = 0; i < n; i++) { draw(Math.min(t + (i / n) * (0.6 / fps), DUR - 1e-4)); out.globalAlpha = 1 / (i + 1); out.drawImage(gl.domElement, 0, 0); }
  out.globalAlpha = 1; out.fillStyle = vig; out.fillRect(0, 0, W, H); out.imageSmoothingEnabled = false; out.drawImage(grain[Math.round(t * 12) % 4], 0, 0, W, H);
};
window.ready = true;
