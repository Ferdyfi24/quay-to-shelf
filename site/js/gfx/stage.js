// Renderer and camera work: high-range buffer, bloom from real lights, contact shade, reflections in wet ground, film response.
import * as THREE from '../vendor/three.js';
import { G } from './shared.js';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DOWN = /* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 v;
vec3 s(vec2 o){ vec3 c = texture2D(t, v + o * px).rgb; if (first > .5) { c = min(c, vec3(24.)); float l = dot(c, vec3(.2126, .7152, .0722)); c *= smoothstep(.9, 2.6, l); } return c; }
void main(){ vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1.)) + s(vec2(1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.))) * .125 + (s(vec2(2., 0.)) + s(vec2(-2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.))) * .0625; gl_FragColor = vec4(c, 1.); }`;
const UP = /* glsl */`uniform sampler2D t, b; uniform vec2 px; uniform float k; varying vec2 v; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, v + vec2(i, j) * px).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(texture2D(b, v).rgb + c / 16. * k, 1.); }`;
// Contact shade from the depth buffer: darkens where surfaces meet, only close by.
const AO = /* glsl */`uniform sampler2D d; uniform mat4 pi; uniform vec2 px; uniform vec2 nf; varying vec2 v;
float lz(float z){ return (nf.x * nf.y) / (nf.y - z * (nf.y - nf.x)); }
vec3 at(vec2 u){ float z = texture2D(d, u).x; vec4 c = pi * vec4(u * 2. - 1., z * 2. - 1., 1.); return c.xyz / c.w; }
void main(){ float z0 = texture2D(d, v).x; if (z0 >= .99999) { gl_FragColor = vec4(1.); return; } vec3 p = at(v); vec3 r1 = at(v + vec2(px.x, 0.)) - p, r2 = p - at(v - vec2(px.x, 0.)), u1 = at(v + vec2(0., px.y)) - p, u2 = p - at(v - vec2(0., px.y)); vec3 dx = abs(r1.z) < abs(r2.z) ? r1 : r2, dy = abs(u1.z) < abs(u2.z) ? u1 : u2; vec3 n = normalize(cross(dx, dy));
  float dist = -p.z, R = clamp(.55 + dist * .016, .5, 2.6), sr = clamp(R / dist * .62, 4. * px.x, .12), phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, o = 0.;
  for (int i = 0; i < 10; i++) { float a = float(i) * 2.399963 + phi, r = sqrt((float(i) + .5) / 10.) * sr; vec2 q = v + vec2(cos(a), sin(a) * px.y / px.x) * r; vec3 w = at(q) - p; float l = length(w); o += max(0., dot(w / max(l, 1e-4), n) - .09) * smoothstep(R * 1.6, R * .2, l); }
  o = clamp(1. - o / 10. * 2.7, 0., 1.); gl_FragColor = vec4(mix(o, 1., smoothstep(90., 170., dist)), dist, 0., 1.); }`;
const BLUR = /* glsl */`uniform sampler2D t; uniform vec2 px; varying vec2 v; void main(){ vec2 c = texture2D(t, v).xy; float s = 0., w = 0.; for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) { vec2 q = texture2D(t, v + (vec2(i, j) + .5) * px).xy; float k = exp(-abs(q.y - c.y) / (.12 + c.y * .03)); s += q.x * k; w += k; } gl_FragColor = vec4(s / max(w, 1e-4)); }`;
const FINAL = /* glsl */`uniform sampler2D t, bloom, ao; uniform float exposure, uBloom, uAO, uTime, uSat, uCon; uniform vec2 px; uniform vec3 uTintC; varying vec2 v;
vec3 RRT(vec3 x){ vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .4329510) + .238081; return a / b; }
vec3 aces(vec3 c){ const mat3 A = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777)); const mat3 B = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); return clamp(B * RRT(A * (c / .6)), 0., 1.); }
void main(){ vec3 c = texture2D(t, v).rgb; vec3 n = texture2D(t, v + vec2(px.x, 0.)).rgb + texture2D(t, v - vec2(px.x, 0.)).rgb + texture2D(t, v + vec2(0., px.y)).rgb + texture2D(t, v - vec2(0., px.y)).rgb; vec3 sh = c + (c - n * .25) * .22; c = clamp(sh, min(c, n * .25) * .8, max(c, n * .25) * 1.25);
  c *= mix(1., texture2D(ao, v).x, uAO); c += texture2D(bloom, v).rgb * uBloom; vec2 q = v - .5; c *= 1. - dot(q, q) * .32; c = aces(c * exposure * uTintC); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c = mix(c, c * c * (3. - 2. * c), uCon);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012; gl_FragColor = vec4(c, 1.); }`;

