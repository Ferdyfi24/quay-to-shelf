// Real skies on a clock that runs. The sun climbs and sinks where it really does over Tanjung Priok; photographed skies blend
// into each other around it, and with them the light, the haze, the reflections, the street lamps and the rain.
import * as THREE from '../vendor/three.js';
import { G, noiseTexture } from './shared.js';
import { sun, dayOf, moonAge, riseSet } from './sun.js';

const D = Math.PI / 180, LOW = -4, ROWS = 1.7, N = 128;
const HIGH = { dawn: 6.2, morning: 38.8, noon: 47.1, dusk: 2, night: 40, storm: 40 };                                  // how high the sun stands in each photograph
// One entry per height of the sun. pic, k: photograph and its tint. sun: strength, colour. exp: camera exposure. lamp: how lit the city is.
const KEY = {
  night:   { e: -13,  pic: 'night',   k: [1, 1, 1],       sun: [.42, '#a9c4ff'], sky: 3,    exp: 2.1,  dome: 1,    haze: [.0014, .012],  lift: 1,    glow: '#ffc194', glowK: .027, flat: .85, soft: 9, fade: .16, calm: .7, lamp: 1, ground: '#2c2722', star: 1 },
  blue:    { e: -5.5, pic: 'dawn',    k: [.075, .1, .19], sun: [0, '#ff8a5a'],   sky: 1.9,  exp: 1.75, dome: 1.1,  haze: [.0019, .010],  lift: 1,    glow: '#ffb070', glowK: .012, fade: .16, calm: .9, lamp: .94, ground: '#38363c', star: .35, band: [.07, '#ff7a3c'] },
  sunrise: { e: .6,   pic: 'dawn',    k: [.42, .34, .4],  sun: [.95, '#ff8646'], sky: 1.75, exp: 1.22, dome: 1.05, haze: [.0019, .0095], lift: 1.05, fade: .22, calm: .85, lamp: .52, ground: '#5d524c', band: [.22, '#ff8a48'] },
  dawn:    { e: 11,   pic: 'dawn',    k: [1, 1, 1],       sun: [2.9, '#ffb67c'], sky: 1.35, exp: .98,  dome: 1,    haze: [.0015, .009],  lift: 1.05, calm: .8, lamp: 0, ground: '#75685c' },
  morning: { e: 33,   pic: 'morning', k: [1, 1, 1],       sun: [4.6, '#ffe6c4'], sky: 1.5,  exp: .82,  dome: 1.35, haze: [.0008, .0055], lift: 1.75, lamp: 0, ground: '#8d8674' },
  noon:    { e: 56,   pic: 'noon',    k: [1, 1, 1],       sun: [5.2, '#fff3e2'], sky: 1.5,  exp: .74,  dome: 1.3,  haze: [.0006, .006],  lift: 1.95, lamp: 0, ground: '#918b7b' },
  late:    { e: 27,   pic: 'noon',    k: [1.06, .98, .84], sun: [4.5, '#ffdcae'], sky: 1.45, exp: .82, dome: 1.25, haze: [.0008, .006],  lift: 1.7,  lamp: 0, ground: '#8f8470' },
  dusk:    { e: 9,    pic: 'dusk',    k: [.82, .72, .74], sun: [3.6, '#ff9450'], sky: 1.2,  exp: 1.04, dome: 1,    haze: [.0011, .008],  lift: 1,    calm: .55, lamp: .04, ground: '#6c5a50' },
  sunset:  { e: .2,   pic: 'dusk',    k: [.36, .25, .3],   sun: [1.05, '#ff6a34'], sky: 2.1,  exp: 1.26, dome: 1,    haze: [.0014, .0085], lift: .8,   fade: .24, calm: .95, lamp: .6, ground: '#54474a', band: [.2, '#ff6a30'] },
  after:   { e: -5.8, pic: 'dusk',    k: [.085, .075, .15], sun: [0, '#ff7a50'],  sky: 2.1,  exp: 1.75, dome: 1.05, haze: [.0015, .0095], lift: 1,    glow: '#ff9a62', glowK: .014, fade: .15, calm: .9, lamp: .96, ground: '#37343e', star: .3, band: [.07, '#ff5e34'] },
};
const UP = ['night', 'blue', 'sunrise', 'dawn', 'morning', 'noon'], DOWN = ['night', 'after', 'sunset', 'dusk', 'late', 'noon'];
const RAIN = { pic: 'storm', k: [1, 1, 1], calm: .9, fade: .3, lift: 1.25, ground: '#55524d', e: 40 };
const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (a, b, v) => { const u = clamp((v - a) / (b - a)); return u * u * (3 - 2 * u); }, geo = (a, b, u) => Math.exp(lerp(Math.log(a), Math.log(b), u));
// The photograph is stretched so that its sun stands exactly where the sun of the hour stands, below the horizon too.
const warp = (el, inn, now) => (now > 0 && el < now ? el * inn / now : inn + (el - now) * (90 - inn) / (90 - now)), rowOf = (el) => clamp((el - LOW) / (90 - LOW)) ** (1 / ROWS);

