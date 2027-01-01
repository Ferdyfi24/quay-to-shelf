// Renderer and camera work: high-range buffer, bloom from real lights, contact shade, reflections in wet ground, film response.
import * as THREE from '../vendor/three.js';
import { G, STILL } from './shared.js';
import { shared, chipName } from './pace.js';

const VS = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const DOWN = /* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first; varying vec2 v;
vec3 s(vec2 o){ vec3 c = texture2D(t, v + o * px).rgb; if (first > .5) { c = min(c, vec3(24.)); float l = dot(c, vec3(.2126, .7152, .0722)); c *= smoothstep(.9, 2.6, l); } return c; }
void main(){ vec3 c = s(vec2(0.)) * .25 + (s(vec2(-1.)) + s(vec2(1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.))) * .125 + (s(vec2(2., 0.)) + s(vec2(-2., 0.)) + s(vec2(0., 2.)) + s(vec2(0., -2.))) * .0625; gl_FragColor = vec4(c, 1.); }`;
const UP = /* glsl */`uniform sampler2D t, b; uniform vec2 px; uniform float k; varying vec2 v; void main(){ vec3 c = vec3(0.); for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) c += texture2D(t, v + vec2(i, j) * px).rgb * (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.); gl_FragColor = vec4(texture2D(b, v).rgb + c / 16. * k, 1.); }`;
// Contact shade from the depth buffer: darkens where surfaces meet, only close by.
const AO = /* glsl */`uniform sampler2D d; uniform mat4 pi; uniform vec2 px; uniform vec2 nf; varying vec2 v;
float lz(float z){ return (nf.x * nf.y) / (nf.y - z * (nf.y - nf.x)); }
vec3 at(vec2 u){ vec2 n = u * 2. - 1.; return vec3(pi[0][0] * n.x + pi[3][0], pi[1][1] * n.y + pi[3][1], -1.) / (pi[2][3] * (texture2D(d, u).x * 2. - 1.) + pi[3][3]); }
void main(){ float z0 = texture2D(d, v).x; if (z0 >= .99999) { gl_FragColor = vec4(1.); return; } vec3 p = at(v); vec3 r1 = at(v + vec2(px.x, 0.)) - p, r2 = p - at(v - vec2(px.x, 0.)), u1 = at(v + vec2(0., px.y)) - p, u2 = p - at(v - vec2(0., px.y)); vec3 dx = abs(r1.z) < abs(r2.z) ? r1 : r2, dy = abs(u1.z) < abs(u2.z) ? u1 : u2; vec3 n = normalize(cross(dx, dy));
  float dist = -p.z, R = clamp(.55 + dist * .016, .5, 2.6), sr = clamp(R / dist * .62, 4. * px.x, .12), phi = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, o = 0.; vec2 d2 = vec2(cos(phi), sin(phi)); const mat2 T2 = mat2(-.7373688, .6754903, -.6754903, -.7373688);
  for (int i = 0; i < TAPS; i++) { d2 = T2 * d2; float r = sqrt((float(i) + .5) / float(TAPS)) * sr; vec2 q = v + vec2(d2.x, d2.y * px.y / px.x) * r; vec3 w = at(q) - p; float l = length(w); o += max(0., dot(w / max(l, 1e-4), n) - .09) * smoothstep(R * 1.6, R * .2, l); }
  o = clamp(1. - o / float(TAPS) * 2.7, 0., 1.); gl_FragColor = vec4(mix(o, 1., smoothstep(90., 170., dist)), dist, 0., 1.); }`;
