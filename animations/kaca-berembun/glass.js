// The fogged window: what has been wiped or written (clear), and water sitting or running on the pane (normals).
import { clamp, seg, outCubic, inOut, rng, canvas, catmull } from "../util.js";
export const GW = 720, GH = 1280;
export const WIPE = [1.8, 2.95];
const path = [[0.1, 0.5], [0.48, 0.44], [0.88, 0.49], [0.8, 0.63], [0.42, 0.61], [0.13, 0.68], [0.36, 0.79], [0.93, 0.74]];
export const wipeAt = (t) => { const u = inOut(seg(t, ...WIPE)) * 0.9 + 0.1 * seg(t, ...WIPE); const p = catmull(path, u); return { u, x: p[0], y: p[1] }; };

const drop = (() => { // one droplet as a normal map: r,g = slope, b = thickness
  const c = canvas(96, 96), d = c.createImageData(96, 96); for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const u = (x - 47.5) / 47, v = (y - 47.5) / 47, r = Math.hypot(u, v), i = (y * 96 + x) * 4; const k = Math.min(1, r) ** 1.6; d.data[i] = 128 + (r ? u / r : 0) * k * 126; d.data[i + 1] = 128 + (r ? v / r : 0) * k * 126; d.data[i + 2] = 255; d.data[i + 3] = clamp((1 - r) * 9) * 255; } c.putImageData(d, 0, 0); return c.canvas;
})();