const PIC = /* glsl */`vec3 un(vec3 e){ vec3 y = pow(e, vec3(2.2)); return y / max(vec3(.012), 1. - y); }
vec3 pic(sampler2D t, vec3 k, vec3 d, float el){ float e = k.z > 0. && el < k.z ? el * k.y / k.z : k.y + (el - k.z) * (90. - k.y) / (90. - k.z), u = fract(.5 + (atan(d.z, d.x) - k.x) / 6.2831853), v = pow(clamp((e - (${LOW.toFixed(1)})) / ${(90 - LOW).toFixed(1)}, 0., 1.), ${(1 / ROWS).toFixed(5)});
  vec2 q = vec2(u, v), dx = dFdx(q), dy = dFdy(q); if (abs(dx.x) > .5) dx.x -= sign(dx.x); if (abs(dy.x) > .5) dy.x -= sign(dy.x); return un(textureGrad(t, q, dx, dy).rgb); }
vec3 grey(vec3 c){ return vec3(dot(c, vec3(.2126, .7152, .0722))); }`;
const VS = 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position * 10., 1.); gl_Position = p.xyww; }';
const DOME = /* glsl */`uniform sampler2D tA, tB, tC, uRing, uNoise; uniform vec3 kA, kB, kC, cA, cB, cC, uSunDir, uSunCol, uMoon, uPole; uniform float uDisc, uFade, uCalm, uDome, uSoft, uSunAz, uStar, uTurn, uAge, uClear; varying vec3 vD; ${PIC}
float h31(vec3 p){ p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
void main(){ vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))); vec3 c = vec3(0.); if (cA.x + cA.y > 0.) c += pic(tA, kA, d, el) * cA; if (cB.x + cB.y > 0.) c += pic(tB, kB, d, el) * cB; if (cC.x > 0.) c += pic(tC, kC, d, el) * cC;
  c = uDome * mix(grey(c), c, .6 + .4 * uCalm); c /= 1. + uSoft * dot(c, vec3(.333));
  if (uStar > .01 && d.y > 0.) { float a = uTurn; vec3 q = d * cos(a) + cross(uPole, d) * sin(a) + uPole * dot(uPole, d) * (1. - cos(a)), p = q * 150., f = floor(p); float r = h31(f); if (r > .9962) { vec3 o = vec3(h31(f + 7.), h31(f + 13.), h31(f + 19.)) * .5 + .25; float s = length(fract(p) - o); c += uStar * vec3(.75, .85, 1.) * smoothstep(.16, .02, s) * (.05 + .5 * pow(fract(r * 917.), 5.)) * smoothstep(3., 24., el); } }
  float m = dot(d, uMoon); if (uStar > .01 && m > .97) { vec3 x = normalize(cross(vec3(0., 1., 0.), uMoon)), y = cross(uMoon, x); vec2 p = vec2(dot(d, x), dot(d, y)) / .0125; float r = length(p); if (r < 1.) { vec3 n = vec3(p, sqrt(1. - r * r)); float g = uAge * 6.2831853, lit = smoothstep(-.06, .14, dot(n, vec3(sin(g), 0., -cos(g)))); float sea = texture2D(uNoise, p * .16 + .3).r; c = mix(c, vec3(.93, .95, 1.) * (.012 + lit * mix(.34, .62, smoothstep(.35, .62, sea))), smoothstep(1., .93, r) * uStar); } c += uStar * vec3(.55, .68, 1.) * (.5 - .5 * cos(uAge * 6.2831853)) * (pow(m, 900.) * .05 + pow(m, 160.) * .012); }
  vec3 r = texture2D(uRing, vec2(fract(.5 + (atan(d.z, d.x) - uSunAz) / 6.2831853), .5)).rgb; c = mix(c, r, exp(-max(el, 0.) * uFade));
  float s = max(dot(d, uSunDir), 0.); c += uSunCol * (uDisc * (smoothstep(.99985, .99994, s) * 30. + pow(s, 900.) * .9 + pow(s, 60.) * .035)) * smoothstep(-1.2, .4, el);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .004 * (c + .02); gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// The same sky as a light source: no disc, warm ground below. The sun looks east here, and the result is turned to where it stands.
const ENV = /* glsl */`uniform sampler2D tA, uRing; uniform vec3 kA, cA, uGround; uniform float uFade, uCalm; varying vec3 vD; ${PIC}
void main(){ vec3 d = normalize(vD); float el = degrees(asin(clamp(d.y, -1., 1.))); vec3 c = pic(tA, vec3(0., kA.yz), d, el) * cA, r = texture2D(uRing, vec2(fract(.5 + atan(d.z, d.x) / 6.2831853), .5)).rgb; c = mix(c, r, exp(-max(el, 0.) * uFade)); c = min(c, vec3(6.)); c = mix(grey(c), c, uCalm); gl_FragColor = vec4(mix(c, uGround, smoothstep(.0, -.1, d.y)), 1.); }`;

export class Weather {
  constructor(renderer, { dir = 'assets/hi/', shadow = 2048, reach = 300, sharp = 256, rest = 1 } = {}) {
    this.r = renderer; this.dir = dir; this.sharp = sharp; this.rest = rest; this.pics = {}; this.keys = {}; G.uNoise.value ??= noiseTexture(); const V = (x = 0, y = 0, z = 0) => ({ value: new THREE.Vector3(x, y, z) }), F = (v = 0) => ({ value: v }), T = () => ({ value: null });
    this.u = { tA: T(), tB: T(), tC: T(), kA: V(), kB: V(), kC: V(), cA: V(1, 1, 1), cB: V(), cC: V(), uDisc: F(1), uFade: F(.3), uCalm: F(1), uDome: F(1), uSoft: F(), uStar: F(), uTurn: F(), uAge: F(moonAge()), uClear: F(1), uMoon: V(0, 1, 0), uPole: V(0, -Math.sin(6.1 * D), -Math.cos(6.1 * D)), uSunAz: G.uSunAz, uSunDir: G.uSunDir, uSunCol: G.uSunCol, uRing: G.uRing, uNoise: G.uNoise };
    const mk = (u, f, env) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: f, side: THREE.BackSide, depthWrite: false, toneMapped: !env })); m.frustumCulled = false; m.renderOrder = env ? 0 : 50; m.material.depthFunc = THREE.LessEqualDepth; return m; };
    this.dome = mk(this.u, DOME, false); this.eu = { tA: T(), kA: V(), cA: V(), uRing: T(), uGround: V(), uFade: F(), uCalm: F() }; this.envScene = new THREE.Scene(); this.envScene.add(mk(this.eu, ENV, true)); this.pmrem = new THREE.PMREMGenerator(renderer);
    const s = this.sun = new THREE.SunLight('#fff', 3); s.castShadow = true; s.shadow.mapSize.set(shadow, shadow); s.shadow.camera.far = reach; s.shadow.camera.near = 1; s.shadow.bias = -.00025; s.shadow.normalBias = .06; s.shadow.radius = 1.6;
    const o = new Uint16Array(N * 4); this.ringD = o; const ring = this.ring = new THREE.DataTexture(o, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); ring.wrapS = THREE.RepeatWrapping; ring.magFilter = ring.minFilter = THREE.LinearFilter; G.uRing.value = ring;
    this.day = dayOf(); this.seed = 1; this.hour = 9; this.rate = 0; this.wet = 0; this.cloud = 0; this.mixT = 9; this.w = 0; const c = new THREE.Color(), hx = {}; this.rgb = (h) => (hx[h] ??= (c.set(h), [c.r, c.g, c.b]));
  }
  // The scene on show owns the sky and the sun.
  attach(scene) { if (this.scene === scene) return; this.scene = scene; scene.add(this.dome, this.sun); scene.environment = this.envT?.texture || null; scene.environmentRotation.set(0, -G.uSunAz.value, 0); if (this.M) scene.environmentIntensity = this.M.sky; }
  async picture(name) {
    if (this.pics[name]) return this.pics[name]; return this.pics[name] = (async () => { const b = await (await fetch(`${this.dir}sky-${name}.webp`)).blob(), im = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      const t = new THREE.Texture(im); t.flipY = false; t.wrapS = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true; return { t, im }; })();
  }
  // colour just above the horizon, all the way round, with the sun in the middle; haze takes this colour, and it is brighter than the photographed horizon
  horizon(im, K, inn) {
    const c = document.createElement('canvas'); c.width = N; c.height = 8; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; const H = im.height, a = rowOf(warp(.6, inn, K.e)) * H, z = rowOf(warp(6, inn, K.e)) * H; x.drawImage(im, 0, a, im.width, Math.max(1, z - a), 0, 0, N, 8); const p = x.getImageData(0, 0, N, 8).data, raw = new Float32Array(N * 3), out = new Float32Array(N * 3), glow = this.rgb(K.glow || '#000'), band = K.band && this.rgb(K.band[1]);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { let s = 0; for (let j = 0; j < 8; j++) { const y = (p[(j * N + i) * 4 + k] / 255) ** 2.2; s += y / Math.max(.02, 1 - y); } raw[i * 3 + k] = s / 8 * K.k[k]; }
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { let s = 0, w = 0; for (let j = -9; j <= 9; j++) { const q = Math.exp(-j * j / 30); s += raw[((i + j + N) % N) * 3 + k] * q; w += q; } out[i * 3 + k] = s / w; }
    if (K.flat) for (let k = 0; k < 3; k++) { let m = 0; for (let i = 0; i < N; i++) m += Math.min(.2, out[i * 3 + k]); m /= N; for (let i = 0; i < N; i++) out[i * 3 + k] = out[i * 3 + k] * (1 - K.flat) + m * K.flat * .5; }
    for (let i = 0; i < N; i++) { const l = (out[i * 3] + out[i * 3 + 1] + out[i * 3 + 2]) / 3, u = band ? Math.max(0, Math.cos((i / N - .5) * 2 * Math.PI)) ** 3 * K.band[0] : 0; for (let k = 0; k < 3; k++) out[i * 3 + k] = (out[i * 3 + k] * .7 + l * .3) * K.lift + glow[k] * (K.glowK || 0) + (band ? band[k] * u : 0); } return out;
  }
  // Everything one height of the sun needs: its photograph, its horizon, and the light it gives.
  ready(id) { const k = this.keys[id]; if (k) { k.used = this.age; return k.ok ? k : null; } this.make(id); return null; }
  async make(id) {
    const o = this.keys[id] ??= { ok: false, used: this.age }; if (o.job) return o.job; return o.job = (async () => {
      const K = id === 'rain' ? RAIN : KEY[id], inn = HIGH[K.pic], P = await this.picture(K.pic), ring = this.horizon(P.im, K, inn), fix = K.pic === 'night' || K.pic === 'storm', u = this.eu, h = new Uint16Array(N * 4); for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) h[i * 4 + k] = THREE.DataUtils.toHalfFloat(ring[i * 3 + k]); h[i * 4 + 3] = 15360; }
      const rt = new THREE.DataTexture(h, N, 1, THREE.RGBAFormat, THREE.HalfFloatType); rt.wrapS = THREE.RepeatWrapping; rt.magFilter = rt.minFilter = THREE.LinearFilter; rt.needsUpdate = true; const S = K.sun || [1.2], g = this.rgb(K.ground), q = .12 + S[0] * .11 * Math.max(0, Math.sin((fix ? 44 : K.e) * D)) + .06;
      u.tA.value = P.t; u.kA.value.set(0, inn, fix ? inn : K.e); u.cA.value.set(...K.k); u.uRing.value = rt; u.uFade.value = K.fade || .3; u.uCalm.value = K.calm ?? 1; u.uGround.value.set(g[0] * q, g[1] * q, g[2] * q); const env = this.pmrem.fromScene(this.envScene, 0, .1, 100, { size: this.sharp }); rt.dispose(); Object.assign(o, { K, P, ring, env, inn, fix, ok: true }); return o; })();
  }
  // Which two photographs the hour lies between, and how far.
  span(el, up) { const L = up ? UP : DOWN; let i = 0; while (i < L.length - 2 && el >= KEY[L[i + 1]].e) i++; const a = KEY[L[i]], b = KEY[L[i + 1]]; return [L[i], L[i + 1], clamp((el - a.e) / (b.e - a.e)), L]; }
  // Jump to an hour. rain: 0 or 1 keeps it dry or raining from now on, null leaves it to the season.
  async at(hour, rain = null, soft = false) { this.hold = rain; rain ??= shower(this.seed, this.day, hour); const turn = this.turn = (this.turn || 0) + 1, s = sun(this.day, hour), [a, b] = this.span(s.el, s.up); await Promise.all([this.make(a), this.make(b), rain ? this.make('rain') : 0]); if (this.turn !== turn) return; this.hour = hour; if (!soft) this.cloud = this.wet = this.fall = rain; this.now = null; this.tick(0); return this.M; }
  // Hours by name, for missions and links: a little before the thing worth seeing.
  named(n) { const [a, b] = this.rs ??= riseSet(this.day); return { dawn: a - .15, morning: a + 1.9, noon: 10.2, dusk: b - .85, night: b + 1.7, storm: 13.2 }[n] ?? 9; }
  tick(dt) {
    const fly = this.leap > 0 ? 30 : 1, go = dt * (fly > 1 ? fly / 60 : this.rate); if (fly > 1) this.leap -= go; this.hour += go; dt *= fly > 1 ? 14 : 1; if (this.hour >= 24) { this.hour -= 24; this.day = this.day % 365 + 1; this.rs = null; } this.age = (this.age || 0) + dt; const h = this.hour, s = sun(this.day, h), [ia, ib, w0, L] = this.span(s.el, s.up); let A = this.ready(ia), B = this.ready(ib); const U = this.u, i = L.indexOf(ib), nx = s.up ? L[Math.min(L.length - 1, i + 1)] : L[Math.max(0, L.indexOf(ia) - 1)]; if (w0 > .3 && s.up || w0 < .7 && !s.up) this.ready(nx);
    const wantC = this.hold ?? (this.want = shower(this.seed, this.day, h)); this.cloud += clamp(wantC - this.cloud, -dt / 26, dt / 14); this.fall = clamp((this.cloud - .72) / .24) * (wantC > 0 ? 1 : clamp(this.cloud * 1.6 - .7)); this.wet += clamp((this.fall > .1 ? 1 : 0) - this.wet, -dt / 46, dt / 11); let C = this.cloud > 0 || wantC ? this.ready('rain') : null; const R = C ? ease(0, 1, this.cloud) : 0;
    if (!A && !B) return; A ??= B; B ??= A; const w = A === B ? 0 : w0, a = A.K, b = B.K, mix = (f, d = 0) => lerp(a[f] ?? d, b[f] ?? d, w), ex = (f) => geo(a[f], b[f], w), e = s.el, day = clamp(ease(-7, 24, e) * 1.02);
    const M = this.M = { sun: mix('sun') || 0 }; let str = lerp(a.sun[0], b.sun[0], w), ca = this.rgb(a.sun[1]), cb = this.rgb(b.sun[1]), dark = e < -5.6; const col = dark ? this.rgb(KEY.night.sun[1]) : [0, 1, 2].map((k) => lerp(ca[k], cb[k], w)); str *= 1 - .89 * R; if (R) for (let k = 0; k < 3; k++) col[k] = lerp(col[k], [.74, .8, .87][k], R * .8);
    // by day the light comes from the sun, by night from the moon; they change over while neither gives any
    const night = ((h - 18.2 + 24) % 24) / 11.2, az = dark ? 24 + night * 170 : s.az, el = dark ? 26 + 30 * Math.sin(Math.PI * clamp(night)) : Math.max(1.4, e), ce = Math.cos(el * D), dir = G.uSunDir.value.set(Math.cos(az * D) * ce, Math.sin(el * D), Math.sin(az * D) * ce); if (dark) U.uMoon.value.copy(dir); G.uSunAz.value = az * D; G.uSunCol.value.setRGB(col[0] * str, col[1] * str, col[2] * str);
    Object.assign(M, { el: e, az: s.az, night: dark, sky: ex('sky') * lerp(1, .62, R), exp: ex('exp') * lerp(1, 1.08, R), lamp: Math.max(mix('lamp'), .55 * R), rain: this.fall, wet: this.wet, hour: h }); G.uHaze.value.x = Math.max(ex2(a.haze[0], b.haze[0], w), .0022 * R); G.uHaze.value.y = lerp(ex2(a.haze[1], b.haze[1], w), .004, R); G.uLamp.value = M.lamp; G.uWet.value = this.wet < .02 ? 0 : this.wet; G.uRain.value = this.fall; G.uHour.value = h; G.uHome.value = h > 21.5 || h < 4.2 ? lerp(1, .32, clamp(h > 21.5 ? (h - 21.5) / 2.5 : 1)) : h < 6 ? lerp(.32, .8, (h - 4.2) / 1.8) : 1;
    // the dome: both photographs keep their sun where the sun is
    const sa = s.az * D, na = (200 + night * 60) * D, put = (n, K, wt, m) => { U['t' + n].value = K.P.t; U['k' + n].value.set(K.fix ? (K === C ? this.age * .012 : na) : sa, K.inn, K.fix ? K.inn : e); U['c' + n].value.set(K.K.k[0] * wt * m, K.K.k[1] * wt * m, K.K.k[2] * wt * m); }; put('A', A, 1 - w, 1 - R); put('B', B, w, 1 - R); if (C) put('C', C, R, lerp(.012, 1, day)); else { U.cC.value.set(0, 0, 0); U.tC.value ??= A.P.t; }
    U.uFade.value = lerp(mix('fade', .3), .3, R); U.uCalm.value = mix('calm', 1); U.uDome.value = lerp(mix('dome', 1), 1, R); U.uSoft.value = mix('soft') * (1 - R * .7); U.uStar.value = mix('star') * (1 - R); U.uTurn.value = (h - 18) * 15 * D; U.uDisc.value = e < -1.5 ? 0 : (1 - R) ** 2;
    this.sun.position.copy(dir); this.sun.color.setRGB(...col); this.sun.intensity = str; this.r.toneMappingExposure = M.exp;
    // haze ring and soft light change slowly: a few times a second is plenty
    const all = !this.now; this.light(A, B, C || A, (1 - w) * (1 - R), w * (1 - R), C ? R * lerp(.05, 1, day) : 0, all); const sc = this.scene; if (sc) { sc.environment = this.envT.texture; sc.environmentRotation.set(0, -s.az * D, 0); if (!sc.userData.own) sc.environmentIntensity = M.sky; }
    this.mixT += dt; if (!all && this.mixT < .22) return; this.mixT = 0; this.now = 1; const o = this.ringD, dimC = lerp(.012, 1, day), shift = (K) => (K.fix ? (az * D - na) / (2 * Math.PI) : (az - s.az) / 360) * N, sA = shift(A), sB = shift(B), read = (K, x, k) => { const f = ((x % N) + N) % N, q = Math.floor(f), u = f - q; return K.ring[q * 3 + k] * (1 - u) + K.ring[((q + 1) % N) * 3 + k] * u; };
    for (let i = 0; i < N; i++) { for (let k = 0; k < 3; k++) { let v = (read(A, i + sA, k) * (1 - w) + read(B, i + sB, k) * w) * (1 - R); if (C) v += (C.ring[i * 3 + k] * dimC + (e < 2 ? KEYGLOW[k] * (1 - day) * .03 : 0)) * R; o[i * 4 + k] = THREE.DataUtils.toHalfFloat(v); } o[i * 4 + 3] = 15360; } this.ring.needsUpdate = true;
    this.tidy();
  }
  // Soft light of the hour: the finished light maps of two or three skies, added up, one side of the cube for every picture, or for every third.
  light(A, B, C, a, b, c, all) {
    if (!all && this.envT && (this.nap = (this.nap || 0) + 1) % this.rest) return;
    const r = this.r, n = A.env.width; if (!this.envT) { const T = this.envT = new THREE.WebGLCubeRenderTarget(n, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false }); T.texture.colorSpace = A.env.texture.colorSpace; T.texture.isPMREMTexture = true; for (const m of A.env.texture.mipmaps) T.texture.mipmaps.push({ ...m }); this.side = 0; all = true;
      this.eq = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { a: { value: null }, b: { value: null }, c: { value: null }, w: { value: new THREE.Vector3() }, m: { value: 0 }, X: { value: new THREE.Vector3() }, Y: { value: new THREE.Vector3() }, Z: { value: new THREE.Vector3() } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform samplerCube a, b, c; uniform vec3 w, X, Y, Z; uniform float m; varying vec2 v; void main(){ vec3 d = X * v.x + Y * v.y + Z, s = vec3(0.); if (w.x > 0.) s += textureLod(a, d, m).rgb * w.x; if (w.y > 0.) s += textureLod(b, d, m).rgb * w.y; if (w.z > 0.) s += textureLod(c, d, m).rgb * w.z; gl_FragColor = vec4(s, 1.); }', depthTest: false, depthWrite: false, toneMapped: false })); this.eq.frustumCulled = false; this.es = new THREE.Scene(); this.es.add(this.eq); this.ec = new THREE.Camera(); }
    const T = this.envT, u = this.eq.material.uniforms, was = r.getRenderTarget(); u.a.value = A.env.texture; u.b.value = B.env.texture; u.c.value = C.env.texture; u.w.value.set(a, b, c);
    for (let k = 0; k < (all ? 6 : 1); k++) { const f = this.side = (this.side + 1) % 6, S = SIDES[f]; u.X.value.set(...S[0]); u.Y.value.set(...S[1]); u.Z.value.set(...S[2]); for (let m = 0; m < T.texture.mipmaps.length; m++) { T.viewport.set(0, 0, n >> m, n >> m); u.m.value = m; r.setRenderTarget(T, f, m); r.render(this.es, this.ec); } } T.viewport.set(0, 0, n, n); r.setRenderTarget(was);
  }
  // Skies that have not been needed for a while give their memory back.
  tidy() { for (const [id, k] of Object.entries(this.keys)) if (k.ok && this.age - k.used > 40) { k.env.dispose(); delete this.keys[id]; if (!Object.entries(this.keys).some(([q, o]) => (o.ok ? o.P === k.P : (q === 'rain' ? RAIN : KEY[q]).pic === k.K.pic))) { /* nor anybody who is still waiting for it */  k.P.t.dispose(); k.P.im.close?.(); delete this.pics[k.K.pic]; } } }
}
const KEYGLOW = [1, .62, .38], ex2 = geo;
const SIDES = [[[0, 0, -1], [0, -1, 0], [1, 0, 0]], [[0, 0, 1], [0, -1, 0], [-1, 0, 0]], [[1, 0, 0], [0, 0, 1], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, -1, 0]], [[1, 0, 0], [0, -1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, -1]]];   // how the six sides of a cube map lie
// Showers come and go by the season: most afternoons from December to March, seldom in the dry months. Same seed and day, same rain.
const dice = (a, b, c) => { let x = Math.imul(a ^ 0x9e3779b9, 374761393) ^ Math.imul(b, 668265263) ^ Math.imul(c, 1274126177); x = Math.imul(x ^ (x >>> 13), 1103515245); return ((x ^ (x >>> 16)) >>> 0) / 4294967296; };
export function shower(seed, day, h) { const wet = .5 + .5 * Math.cos((day - 20) / 365 * 2 * Math.PI), a = 13 + dice(seed, day, 1) * 4.4, b = .4 + dice(seed, day, 2) * 3; return (dice(seed, day, 3) < .1 + .58 * wet && h > a && h < a + 1 + dice(seed, day, 4) * 1.3) || (dice(seed, day, 5) < .04 + .34 * wet && h > b && h < b + 1 + dice(seed, day, 6)) ? 1 : 0; }