const BLUR = /* glsl */`uniform sampler2D t; uniform vec2 px; varying vec2 v; void main(){ vec2 c = texture2D(t, v).xy; float s = 0., w = 0.; for (int i = -2; i <= 1; i++) for (int j = -2; j <= 1; j++) { vec2 q = texture2D(t, v + (vec2(i, j) + .5) * px).xy; float k = exp(-abs(q.y - c.y) / (.12 + c.y * .03)); s += q.x * k; w += k; } gl_FragColor = vec4(s / max(w, 1e-4)); }`;
// Sun shafts: the bright sky smeared away from the sun, stopped by whatever stands in front of it.
const RAYS = /* glsl */`uniform sampler2D d, t; uniform vec2 s; varying vec2 v;
void main(){ vec2 st = (s - v) * .92 / 36., q = v + st * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); float a = 0., w = 1., n = 0.; for (int i = 0; i < 36; i++) { vec2 o = abs(q - .5); if (max(o.x, o.y) < .5) a += step(.99999, texture2D(d, q).x) * min(dot(texture2D(t, q).rgb, vec3(.3, .5, .2)), 5.) * w; n += w; w *= .962; q += st; } gl_FragColor = vec4(a / n); }`;
// A lens: everything nearer or further than the point in focus goes soft. Only for conversations.
const LENS = /* glsl */`uniform sampler2D d, t; uniform vec2 px, nf; uniform vec3 f; varying vec2 v;
float lz(float z){ return (nf.x * nf.y) / (nf.y - z * (nf.y - nf.x)); } float coc(vec2 u){ float z = lz(texture2D(d, u).x); return clamp((abs(z - f.x) - f.y) / max(z, .1) * f.z, 0., 1.); }
void main(){ float c0 = coc(v); vec3 s = texture2D(t, v).rgb; float w = 1.; s = min(s, vec3(20.)); for (int i = 0; i < 26; i++) { float a = float(i) * 2.399963, r = sqrt((float(i) + .5) / 26.); vec2 u = v + vec2(cos(a), sin(a)) * r * px * 13.; float k = coc(u); k = smoothstep(r * .8 - .1, r * .8 + .1, max(k, 0.)) * k; s += min(texture2D(t, u).rgb, vec3(20.)) * k; w += k; } gl_FragColor = vec4(s / w, c0); }`;
// Made larger again: a Catmull-Rom curve through sixteen points in five looks, held between its neighbours so that lamps get no dark rims.
const GROW = /* glsl */`vec3 grow(vec2 uv){ vec2 p = uv / px, c = floor(p - .5) + .5, f = p - c, g = f * f, h = g * f, w0 = g - .5 * (h + f), w1 = 1.5 * h - 2.5 * g + 1., w2 = 2. * g - 1.5 * h + .5 * f, w3 = .5 * (h - g), w = w1 + w2, m = (c + w2 / w) * px, a = (c - 1.) * px, b = (c + 2.) * px;
  vec3 o = texture2D(t, m).rgb, l = texture2D(t, vec2(a.x, m.y)).rgb, r = texture2D(t, vec2(b.x, m.y)).rgb, d = texture2D(t, vec2(m.x, a.y)).rgb, u = texture2D(t, vec2(m.x, b.y)).rgb; float ko = w.x * w.y, kl = w0.x * w.y, kr = w3.x * w.y, kd = w.x * w0.y, ku = w.x * w3.y;
  vec3 s = (o * ko + l * kl + r * kr + d * kd + u * ku) / (ko + kl + kr + kd + ku), n = (l + r + d + u) * .25; s += (o - n) * .2; return clamp(s, min(o, min(min(l, r), min(d, u))), max(o, max(max(l, r), max(d, u)))); }`;