export class Stage {
  constructor(canvas, hi) {
    this.hi = hi; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !hi, powerPreference: 'high-performance', stencil: false }); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = hi ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; r.info.autoReset = false; this.w = this.h = 1; this.grade = { sat: 1.06, con: .16, bloom: .16, ao: .85, tint: new THREE.Color(1, 1, 1) };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); if (hi) this.passes(); this.mirrorCam = new THREE.PerspectiveCamera(); this.exposure = 1;
  }
  passes() { const M = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false }), V = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null }); this.m = { down: M(DOWN, { t: T(), px: V(), first: { value: 0 } }), up: M(UP, { t: T(), b: T(), px: V(), k: { value: 1 } }), ao: M(AO, { d: T(), pi: { value: new THREE.Matrix4() }, px: V(), nf: V() }), blur: M(BLUR, { t: T(), px: V() }), end: M(FINAL, { t: T(), bloom: T(), ao: T(), exposure: { value: 1 }, uBloom: { value: .15 }, uAO: { value: .8 }, uTime: { value: 0 }, uSat: { value: 1 }, uCon: { value: 0 }, px: V(), uTintC: { value: new THREE.Color(1, 1, 1) } }) }; }
  size(w, h, dpr) {
    this.w = w; this.h = h; this.r.setPixelRatio(dpr); this.r.setSize(w, h, false); const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr)); this.W = W; this.H = H; G.uRes.value.set(W, H); if (!this.hi) return;
    for (const t of this.rts || []) t.dispose(); const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }); this.main = rt(W, H, { depthBuffer: true, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(W, H); this.levels = []; for (let i = 1; i <= 6; i++) this.levels.push([rt(W >> i, H >> i), rt(W >> i, H >> i)]); this.aoT = [rt(W >> 1, H >> 1), rt(W >> 1, H >> 1)]; this.rts = [this.main, ...this.levels.flat(), ...this.aoT];
  }
  blit(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.qs, this.qc); }
  // The world seen from below the ground plane, for puddles and water.
  mirror(scene, cam, y, hide) {
    if (!this.mt || this.mt.width !== (this.W >> 1)) { this.mt?.dispose(); this.mt = new THREE.WebGLRenderTarget(Math.max(2, this.W >> 1), Math.max(2, this.H >> 1), { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 0 }); }
    const r = this.r, c = this.mirrorCam; cam.updateMatrixWorld(); const R = new THREE.Matrix4().makeScale(1, -1, 1); R.elements[13] = 2 * y; const F = new THREE.Matrix4().makeScale(1, -1, 1);
    // flip the camera under the plane, then flip the picture back so winding stays correct
    c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; c.matrixWorld.copy(R).multiply(cam.matrixWorld).multiply(F); c.matrixWorldInverse.copy(c.matrixWorld).invert(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrixInverse.copy(cam.projectionMatrixInverse); c.near = cam.near; c.far = Math.min(cam.far, 420); c.layers.mask = 1;
    const was = r.clippingPlanes, au = r.shadowMap.autoUpdate, tm = r.toneMapping; r.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -y - .03)]; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; const on = G.uMirrorOn.value; G.uMirrorOn.value = 0; G.uMirror.value = null; for (const o of hide) o.visible = false;
    r.setRenderTarget(this.mt); r.clear(); r.render(scene, c); for (const o of hide) o.visible = true; r.clippingPlanes = was; r.shadowMap.autoUpdate = au; r.toneMapping = tm; r.setRenderTarget(null); G.uMirror.value = this.mt.texture; G.uMirrorOn.value = 1;
  }
  // Another look at the same scene into a small picture, for the mirrors of a truck.
  second(scene, cam, rt) { const r = this.r, a = r.shadowMap.autoUpdate, on = G.uMirrorOn.value; r.shadowMap.autoUpdate = false; G.uMirrorOn.value = 0; cam.updateMatrixWorld(); r.setRenderTarget(rt); r.clear(); r.render(scene, cam); r.setRenderTarget(null); r.shadowMap.autoUpdate = a; G.uMirrorOn.value = on; }
  // pip: { cam, x, y, w, h } in CSS pixels from the bottom left, a second camera in a corner
  render(scene, cam, t) {
    const r = this.r, q = this.pip; this.pip = null; r.info.reset(); G.uTime.value = t; if (!this.hi) { r.setRenderTarget(null); r.render(scene, cam); if (q) { r.setScissorTest(true); r.setScissor(q.x, q.y, q.w, q.h); r.setViewport(q.x, q.y, q.w, q.h); const a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(scene, q.cam); r.shadowMap.autoUpdate = a; r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h); } return; }
    r.setRenderTarget(this.main); r.render(scene, cam); if (q) { const m = this.main, k = this.W / this.w, a = r.shadowMap.autoUpdate; m.scissorTest = true; m.scissor.set(q.x * k, q.y * k, q.w * k, q.h * k); m.viewport.copy(m.scissor); r.setRenderTarget(m); r.shadowMap.autoUpdate = false; r.render(scene, q.cam); r.shadowMap.autoUpdate = a; m.scissorTest = false; m.viewport.set(0, 0, this.W, this.H); m.scissor.copy(m.viewport); } const { m, levels: L } = this, S = this.grade;
    const ao = m.ao.uniforms; ao.d.value = this.main.depthTexture; ao.pi.value.copy(cam.projectionMatrixInverse); ao.px.value.set(2 / this.W, 2 / this.H); ao.nf.value.set(cam.near, cam.far); if (S.ao > 0) { this.blit(m.ao, this.aoT[0]); m.blur.uniforms.t.value = this.aoT[0].texture; m.blur.uniforms.px.value.set(2 / this.W, 2 / this.H); this.blit(m.blur, this.aoT[1]); }
    let src = this.main.texture, sw = this.W, sh = this.H; L.forEach(([a], i) => { const u = m.down.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; this.blit(m.down, a); src = a.texture; sw = a.width; sh = a.height; });
    for (let i = L.length - 2; i >= 0; i--) { const u = m.up.uniforms, below = i === L.length - 2 ? L[i + 1][0] : L[i + 1][1]; u.t.value = below.texture; u.b.value = L[i][0].texture; u.px.value.set(1 / below.width, 1 / below.height); u.k.value = .85; this.blit(m.up, L[i][1]); }
    const e = m.end.uniforms; e.t.value = this.main.texture; e.bloom.value = L[0][1].texture; e.ao.value = this.aoT[1].texture; e.exposure.value = this.r.toneMappingExposure; e.uBloom.value = S.bloom; e.uAO.value = S.ao; e.uTime.value = t % 7; e.uSat.value = S.sat; e.uCon.value = S.con; e.px.value.set(1 / this.W, 1 / this.H); e.uTintC.value.copy(S.tint); this.blit(m.end, null);
  }
}