export function makeGlass(data) {
  const clear = canvas(GW, GH), water = canvas(GW, GH), still = canvas(GW, GH), r = rng(11);
  still.fillStyle = "rgb(128,128,0)"; still.fillRect(0, 0, GW, GH);
  for (let i = 0; i < 1300; i++) { const s = 1.6 + r() ** 7 * 13, x = r() * GW, y = r() * GH; still.save(); still.translate(x, y); still.scale(1, 1 + r() * 0.25); still.drawImage(drop, -s, -s, 2 * s, 2 * s); still.restore(); }
  // running drops: closed-form paths, so any frame can be drawn on its own
  const runs = Array.from({ length: 17 }, (_, i) => ({ x: ((i + 0.5 + (r() - 0.5) * 0.8) / 17) * GW, y0: -0.1 + r() * 0.35, t0: -1.6 + r() * 4.2, v: 0.16 + r() * 0.26, s: 6 + r() * 5, ph: r() * 9 }));
  const runY = (k, t) => { const l = t - k.t0; return l < 0 ? k.y0 : k.y0 + k.v * (l + 0.55 * Math.sin(l * 2.4 + k.ph) / 2.4 - 0.55 * Math.sin(k.ph) / 2.4) + 0.05 * l * l; }, runX = (k, y) => k.x + Math.sin(y * 17 + k.ph) * 5 + Math.sin(y * 41 + k.ph * 2) * 2.4;

  const text = (c, lines, y, size, p) => {
    c.font = `${size}px "Gochi Hand"`; c.textBaseline = "alphabetic"; c.textAlign = "left"; c.lineJoin = c.lineCap = "round"; c.lineWidth = size * 0.05;
    { const w = Math.max(...lines.map((l) => c.measureText(l).width)); if (w > GW * 0.8) { size *= (GW * 0.8) / w; c.font = `${size}px "Gochi Hand"`; } c.lineWidth = size * 0.075; }
    const n = lines.reduce((a, l) => a + l.length, 0); let k = 0; const base = size;
    lines.forEach((l, row) => { size = Math.min(base * 1.5, (base * GW * 0.8) / (c.font = `${base}px "Gochi Hand"`, c.measureText(l).width)); c.font = `${size}px "Gochi Hand"`; c.lineWidth = size * 0.06; let x = GW / 2 - c.measureText(l).width / 2; const yy = y + row * base * 1.28; for (const ch of l) { const w = c.measureText(ch).width, q = clamp(p * n - k++); if (q > 0 && ch !== " ") { c.save(); c.translate(x + w / 2, yy); c.rotate(-0.045); c.beginPath(); c.rect(-w, -size, 2 * w * q, size * 1.5); if (q < 1) c.clip(); c.fillText(ch, -w / 2, 0); c.strokeText(ch, -w / 2, 0); c.restore(); } x += w; } });
  };
  const drips = Array.from({ length: 9 }, () => ({ x: 0.16 + r() * 0.68, row: r() > 0.5 ? 1 : 0, d: r() * 0.7, l: 24 + r() * 90, w: 3 + r() * 3 }));

  function paint(t) {
    const c = clear; c.globalCompositeOperation = "source-over"; c.fillStyle = "#000"; c.fillRect(0, 0, GW, GH); c.fillStyle = c.strokeStyle = "#fff";
    const w = water; w.globalAlpha = 1; w.drawImage(still.canvas, 0, 0);
    // trails of the running drops
    for (const k of runs) { const y1 = runY(k, t) * GH, y0 = Math.max(k.y0 * GH, y1 - 620); if (t < k.t0) continue; c.lineCap = "round"; for (let y = y0; y < y1; y += 7) { const a = (y - y0) / (y1 - y0 + 1); c.globalAlpha = 0.25 + 0.6 * a; c.lineWidth = k.s * (0.7 + 0.5 * a); c.beginPath(); c.moveTo(runX(k, y), y); c.lineTo(runX(k, y + 8), y + 8); c.stroke(); } }
    c.globalAlpha = 1;
    // the first line mists over again while the hand wipes, the second is written in its place
    const old = 1 - seg(t, 2.1, 2.85); if (old > 0) { c.globalAlpha = old; text(c, data.hook, 250, 150, seg(t, 0.12, 1.35)); c.globalAlpha = 1; }
    text(c, data.hook2, 235, 165, seg(t, 2.92, 3.6));
    c.globalAlpha = 0.85 * (0.35 + 0.65 * old); for (const d of drips) { const l = outCubic(clamp((t - 0.7 - d.d) / 1.5)) * d.l, y = 265 + d.row * 150; if (l > 2) { c.lineWidth = d.w; c.beginPath(); c.moveTo(d.x * GW, y); c.lineTo(d.x * GW + 1, y + l); c.stroke(); } } c.globalAlpha = 1;
    { w.fillStyle = w.strokeStyle = "rgb(128,128,0)"; if (old > 0.5) text(w, data.hook, 250, 150, seg(t, 0.12, 1.35)); else text(w, data.hook2, 235, 165, seg(t, 2.92, 3.6)); }
    // the wipe: a palm-wide band made of streaks
    const { u } = wipeAt(t); if (t > WIPE[0]) {
      const N = 120, R = rng(5); c.lineCap = "round"; c.lineWidth = 252; c.beginPath(); for (let i = 0; i <= N * u; i++) { const p = catmull(path, i / N); c.lineTo(p[0] * GW, p[1] * GH); } c.stroke();
      c.globalCompositeOperation = "source-over"; c.strokeStyle = "#000"; for (let s = 0; s < 26; s++) { const off = (R() - 0.5) * 205, a = R() * 0.9, b = a + 0.05 + R() * 0.2; c.globalAlpha = 0.1 + R() * 0.28; c.lineWidth = 1 + R() * 5; c.beginPath(); for (let i = Math.round(a * N); i <= Math.min(b, u) * N; i++) { const p = catmull(path, i / N), q = catmull(path, i / N + 0.01), dx = (q[0] - p[0]) * GW, dy = (q[1] - p[1]) * GH, l = Math.hypot(dx, dy) || 1; c.lineTo(p[0] * GW - (dy / l) * off, p[1] * GH + (dx / l) * off); } c.stroke(); } c.globalAlpha = 1;
      // wiped glass loses its beads, and water gathers along the lower edge of the stroke
      w.save(); w.lineCap = "round"; w.lineJoin = "round"; w.strokeStyle = "rgb(128,128,0)"; w.lineWidth = 256; w.beginPath(); for (let i = 0; i <= N * u; i++) { const p = catmull(path, i / N); w.lineTo(p[0] * GW, p[1] * GH); } w.stroke(); w.restore();
      for (let i = 0; i < 150; i++) { const a = R(), s = 2 + R() ** 3 * 9, side = R() > 0.3 ? 1 : -1, o = 126 + R() * 9; if (a > u) continue; const p = catmull(path, a), q = catmull(path, a + 0.01), dx = (q[0] - p[0]) * GW, dy = (q[1] - p[1]) * GH, l = Math.hypot(dx, dy) || 1, x = p[0] * GW - (dy / l) * o * side, y = p[1] * GH + (dx / l) * o * side; let inside = false; for (let k = 0; k <= 40 * u; k++) { const z = catmull(path, k / 40); if (Math.hypot(z[0] * GW - x, z[1] * GH - y) < 119) { inside = true; break; } } if (inside) continue; const slide = s > 6 ? outCubic(clamp((t - WIPE[0] - a * 1.1) / 1.6)) * 60 * R() : 0; w.drawImage(drop, x - s, y - s + slide, 2 * s, 2.3 * s); }
    }
    for (const k of runs) { const y = runY(k, t) * GH, x = runX(k, y); if (t < k.t0 - 0.4) continue; const g = clamp((t - k.t0 + 0.4) / 0.4); w.drawImage(drop, x - k.s * g, y - k.s * 1.5 * g, k.s * 2 * g, k.s * 2.8 * g); for (let j = 1; j < 7; j++) { const yy = y - j * (34 + 9 * Math.sin(k.ph + j * 2)), q = k.s * (0.42 - j * 0.045); if (yy > k.y0 * GH && q > 1) w.drawImage(drop, runX(k, yy) - q, yy - q, 2 * q, 2.4 * q); } }
  }
  return { clear: clear.canvas, water: water.canvas, paint };
}

