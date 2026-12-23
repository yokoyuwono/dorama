// Lens and grade: depth of field from the depth buffer, a soft bloom, warm colour, vignette, flash and grain.
import * as THREE from "three";

export function makePost(gl, W = 1080, H = 1920) {
  const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const sceneT = new THREE.WebGLRenderTarget(W, H, { ...half, depthTexture: new THREE.DepthTexture(W, H) });
  const lensT = new THREE.WebGLRenderTarget(W, H, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const a = new THREE.WebGLRenderTarget(W / 4, H / 4, half), b = a.clone();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); qs.add(quad); quad.frustumCulled = false;
  const fx = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader, depthTest: false, depthWrite: false, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }" });
  const pass = (mat, target) => { quad.material = mat; gl.setRenderTarget(target); gl.render(qs, qc); };

  const dof = fx({ c: { value: sceneT.texture }, z: { value: sceneT.depthTexture }, near: { value: 0.5 }, far: { value: 80 }, focus: { value: 20 }, ap: { value: 10 } }, `
varying vec2 u; uniform sampler2D c, z; uniform float near, far, focus, ap;
float dist(vec2 p){ float d = textureLod(z, p, 0.).r; return near * far / (far - d * (far - near)); }
float coc(float d){ return clamp(abs(d - focus) / d * ap * 4.0 - 1.0, 0., 26.); }
void main(){
  vec3 c0 = textureLod(c, u, 0.).rgb; float d0 = dist(u), r0 = coc(d0); vec2 px = 1.0 / vec2(1080., 1920.);
  float R = max(r0, 7.0);
  if (r0 < 0.5) { vec2 o = px * 12.; float m = max(max(coc(dist(u + vec2(o.x, 0.))), coc(dist(u - vec2(o.x, 0.)))), max(coc(dist(u + vec2(0., o.y))), coc(dist(u - vec2(0., o.y))))); if (m < 2.5) { gl_FragColor = vec4(c0, 1.); return; } R = m; }
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.98, 78.2))) * 43758.5) * 6.283; vec3 s = c0; float n = 1.0;
  for (int i = 1; i < 22; i++) {
    float q = sqrt(float(i) / 22.) * R, an = float(i) * 2.39996 + j; vec2 p = u + vec2(cos(an), sin(an)) * q * px;
    float d = dist(p), k = coc(d); if (d > d0 + 0.3) k = min(k, r0);
    float w = smoothstep(q - 2.0, q + 1.0, k); s += textureLod(c, p, 0.).rgb * w; n += w;
  }
  gl_FragColor = vec4(s / n, 1.);
}`);
  const bright = fx({ c: { value: lensT.texture }, th: { value: 0.82 } }, "varying vec2 u; uniform sampler2D c; uniform float th; void main(){ vec3 s = textureLod(c, u, 2.0).rgb; float L = max(s.r, max(s.g, s.b)); gl_FragColor = vec4(s * max(0.0, L - th) / max(L, 1e-4), 1.0); }");
  const blur = fx({ c: { value: null }, d: { value: new THREE.Vector2() } }, "varying vec2 u; uniform sampler2D c; uniform vec2 d; void main(){ vec3 s = vec3(0.); float n = 0.; for (int i = -5; i <= 5; i++) { float w = exp(-float(i*i) / 12.0); s += texture2D(c, u + d * float(i)).rgb * w; n += w; } gl_FragColor = vec4(s / n, 1.0); }");
  const final = fx({ c: { value: lensT.texture }, bl: { value: a.texture }, time: { value: 0 }, bloom: { value: 0.5 }, exposure: { value: 1 }, sat: { value: 1 }, contrast: { value: 0 }, warm: { value: 0 }, vignette: { value: 0.25 }, flash: { value: new THREE.Vector4() }, fade: { value: 0 } }, `
varying vec2 u; uniform sampler2D c, bl; uniform float time, bloom, exposure, sat, contrast, warm, vignette, fade; uniform vec4 flash;
vec3 srgb(vec3 x){ return mix(x * 12.92, 1.055 * pow(max(x, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, x)); }
void main(){
  vec3 col = (textureLod(c, u, 0.).rgb + texture2D(bl, u).rgb * bloom) * exposure;
  col = mix(col, 0.8 + 0.2 * (1.0 - exp(-(col - 0.8) * 4.0)), step(0.8, col));   // soft shoulder, the photo itself is left alone
  col = clamp(srgb(col), 0.0, 1.0);
  float L = dot(col, vec3(.3, .59, .11));
  col = mix(vec3(L), col, sat);
  col = mix(col, col * col * (3.0 - 2.0 * col), contrast);
  col += warm * vec3(1.0, 0.35, -0.7) * (0.35 + L);
  vec2 q = (u - 0.5) * vec2(0.95, 1.05); col *= 1.0 - vignette * smoothstep(0.28, 0.75, length(q));
  col = mix(col, flash.rgb, clamp(flash.a, 0.0, 1.0));
  col *= 1.0 - fade;
  col += (fract(sin(dot(gl_FragCoord.xy + time * 61.7, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.022;
  gl_FragColor = vec4(col, 1.0);
}`);

  return (view, t, over) => {
    const g = view.grade, F = final.uniforms;
    gl.setRenderTarget(sceneT); gl.clear(); gl.render(view.scene, view.camera);
    dof.uniforms.near.value = view.camera.near; dof.uniforms.far.value = view.camera.far; dof.uniforms.focus.value = view.focus; dof.uniforms.ap.value = view.aperture;
    pass(dof, lensT);
    pass(bright, a); for (const k of [1, 2.2]) { blur.uniforms.c.value = a.texture; blur.uniforms.d.value.set((k * 4) / W, 0); pass(blur, b); blur.uniforms.c.value = b.texture; blur.uniforms.d.value.set(0, (k * 4) / H); pass(blur, a); }
    F.time.value = t; F.bloom.value = g.bloom ?? 0.35; F.exposure.value = g.exposure ?? 1; F.sat.value = g.sat ?? 1; F.contrast.value = g.contrast ?? 0; F.warm.value = g.warm ?? 0; F.vignette.value = g.vignette ?? 0.25;
    F.flash.value.set(...over.flash); F.fade.value = over.fade;
    pass(final, null);
  };
}
