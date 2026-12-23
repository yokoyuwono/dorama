// "Buka Bungkusnya": a parcel on embers, the spices inside, and the leaves opening on the seller's own dish.
import * as THREE from "three";
import { seg } from "../util.js";
import { DUR, T } from "./waktu.mjs";
import { makeFoto } from "./foto.js";
import { makeMalam } from "./malam.js";
import { makeRempah } from "./rempah.js";
import { makePost } from "./post.js";
import { overlay } from "./teks.js";

const q = new URLSearchParams(location.search), json = async (u) => (await fetch(u)).json();
const [data, man] = await Promise.all([json(q.get("data")), json(q.get("foto"))]);
await Promise.all([document.fonts.load('100px "Shrikhand"'), document.fonts.load('100px "Gasoek"')]);

const gl = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }); gl.setSize(1080, 1920, false);
const day = await makeFoto(man, q.get("foto")), night = makeMalam(), spice = makeRempah(data), post = makePost(gl);
const out = document.getElementById("out").getContext("2d", { alpha: false });

// white-hot and black moments that join the three worlds
function joins(t) {
  const hit = (at, up, down) => (t < at ? seg(t, at - up, at) : 1 - seg(t, at, at + down));
  let flash = [0, 0, 0, 0];
  const lay = (rgb, a) => { if (a > flash[3]) flash = [...rgb, a]; };
  lay([1.0, 0.66, 0.2], hit(T.tunnel, 0.2, 0.45) ** 1.5);
  lay([0.02, 0.0, 0.0], hit(T.back, 0.16, 0.22));
  lay([1.0, 0.93, 0.72], hit(T.open, 0.07, 0.34) ** 1.7 * 0.92);
  for (const m of [T.macro[0], T.macro[1], T.macro[2], T.pull]) lay([1.0, 0.86, 0.55], hit(m, 0.05, 0.14) * 0.38);
  return { flash, fade: Math.max(1 - seg(t, 0, 0.5), 0) };
}

function one(t) {
  const world = t < T.tunnel ? night : t < T.back ? spice : t < T.open ? night : day;
  const view = world.update(t);
  post(view, t, joins(t));
}

// moments that move fast are exposed several times, like a real shutter
const fast = [[T.dive + 0.2, T.tunnel + 0.1], [T.back - 0.3, T.back], [T.snap, T.snap + 0.25], [T.open, T.open + 1.0]];
window.DUR = DUR;
window.frame = (t, fps = 30) => {
  // the pull-back and the falling bowls are the quickest moves of all
  const n = t >= T.pull && t < T.pull + 0.55 ? 10 : T.land.some((l) => t >= l - 0.56 && t < l + 0.06) ? 8 : fast.some(([a, b]) => t >= a && t < b) ? 4 : 1;
  for (let i = 0; i < n; i++) {
    one(Math.min(DUR - 1e-3, t + ((i / n) * 0.6) / fps));
    out.globalAlpha = 1 / (i + 1); out.drawImage(gl.domElement, 0, 0);
  }
  out.globalAlpha = 1;
  const view = {};
  if (t >= T.open) view.tags = man.sides.map((s) => ({ label: s.label, at: day.project(s.tag[0], s.tag[1], t) }));
  overlay(out, t, data, view);
};
window.ready = true;