// A hand seen from its owner's side, backlit by the stall. Ray-marched, only inside its bounding box.
export const HAND = `
float smin(float a,float b,float k){float h=max(k-abs(a-b),0.)/k;return min(a,b)-h*h*k*.25;}
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){vec3 q=p-a,d=b-a;float h=clamp(dot(q,d)/dot(d,d),0.,1.);return length(q-d*h)-mix(r1,r2,h);}
float box(vec3 p,vec3 b,float r){vec3 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r;}
float skin(vec3 p){
 float d=box(p-vec3(0.,-.02,0.),vec3(.45-.05*smoothstep(.2,-.6,p.y),.5,.15),.14);
 d=smin(d,cap(p,vec3(-.33,.36,.02),vec3(-.43,.80,.05),.125,.112),.1); d=smin(d,cap(p,vec3(-.43,.80,.05),vec3(-.47,1.14,-.02),.112,.088),.035);
 d=smin(d,cap(p,vec3(-.11,.42,.03),vec3(-.14,.92,.07),.128,.115),.1); d=smin(d,cap(p,vec3(-.14,.92,.07),vec3(-.15,1.32,-.01),.115,.09),.035);
 d=smin(d,cap(p,vec3(.12,.40,.03),vec3(.15,.87,.06),.124,.11),.1); d=smin(d,cap(p,vec3(.15,.87,.06),vec3(.17,1.23,-.02),.11,.087),.035);
 d=smin(d,cap(p,vec3(.33,.32,.01),vec3(.42,.68,.04),.11,.095),.1); d=smin(d,cap(p,vec3(.42,.68,.04),vec3(.47,.95,-.02),.095,.076),.035);
 d=smin(d,cap(p,vec3(-.30,-.28,.02),vec3(-.66,.10,.05),.17,.125),.16); d=smin(d,cap(p,vec3(-.66,.10,.05),vec3(-.80,.42,-.01),.125,.09),.05);
 d=smin(d,cap(p,vec3(0.,-.4,.02),vec3(.02,-1.1,.16),.27,.25),.2);
 d+= -.012*(smoothstep(.10,.0,length(p.xy-vec2(-.33,.40)))+smoothstep(.10,.0,length(p.xy-vec2(-.11,.46)))+smoothstep(.10,.0,length(p.xy-vec2(.12,.44)))+smoothstep(.09,.0,length(p.xy-vec2(.33,.36))));
 return d;}
float sleeve(vec3 p){float d=cap(p,vec3(.02,-.98,.18),vec3(.30,-8.5,1.1),.40,.95);return d-.02*sin(p.y*34.)*smoothstep(-1.32,-1.2,p.y)-.015*sin(p.y*7.+p.x*5.);}
vec4 hand(vec2 q,vec3 glow){ // q in palm units
 if(q.y>1.6||q.y<-7.||abs(q.x)>1.6) return vec4(0.);
 vec3 o=vec3(q*1.0,3.),d=normalize(vec3(-q*.05,-1.));float t=1.7;float k=1.;float s=1.;
 for(int i=0;i<44;i++){vec3 p=o+d*t;float a=skin(p),b=sleeve(p);k=min(a,b);s=a<b?0.:1.;if(k<.004||t>4.)break;t+=k*.9;}
 if(k>.02) return vec4(0.);
 vec3 p=o+d*t;vec2 e=vec2(.012,0.);vec3 n;
 if(s<.5) n=vec3(skin(p+e.xyy)-skin(p-e.xyy),skin(p+e.yxy)-skin(p-e.yxy),skin(p+e.yyx)-skin(p-e.yyx)); else n=vec3(sleeve(p+e.xyy)-sleeve(p-e.xyy),sleeve(p+e.yxy)-sleeve(p-e.yxy),sleeve(p+e.yyx)-sleeve(p-e.yyx));
 n=normalize(n);float rim=pow(1.-clamp(n.z,0.,1.),2.2);
 vec3 alb=s<.5?vec3(.46,.24,.145):vec3(.06,.10,.14);
 float nail=0.;
 if(s<.5){vec2 a=(p.xy-vec2(-.465,1.10))/vec2(.052,.075),b=(p.xy-vec2(-.15,1.28))/vec2(.055,.08),c=(p.xy-vec2(.168,1.19))/vec2(.052,.076),f=(p.xy-vec2(.465,.92))/vec2(.044,.062);nail=max(max(smoothstep(1.15,.85,length(a)),smoothstep(1.15,.85,length(b))),max(smoothstep(1.15,.85,length(c)),smoothstep(1.15,.85,length(f))));alb=mix(alb,vec3(.62,.38,.29),nail);}
 float crease=s<.5?(smoothstep(.03,.0,abs(p.y-.84-.12*cos(p.x*2.6)))*.25*step(.6,p.y)):0.;
 vec3 c=alb*(vec3(.20,.27,.36)*(.55+.45*n.y)+vec3(.16,.13,.11)*clamp(dot(n,normalize(vec3(-.4,.5,.75))),0.,1.)*1.9)*(1.-crease);
 c+=glow*rim*(s<.5?vec3(1.,.55,.32):vec3(.5,.5,.5))*1.15; c+=nail*.05*pow(clamp(dot(n,normalize(vec3(-.2,.6,.7))),0.,1.),20.);
 return vec4(c,1.);}`;