// Edges smoothed in the finished picture: where brightness jumps, follow the step both ways to its ends, and mix in the pixel across as far as the
// slanting line would cover it. Brightness is taken as the eye will see it, and lamps are toned down before mixing, so that they do not eat the dark side.
const EDGE = /* glsl */`float seen(vec3 c){ float l = dot(c, vec3(.2126, .7152, .0722)) * exposure; return sqrt(l / (l + .55)); } vec3 down(vec3 c){ return c / (1. + dot(c, vec3(.3333)) * exposure); } vec3 upto(vec3 c){ return c / max(.02, 1. - dot(c, vec3(.3333)) * exposure); }
vec3 calm(vec2 uv){ vec3 m = texture2D(t, uv).rgb, N = texture2D(t, uv + vec2(0., px.y)).rgb, S = texture2D(t, uv - vec2(0., px.y)).rgb, E = texture2D(t, uv + vec2(px.x, 0.)).rgb, W = texture2D(t, uv - vec2(px.x, 0.)).rgb; float q = seen(m), n = seen(N), s = seen(S), e = seen(E), w = seen(W), lo = min(q, min(min(n, s), min(e, w))), hi = max(q, max(max(n, s), max(e, w))), R = hi - lo;
  if (R < max(.045, hi * .14)) { vec3 a = (N + S + E + W) * .25; return clamp(m + (m - a) * uGrow, min(m, a) * .75, max(m, a) * 1.33); }
  float nw = seen(texture2D(t, uv + vec2(-px.x, px.y)).rgb), ne = seen(texture2D(t, uv + px).rgb), sw = seen(texture2D(t, uv - px).rgb), se = seen(texture2D(t, uv + vec2(px.x, -px.y)).rgb), fh = abs(nw + sw - 2. * w) + 2. * abs(n + s - 2. * q) + abs(ne + se - 2. * e), fv = abs(nw + ne - 2. * n) + 2. * abs(w + e - 2. * q) + abs(sw + se - 2. * s); bool H = fh >= fv;
  float a = H ? s : w, b = H ? n : e, ga = abs(a - q), gb = abs(b - q), d = ga >= gb ? -1. : 1., mid = (q + (d < 0. ? a : b)) * .5, lim = max(ga, gb) * .25; vec2 along = H ? vec2(px.x, 0.) : vec2(0., px.y), p = uv + (H ? vec2(0., px.y) : vec2(px.x, 0.)) * d * .5, p1 = p - along, p2 = p + along; float d1 = seen(texture2D(t, p1).rgb) - mid, d2 = seen(texture2D(t, p2).rgb) - mid, l1 = 1., l2 = 1.;
  for (int i = 0; i < 4; i++) { bool g1 = abs(d1) < lim, g2 = abs(d2) < lim; if (!g1 && !g2) break; float k = i < 1 ? 1. : i < 2 ? 2. : 4.; if (g1) { l1 += k; d1 = seen(texture2D(t, p - along * l1).rgb) - mid; } if (g2) { l2 += k; d2 = seen(texture2D(t, p + along * l2).rgb) - mid; } }
  float o = ((l1 < l2 ? d1 : d2) < 0.) != (q < mid) ? .5 - min(l1, l2) / (l1 + l2) : 0., z = clamp(abs((2. * (n + s + e + w) + nw + ne + sw + se) / 12. - q) / R, 0., 1.); z = z * z * (3. - 2. * z); o = max(o, z * z * .5); return upto(mix(down(m), down(H ? (d < 0. ? S : N) : (d < 0. ? W : E)), o)); }`;
const FINAL = /* glsl */`uniform sampler2D t, bloom, ao, rays, lens; uniform float uLens; uniform vec3 uRay; uniform float exposure, uBloom, uAO, uTime, uSat, uCon; uniform vec2 px; uniform vec3 uTintC; uniform float uGrow; varying vec2 v;
vec3 RRT(vec3 x){ vec3 a = x * (x + .0245786) - .000090537, b = x * (.983729 * x + .4329510) + .238081; return a / b; }
vec3 aces(vec3 c){ const mat3 A = mat3(vec3(.59719, .07600, .02840), vec3(.35458, .90834, .13383), vec3(.04823, .01566, .83777)); const mat3 B = mat3(vec3(1.60475, -.10208, -.00327), vec3(-.53108, 1.10813, -.07276), vec3(-.07367, -.00605, 1.07602)); return clamp(B * RRT(A * (c / .6)), 0., 1.); }
#ifdef EDGES
${EDGE}
#else
${GROW}
#endif
void main(){ vec3 c;
#ifdef EDGES
  c = calm(v);
#else
  if (uGrow > .5) c = grow(v); else { c = texture2D(t, v).rgb; vec3 n = texture2D(t, v + vec2(px.x, 0.)).rgb + texture2D(t, v - vec2(px.x, 0.)).rgb + texture2D(t, v + vec2(0., px.y)).rgb + texture2D(t, v - vec2(0., px.y)).rgb; vec3 sh = c + (c - n * .25) * .22; c = clamp(sh, min(c, n * .25) * .8, max(c, n * .25) * 1.25); }
#endif
#ifdef RICH
  if (uLens > 0.) { vec4 b = texture2D(lens, v); c = mix(c, b.rgb, smoothstep(.04, .3, b.a) * uLens); }
  c *= mix(1., texture2D(ao, v).x, uAO); c += texture2D(bloom, v).rgb * uBloom; if (uRay.x + uRay.y > 0.) c += texture2D(rays, v).r * uRay; vec2 q = v - .5; c *= 1. - dot(q, q) * .32;
#endif
  c = aces(c * exposure * uTintC); float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c = mix(c, c * c * (3. - 2. * c), uCon);
  c = mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); c += (fract(sin(dot(gl_FragCoord.xy + uTime, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .012; gl_FragColor = vec4(c, 1.); }`;
