// Steam and smoke: upright billboards whose shader draws curling vapour from warped value noise.
import * as THREE from "three";
import { rng } from "../util.js";

const noise = (() => {
  const N = 256, r = rng(91), d = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) d.fill((r() * 256) | 0, i * 4, i * 4 + 4);
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
})();
const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);

const vertexShader = "varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const fragmentShader = `
uniform sampler2D noise; uniform float time, seed, strength, rise; uniform vec3 color; varying vec2 u;
float n(vec2 p){ return textureLod(noise, p / 256.0, 0.0).r; }
float fbm(vec2 p){ return n(p) * 0.52 + n(p * 2.03 + 17.0) * 0.27 + n(p * 4.11 + 31.0) * 0.14 + n(p * 8.3 + 53.0) * 0.07; }
void main(){
  vec2 p = vec2(u.x * 4.2 + seed * 13.0, u.y * 6.0 - time * rise);
  vec2 q = vec2(fbm(p * 0.8), fbm(p * 0.8 + 40.0));
  float m = fbm(p + (q - 0.5) * 4.6);
  float sway = (n(vec2(u.y * 2.6 - time * rise * 0.4, seed * 7.0)) - 0.5) * 0.6 * u.y;
  float x = (u.x - 0.5 - sway) / (0.15 + 0.2 * u.y);
  float a = smoothstep(0.4, 0.78, m) * exp(-x * x * 1.7) * smoothstep(0.0, 0.24, u.y) * (1.0 - smoothstep(0.4, 0.98, u.y));
  gl_FragColor = vec4(color, clamp(a * strength, 0.0, 1.0));
}`;

export function plume(parent, color, seed, rise = 1.5) {
  const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { noise: { value: noise }, time: { value: 0 }, seed: { value: seed }, strength: { value: 0 }, rise: { value: rise }, color: { value: new THREE.Color(...color) } }, vertexShader, fragmentShader }));
  m.renderOrder = 5; parent.add(m);
  return {
    mesh: m,
    // bottom centre at `at`, w by h, turned to face the camera
    set(t, camera, x, y, z, w, h, strength) { m.visible = strength > 0.004; m.position.set(x, y, z); m.scale.set(w, h, 1); m.quaternion.copy(camera.quaternion); m.material.uniforms.time.value = t; m.material.uniforms.strength.value = strength; },
  };
}