export class Stage {
  // soft: a chip that shares its memory with the processor. It gets the same picture with fewer samples, and new shadows for every second one
  constructor(canvas, hi, soft = null) {
    this.hi = hi; this.chip = chipName(); this.soft = soft ?? shared(this.chip);
    // Four samples for every pixel: phones do that nearly for nothing, the built-in chip of a laptop pays a third of the picture for it. That one smooths its edges afterwards.
    this.late = this.soft && !/Mali|Adreno|PowerVR|Apple/i.test(this.chip); this.through = hi || this.late; const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: !this.through, powerPreference: 'high-performance', stencil: false });
    // Values that are the same all over a triangle belong to its first corner. The usual rule, the last one, costs Direct3D an extra step for every triangle: 15 of 50 milliseconds on an Intel chip.
    const e = r.getContext().getExtension('WEBGL_provoking_vertex'); e?.provokingVertexWEBGL(e.FIRST_VERTEX_CONVENTION_WEBGL);
    this.turn = 0; this.seen = { p: new THREE.Vector3(1e9, 0, 0), d: new THREE.Vector3() }; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = this.through ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping; r.info.autoReset = false; this.w = this.h = 1; this.grade = { sat: 1.06, con: .16, bloom: .16, ao: .85, tint: new THREE.Color(1, 1, 1) };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.Camera(); if (this.through) this.passes(); this.turns(); this.mirrorCam = new THREE.PerspectiveCamera(); this.exposure = 1;
  }
  passes() {
    const M = (f, u, defines = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, defines, depthTest: false, depthWrite: false, toneMapped: false }), V = () => ({ value: new THREE.Vector2() }), T = () => ({ value: null }); this.m = { end: M(FINAL, { t: T(), bloom: T(), ao: T(), rays: T(), lens: T(), uLens: { value: 0 }, uRay: { value: new THREE.Vector3() }, exposure: { value: 1 }, uBloom: { value: .15 }, uAO: { value: .8 }, uTime: { value: 0 }, uSat: { value: 1 }, uCon: { value: 0 }, px: V(), uTintC: { value: new THREE.Color(1, 1, 1) }, uGrow: { value: 0 } }, { ...(this.hi ? { RICH: '' } : {}), ...(this.late ? { EDGES: '' } : {}) }) }; if (!this.hi) return;
    Object.assign(this.m, { down: M(DOWN, { t: T(), px: V(), first: { value: 0 } }), up: M(UP, { t: T(), b: T(), px: V(), k: { value: 1 } }), ao: M(AO.replaceAll('TAPS', this.soft ? '8' : '14'), { d: T(), pi: { value: new THREE.Matrix4() }, px: V(), nf: V() }), blur: M(BLUR, { t: T(), px: V() }), rays: M(RAYS, { d: T(), t: T(), s: V() }), lens: M(LENS, { d: T(), t: T(), px: V(), nf: V(), f: { value: new THREE.Vector3() } }) });
  }
  // dpr: pixels drawn to one of the page. out: pixels shown, when that is more. With edges smoothed late the browser does the growing, for nothing, and the picture is made crisper for it
  size(w, h, dpr, out = dpr) {
    if (this.late || !this.through) out = dpr; const shown = out; if (w !== this.w || h !== this.h || shown !== this.shown) { this.w = w; this.h = h; this.shown = shown; this.r.setPixelRatio(shown); this.r.setSize(w, h, false); } const W = Math.max(2, Math.floor(w * dpr)), H = Math.max(2, Math.floor(h * dpr)), same = this.W === W && this.H === H; this.W = W; this.H = H; G.uRes.value.set(W, H); if (!this.through) return; this.m.end.uniforms.uGrow.value = this.late ? .24 + .3 * Math.max(0, Math.min(1, (globalThis.devicePixelRatio || 1) / dpr - 1)) : out > dpr * 1.01 ? 1 : 0; if (same && this.rts) return;
    // small: eleven bits for red and green, ten for blue, half the memory to move
    for (const t of this.rts || []) t.dispose(); const rt = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o }), small = this.soft ? { format: 1022, type: 35899 } : {}; this.main = rt(W, H, { depthBuffer: true, samples: this.late ? 0 : 4, ...small }); this.rts = [this.main]; if (!this.hi) return;
    this.main.depthTexture = new THREE.DepthTexture(W, H); this.levels = []; for (let i = 1; i <= 6; i++) this.levels.push([rt(W >> i, H >> i, small), rt(W >> i, H >> i, small)]); this.aoT = [rt(W >> 1, H >> 1, { format: 1030 }), rt(W >> 1, H >> 1, { format: 1030 })]; this.rayT = rt(W >> 2, H >> 2); this.lensT = rt(W >> 1, H >> 1); this.rts.push(...this.levels.flat(), ...this.aoT, this.rayT, this.lensT);
  }
  // Which shadow maps this picture needs. A built-in chip cannot draw every house again each time. So its near map holds what stands still, over a square around the
  // eye, and is new only when the eye leaves the middle; what moves has a small map of its own for every picture; the far map gets its turn now and then. From high
  // above all ground lies far away: one map is stretched over what can be seen, and the others rest. 1: near, 2: far, 4: what moves
  which(cam) {
    const e = cam.matrixWorld.elements, y = e[13], L = this.sunMap, n = this.turn; if (!L) return 7; this.reach ??= L.camera.far; const high = y > 110, R = high ? Math.min(cam.far, y * 2.3) : this.reach, fresh = high !== this.high || Math.abs(R / L.camera.far - 1) > .12 || this.leapt; this.high = high; if (fresh) { L.camera.far = R; L.normalBias = high ? R * .0007 : .06; } if (!this.soft) return 3; if (high) return fresh || n % 3 === 0 ? 2 : 0;
    const l = Math.hypot(e[8], e[10]) || 1, E = this.hi ? 1 : .62, x = e[12] - e[8] / l * 18 * E, z = e[14] - e[10] / l * 18 * E, N = this.spot, go = fresh || Math.hypot(x - N.x, z - N.z) > 13 * E || n - N.n > 80 || N.s !== STILL.stir; if (go) { N.x = x; N.z = z; N.n = n; N.s = STILL.stir; } return (go ? 1 : 0) | (fresh || n % 6 === 3 ? 2 : 0) | 4;
  }
  turns() {
    const r = this.r, sm = r.shadowMap, draw = sm.render, clear = r.clear, box = new THREE.Vector4(), m0 = new THREE.Matrix4(), f0 = new THREE.Frustum(), E = this.hi ? 64 : 40, c0 = new THREE.OrthographicCamera(-E, E, E, -E, 1, 420), v = new THREE.Vector3(), q = new THREE.Quaternion(), S = this.hi ? 1536 : 1024, mine = ['getViewportCount', 'getCamera', 'getFrustum', 'getViewport', 'updateMatrices']; this.part = 7; this.spot = { x: 1e9, z: 0, n: 0 };
    const tile = (w, i) => () => { r.state.setScissorTest(true); r.state.scissor(box.set(i * w, 0, w, w)); clear.call(r); r.state.setScissorTest(false); };
    sm.render = (lights, scene, cam) => {
      const L = lights.find((l) => l.isSunLight)?.shadow; if (!L || !(sm.autoUpdate || sm.needsUpdate)) return draw.call(sm, lights, scene, cam); this.sunMap = L; if (!this.soft || this.test) return draw.call(sm, lights, scene, cam); const P = this.part, w = L.mapSize.x;
      const pass = (i, o, wipe) => { Object.assign(L, { getViewportCount: () => 1, getCamera: () => L._cameras[i], getFrustum: () => L._frustums[i], getViewport: () => L._viewports[i] }, o); if (wipe) r.clear = wipe; sm.needsUpdate = true; try { draw.call(sm, lights, scene, cam); } finally { for (const k of mine) delete L[k]; r.clear = clear; } };
      if (P & 2) pass(1, null, L.map ? tile(w, 1) : null);
      if (P & 1) { // the square lies on whole texels, so that edges do not creep when it moves on
        q.copy(L._cameras[1].quaternion); const N = this.spot, k = 2 * E / w; v.set(N.x, 0, N.z).applyQuaternion(q.clone().invert()); v.x = Math.round(v.x / k) * k; v.y = Math.round(v.y / k) * k; v.z += 270; c0.position.copy(v.applyQuaternion(q)); c0.quaternion.copy(q); c0.updateProjectionMatrix(); c0.updateMatrixWorld(); L._updateMatrix(c0, m0, f0, L._viewports[0]);
        L.camera.layers.mask = 2; pass(0, { getCamera: () => c0, getFrustum: () => f0, updateMatrices() {} }, tile(w, 0)); L.camera.layers.mask = 1;
      } L._matrices[0].copy(m0);
      if (P & 4) {
        if (!this.moving) { const t = this.moving = new THREE.WebGLRenderTarget(S, S), d = t.depthTexture = new THREE.DepthTexture(S, S, 1014); d.format = 1026; d.compareFunction = 515; d.minFilter = d.magFilter = THREE.LinearFilter; G.uMove.value = d; }
        const map = L.map, off = []; for (const o of STILL) if (o.visible) { o.visible = false; off.push(o); } L.map = this.moving; L.mapSize.set(S, S); L._frameExtents.set(1, 1); try { pass(0, { getCamera: () => c0, getFrustum: () => f0, updateMatrices() {} }); } finally { L.map = map; L.mapSize.set(w, w); L._frameExtents.set(2, 1); for (const o of off) o.visible = true; }
      } G.uMoveOn.value = P & 4 || !this.high ? 1 : 0; if (this.high) { L._cascadeData[0].y = -1; G.uMoveOn.value = 0; }
    };
  }
  // has the view jumped since the picture before? Then the shadows cannot wait
  jumped(cam) { const e = cam.matrixWorld.elements, S = this.seen, x = e[12] - S.p.x, y = e[13] - S.p.y, z = e[14] - S.p.z, c = e[8] * S.d.x + e[9] * S.d.y + e[10] * S.d.z; S.p.set(e[12], e[13], e[14]); S.d.set(e[8], e[9], e[10]).normalize(); return x * x + y * y + z * z > Math.max(5, (e[13] * .03) ** 2) || c < .985; }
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
    const r = this.r, q = this.pip; this.pip = null; r.info.reset(); if (!this.test) { this.part = this.which(cam); r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = this.part > 0; } this.turn++; G.uTime.value = t; if (!this.through) { r.setRenderTarget(null); r.render(scene, cam); if (q) { r.setScissorTest(true); r.setScissor(q.x, q.y, q.w, q.h); r.setViewport(q.x, q.y, q.w, q.h); const a = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.render(scene, q.cam); r.shadowMap.autoUpdate = a; r.setScissorTest(false); r.setViewport(0, 0, this.w, this.h); } return; }
    r.setRenderTarget(this.main); r.render(scene, cam); if (q) { const m = this.main, k = this.W / this.w, a = r.shadowMap.autoUpdate; m.scissorTest = true; m.scissor.set(q.x * k, q.y * k, q.w * k, q.h * k); m.viewport.copy(m.scissor); r.setRenderTarget(m); r.shadowMap.autoUpdate = false; r.render(scene, q.cam); r.shadowMap.autoUpdate = a; m.scissorTest = false; m.viewport.set(0, 0, this.W, this.H); m.scissor.copy(m.viewport); }
    const { m } = this, S = this.grade, e = m.end.uniforms; if (this.hi) this.extras(scene, cam); e.t.value = this.main.texture; e.exposure.value = r.toneMappingExposure; e.uTime.value = t % 7; e.uSat.value = S.sat; e.uCon.value = S.con; e.px.value.set(1 / this.W, 1 / this.H); e.uTintC.value.copy(S.tint);
    this.blit(m.end, null);
  }
  // contact shade, glow, sun shafts and the lens
  extras(scene, cam) {
    const { m, levels: L } = this, S = this.grade, e = m.end.uniforms, ao = m.ao.uniforms; ao.d.value = this.main.depthTexture; ao.pi.value.copy(cam.projectionMatrixInverse); ao.px.value.set(2 / this.W, 2 / this.H); ao.nf.value.set(cam.near, cam.far); if (S.ao > 0) { this.blit(m.ao, this.aoT[0]); m.blur.uniforms.t.value = this.aoT[0].texture; m.blur.uniforms.px.value.set(2 / this.W, 2 / this.H); this.blit(m.blur, this.aoT[1]); }
    let src = this.main.texture, sw = this.W, sh = this.H; L.forEach(([a], i) => { const u = m.down.uniforms; u.t.value = src; u.px.value.set(1 / sw, 1 / sh); u.first.value = i ? 0 : 1; this.blit(m.down, a); src = a.texture; sw = a.width; sh = a.height; });
    for (let i = L.length - 2; i >= 0; i--) { const u = m.up.uniforms, below = i === L.length - 2 ? L[i + 1][0] : L[i + 1][1]; u.t.value = below.texture; u.b.value = L[i][0].texture; u.px.value.set(1 / below.width, 1 / below.height); u.k.value = .85; this.blit(m.up, L[i][1]); }
    // the sun on the screen: strong when it stands low, gone when it is behind you
    const sp = this.sp ??= new THREE.Vector3(), sd = G.uSunDir.value, sc = G.uSunCol.value, L0 = Math.max(sc.r, sc.g, sc.b, .001), low = Math.max(0, 1 - Math.max(0, sd.y) / .62), ahead = cam.getWorldDirection(sp).dot(sd), k = ahead > .15 && sd.y > -.02 && !G.uRain.value ? (.05 + .34 * low * low) * Math.min(1, (ahead - .15) * 2.4) * Math.min(1, L0 * .5) * (S.ray ?? 1) : 0;
    if (k > .004) { sp.setFromMatrixPosition(cam.matrixWorld).addScaledVector(sd, 900).project(cam); const u = m.rays.uniforms; u.d.value = this.main.depthTexture; u.t.value = this.main.texture; u.s.value.set(sp.x * .5 + .5, sp.y * .5 + .5); this.blit(m.rays, this.rayT); } e.rays.value = this.rayT.texture; e.uRay.value.set(sc.r / L0 * k, sc.g / L0 * k, sc.b / L0 * k);
    // focus: { d, room, k } distance in metres, how much stays sharp around it, how strong
    const F = this.focus; e.uLens.value = F ? Math.min(1, F.k * 2) : 0; if (F) { const u = m.lens.uniforms; u.d.value = this.main.depthTexture; u.t.value = this.main.texture; u.px.value.set(1 / this.W, 1 / this.H).multiplyScalar(this.H / 900); u.nf.value.set(cam.near, cam.far); u.f.value.set(F.d, F.room, F.k); this.blit(m.lens, this.lensT); e.lens.value = this.lensT.texture; }
    e.bloom.value = L[0][1].texture; e.ao.value = this.aoT[1].texture; e.uBloom.value = S.bloom; e.uAO.value = S.ao;
  }
}
