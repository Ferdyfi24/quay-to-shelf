// People with real bodies: eight dressed figures (MakeHuman, CC0), one skeleton of seventeen bones, movements worked out from how
// people walk. Every movement is laid down once as bone positions in a small texture; the graphics card bends the bodies.
import * as THREE from '../vendor/three.js';
import { G, HAZE, LAMPS } from '../gfx/shared.js';
import { SHADOW } from '../gfx/lite.js';

const PI2 = Math.PI * 2, Q = THREE.Quaternion, V3 = THREE.Vector3, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mixn = (a, b, k) => a + (b - a) * k;
export const KITS = ['tee', 'shirt', 'elder', 'worker', 'rider', 'girl', 'hijab', 'office'];
const TOPS = ['#2f6fa8', '#d9d6cc', '#8c3a2f', '#e9e7e0', '#2c7a4d', '#c98a2f', '#6d4f7c', '#3a4a5c', '#b9a58c', '#1e2a36', '#9c3f55', '#4b8a92', '#c9c2b4', '#55603a'], LOWS = ['#4a5f86', '#33363d', '#6e6350', '#3d4b5e', '#857c69', '#41557c', '#5a4a52', '#8d8168'], SCARF = ['#c7b29a', '#8d6f79', '#37474f', '#d9cdbd', '#54606e', '#a4766a', '#2f4a45', '#e3dccf'], SHELL = ['#1b2024', '#d8d8d4', '#a3231b', '#1f7a45', '#25508c', '#30363a'], HAT = ['#f2c21a', '#f2c21a', '#e9e9e4', '#2467a8', '#e0641a'];
const rgb = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, PAL = { top: TOPS.map(rgb), low: LOWS.map(rgb), scarf: SCARF.map(rgb), shell: SHELL.map(rgb), hat: HAT.map(rgb), ojol: rgb('#1f8f4a') };
// The same number always gives the same person.
export function look(n, kit) {
  const h = (k) => { let t = Math.imul(n * 31 + k * 977 + 7, 0x6d2b79f5); t ^= t >>> 15; t = Math.imul(t, 0x2c1b3c6d); return ((t ^ t >>> 12) >>> 0) / 4294967296; }, k = kit ?? ['tee', 'shirt', 'hijab', 'girl', 'elder', 'hijab', 'tee', 'office', 'shirt', 'girl', 'elder', 'hijab'][Math.floor(h(0) * 12)], of = (L, s) => L[Math.floor(h(s) * L.length)];
  return { kit: KITS.indexOf(k), top: k === 'rider' && h(9) < .45 ? PAL.ojol : of(PAL.top, 1), low: of(PAL.low, 2), skin: .74 + h(3) * .24, hair: k === 'elder' && h(4) < .5 ? 4.5 : .8 + h(4) * .5, extra: k === 'hijab' ? of(PAL.scarf, 5) : k === 'worker' ? of(PAL.hat, 5) : k === 'rider' && h(9) < .45 ? PAL.ojol : of(PAL.shell, 5), size: .95 + h(6) * .09, seed: h(7) };
}

// Somebody whose portrait is known: the same shirt, and the same scarf or helmet.
export const dress = (n, kit, top, extra) => ({ ...look(n, kit), top: rgb(top), ...(extra ? { extra: rgb(extra) } : {}) });

// ---- movements ------------------------------------------------------------------------------------------------------------
// Angles in radians. Legs and arms: forward is plus. Tables follow measured walking: heel strike at 0, toe off at about .6.
const table = (T) => (u) => { u -= Math.floor(u); const n = T.length; let i = 0; while (i < n - 1 && T[i + 1][0] <= u) i++; const a = T[(i + n - 1) % n], b = T[i], c = T[(i + 1) % n], d = T[(i + 2) % n], x1 = i + 1 < n ? c[0] : 1, k = (u - b[0]) / (x1 - b[0]); return .5 * (2 * b[1] + (c[1] - a[1]) * k + (2 * a[1] - 5 * b[1] + 4 * c[1] - d[1]) * k * k + (3 * b[1] - a[1] - 3 * c[1] + d[1]) * k ** 3); };
const HIP = table([[0, .47], [.12, .4], [.3, .1], [.5, -.19], [.6, -.1], [.72, .27], [.85, .52], [.94, .52]]), KNEE = table([[0, .07], [.13, .31], [.3, .15], [.42, .08], [.5, .2], [.6, .66], [.72, 1.06], [.83, .74], [.92, .16]]), ANKLE = table([[0, .02], [.08, -.09], [.22, .05], [.45, .19], [.55, -.02], [.63, -.32], [.73, -.1], [.86, .04]]);
const RHIP = table([[0, .62], [.15, .3], [.3, -.22], [.4, -.3], [.55, .2], [.72, .95], [.86, .92]]), RKNEE = table([[0, .35], [.12, .72], [.28, .35], [.36, .4], [.5, 1.35], [.62, 1.85], [.76, 1.35], [.9, .45]]), RANK = table([[0, .05], [.13, .3], [.3, -.35], [.4, -.4], [.55, -.1], [.75, .05]]);
const base = () => ({ y: null, hy: 0, hr: 0, hp: 0, sp: 0, cy: 0, cr: 0, cp: 0, np: 0, ny: 0, L: [0, 0, 0, 0], R: [0, 0, 0, 0], aL: [0, .13, .2, .1], aR: [0, .13, .2, .1] });      // y null: feet on the ground. legs: hip, knee, ankle, spread. arms: forward, out, elbow, turn in
const S = (p, k = 1, o = 0) => Math.sin(p * PI2 * k + o), bend = (a, b, d) => { d = clamp(d, Math.abs(a - b) + .01, a + b - .004); return [Math.PI - Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1)), Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1))]; };
// where a foot or a hand should be, seen from the hip or the shoulder: forward, up, outward
const foot = (x, y, w = .04) => { const [n, q] = bend(.4, .395, Math.hypot(x, y)), h = Math.atan2(x, -y) + q; return [h, n, n - h, w]; }, hand = (x, y, z = 0) => { const out = Math.atan2(z, Math.max(.02, -y)), v = y < 0 ? -Math.hypot(y, z) : y, [e, q] = bend(.242, .25, Math.hypot(x, v)); return [Math.atan2(x, -v) - q, y < 0 ? out : .12, e, 0]; };
const stand = (o, p = 0) => { o.L = [.02 + p, .05, .03 - p, .05]; o.R = [.02, .05, .03, .05]; return o; };
const CLIPS = {
  walk: [32, (p) => { const o = base(), c = Math.cos(p * PI2); for (const [s, u] of [['L', p], ['R', p + .5]]) o[s] = [HIP(u), KNEE(u), ANKLE(u), -.025]; o.hy = -.07 * c; o.hr = .035 * S(p); o.cy = .13 * c; o.sp = -.04; o.np = .03; o.ny = -.06 * c; o.aL = [-.36 * c + .02, .12, .3 + .2 * Math.max(0, -c), .12]; o.aR = [.36 * c + .02, .12, .3 + .2 * Math.max(0, c), .12]; return o; }],
  run: [24, (p) => { const o = base(), c = Math.cos(p * PI2); for (const [s, u] of [['L', p], ['R', p + .5]]) o[s] = [RHIP(u), RKNEE(u), RANK(u), -.02]; o.hy = -.12 * c; o.cy = .26 * c; o.sp = -.2; o.np = .14; o.lift = .05 * Math.abs(S(p, 1, .6)); o.aL = [-.75 * c + .1, .16, 1.6, .3]; o.aR = [.75 * c + .1, .16, 1.6, .3]; return o; }],
  limp: [32, (p) => { const o = CLIPS.walk[1](p), c = Math.cos(p * PI2); o.R = o.R.map((v, i) => v * (i < 2 ? .45 : .6)); o.hr = .09 * S(p, 1, .4); o.cr = -.07 * S(p, 1, .4); o.sp = -.14; o.np = -.06; o.aR = [.34, .1, .55 + .04 * c, .1]; return o; }],
  // reading the phone on the way
  text: [32, (p) => { const o = CLIPS.walk[1](p); o.aR = [.42, .16, 1.75, .5]; o.np = -.42; o.cy *= .5; return o; }],
  shade: [32, (p) => { const o = CLIPS.walk[1](p); o.aR = hand(.2, -.1, .04); o.cy *= .4; return o; }],
  idle: [32, (p) => { const o = base(), b = S(p); o.hr = .03 + .012 * b; o.cr = -.03; o.L = [.02, .06, .04, .02]; o.R = [.06, .16, .1, .05]; o.cp = .012 * S(p, 2); o.ny = .2 * S(p, 1, 1.1); o.np = -.03; o.aL = [.02 + .02 * b, .13, .25, .12]; o.aR = [.05 - .02 * b, .14, .32, .12]; return o; }],
  phone: [32, (p) => { const o = base(), b = S(p); o.hr = -.03; o.L = [.06, .14, .08, .03]; o.R = [.02, .05, .03, .03]; o.cp = -.03; o.np = -.42 + .02 * b; o.aL = [.05, .14, .3, .1]; o.aR = [.42 + .015 * b, .16, 1.8, .55]; return o; }],
  talk: [48, (p) => { const o = base(), b = S(p); o.hr = .02 * S(p, 1, .5); o.L = [.03, .08, .05, .04]; o.R = [.05, .12, .07, .06]; o.ny = .16 * b; o.np = .05 * S(p, 3); o.aL = [.3 + .2 * S(p, 2), .2, 1.3 + .3 * S(p, 3), .3]; o.aR = [.36 + .25 * S(p, 2, 1.7), .22, 1.4 + .35 * S(p, 3, 2), .3]; o.cy = .06 * S(p, 2); return o; }],
  cross: [32, (p) => { const o = stand(base()); o.cp = .02 + .012 * S(p, 2); o.ny = .28 * S(p, 1, .4); o.aL = [.52, .16, 1.72, 1.1]; o.aR = [.42, .16, 1.75, 1.1]; return o; }],
  cook: [24, (p) => { const o = stand(base(), .03); o.sp = -.1; o.np = -.3; o.aL = [.4, .18, 1.2, .3]; o.aR = [.52 + .1 * S(p, 2), .22 + .08 * S(p, 2, 1.6), 1.1 + .18 * S(p, 2, .8), .3]; return o; }],
  scare: [12, (p) => { const o = base(); o.L = [-.1, .25, .3, .1]; o.R = [.4, .5, .1, .1]; o.sp = .12; o.np = .1; o.aL = [1.4 + .1 * S(p), .5, 1.1, .4]; o.aR = [1.5 + .1 * S(p, 1, 1), .5, 1.2, .4]; return o; }],
  angry: [24, (p) => { const o = stand(base(), .1); o.sp = -.08; o.np = .06; o.aL = [.1, .5, 1.5, 1]; o.aR = [2.2 + .22 * S(p, 2), .25, .9 + .4 * S(p, 2, .6), .1]; o.cy = .1 * S(p, 2); return o; }],
  wave: [24, (p) => { const o = stand(base()); o.aL = [.02, .13, .25, .1]; o.aR = [2.6, .35 + .22 * S(p, 2), .5 + .25 * S(p, 2, .8), 0]; o.np = .1; return o; }],
  halt: [24, (p) => { const o = stand(base()); o.L[3] = o.R[3] = .12; o.aL = [1.5 + .1 * S(p, 2), .5, .12, 0]; o.aR = [1.5 - .1 * S(p, 2), .5, .12, 0]; return o; }],
  carry: [32, (p) => { const o = CLIPS.walk[1](p); o.aL = hand(.4, -.24, .02); o.aR = hand(.4, -.24, .02); o.sp = .06; o.cy = .04 * Math.cos(p * PI2); return o; }],
  push: [32, (p) => { const o = CLIPS.walk[1](p); o.aL = hand(.42, -.2, .03); o.aR = hand(.42, -.2, .03); o.sp = -.2; o.np = .16; o.cy = .03 * Math.cos(p * PI2); return o; }],
  radio: [32, (p) => { const o = base(), b = S(p); o.L = [.04, .1, .06, .04]; o.R = [.02, .05, .03, .05]; o.ny = .35 * S(p, 1, .7); o.aL = [.1, .34, 1, .5]; o.aR = [.8 + .02 * b, .3, 2.25, .5]; return o; }],
  tablet: [32, (p) => { const o = base(), b = S(p); o.L = [.02, .06, .04, .03]; o.R = [.05, .14, .09, .05]; o.np = -.34 + .16 * Math.max(0, S(p, 1, 2)); o.aL = [.25, .12, 1.62, .5]; o.aR = [.42 + .03 * S(p, 3), .16, 1.4 + .05 * S(p, 4), .4]; o.cp = -.02 + .01 * b; return o; }],
  ride: [16, (p) => { const o = base(), b = S(p) * .01; o.y = .93; o.L = foot(.36, -.42, .14); o.R = foot(.36, -.42, .14); o.sp = -.16 + b; o.cp = -.1; o.np = .24; o.aL = hand(.38, -.24, .1); o.aR = hand(.38, -.24, .1); return o; }],
  stop: [16, (p) => { const o = CLIPS.ride[1](p); o.L = foot(.1, -.775, .2); o.sp += .06; o.ny = .2 * S(p); return o; }],                                    // at the lights, one foot down
  pillion: [16, (p) => { const o = CLIPS.ride[1](p); o.y = 1; o.L = foot(.3, -.5, .26); o.R = foot(.3, -.5, .26); o.sp = -.1; o.cp = -.04; o.np = .12; o.aL = hand(.32, -.3, -.02); o.aR = hand(.32, -.3, -.02); return o; }],
  drive: [16, (p) => { const o = base(), b = S(p); o.y = .9; o.L = foot(.5, -.36, .1); o.R = foot(.52, -.34, .1); o.aL = hand(.36, -.14 + .02 * b, .02); o.aR = hand(.36, -.14 - .02 * b, .02); o.ny = .16 * S(p, 1, 1); return o; }],
  // on a forklift: one hand on the wheel, one on the levers; going back means looking over the shoulder
  steer: [16, (p) => { const o = base(), b = S(p); o.y = 1.06; o.L = foot(.5, -.4, .1); o.R = foot(.52, -.38, .1); o.sp = -.05; o.aL = hand(.42, -.17 + .015 * b, -.08); o.aR = hand(.36, -.27, .1); o.ny = .1 * b; return o; }],
  reverse: [16, (p) => { const o = CLIPS.steer[1](p); o.cy = -.55; o.ny = -1; o.aR = hand(-.1, -.34, .22); return o; }],
  sit: [32, (p) => { const o = base(), b = S(p); o.y = .13; o.hp = .1; o.L = foot(.74, -.05, .14); o.R = foot(.46, -.05, .18); o.L[0] -= .1; o.R[0] -= .1; o.sp = -.2; o.cp = -.14 + .02 * b; o.np = -.2 + .03 * b; o.aL = [-.55, .3, .12, 0]; o.aR = hand(.3, -.2, -.02); return o; }],
  help: [32, (p) => { const o = base(), b = S(p); o.y = .47; o.L = foot(.34, -.4, .1); o.R = [.06, 1.72, -.3, .06]; o.sp = -.34; o.cp = -.2; o.np = -.16 + .04 * b; o.aL = [.8 + .06 * b, .1, .55, .1]; o.aR = [.9 - .05 * b, .14, .5, .1]; o.ny = .12 * b; return o; }],
};
export const CLIP = {}; { let at = 0; for (const k in CLIPS) { CLIP[k] = { at, n: CLIPS[k][0] }; at += CLIPS[k][0]; } CLIP.rows = at; }
const HELD = { text: [.012, .15, .074], phone: [.012, .15, .074], radio: [.034, .17, .055], tablet: [.014, .17, .24] };      // what is in the right hand, in metres
const FREE = 20;                                                                          // rows for bodies that fall

const q0 = new Q(), q1 = new Q(), q2 = new Q(), v0 = new V3(), M4 = new THREE.Matrix4();
const turn = (y, r, p) => new Q().setFromAxisAngle(Y, y).multiply(q0.setFromAxisAngle(X, r)).multiply(q1.setFromAxisAngle(Z, p));
class Frame { // one skeleton at rest, and the matrices for a pose
  constructor(J, parent) {
    this.J = J.map((p) => new V3(...p)); this.parent = parent; this.P = J.map(() => new V3()); this.W = J.map(() => new Q()); this.R = J.map(() => new Q()); this.fix = J.map(() => new Q());
    // the models stand with arms and legs apart and elbows bent; this turns every piece straight down
    for (const a of [5, 8, 11, 14]) for (const b of [a, a + 1]) this.fix[b].setFromUnitVectors(this.J[b + 1].clone().sub(this.J[b]).normalize(), v0.set(0, -1, 0)); for (const a of [7, 10]) this.fix[a].copy(this.fix[a - 1]);
    const sole = this.J[13].y; this.sole = [[-.055, -sole + .004], [.155, -sole + .004]];
  }
  solve(o) {
    const { J, P, R, W } = this, set = (b, l) => { const p = this.parent[b]; p < 0 ? R[b].copy(l) : R[b].copy(R[p]).multiply(l); W[b].copy(R[b]).multiply(this.fix[b]); if (p < 0) P[b].copy(J[b]); else P[b].copy(J[b]).sub(J[p]).applyQuaternion(W[p]).add(P[p]); };
    set(0, turn(o.hy, o.hr, o.hp)); set(1, turn(o.cy * .4 - o.hy * .4, o.cr * .5 - o.hr * .5, o.sp)); set(2, turn(o.cy * .6 - o.hy * .6, o.cr * .5 - o.hr * .5, o.cp)); set(3, turn(o.ny * .4, 0, o.np * .45)); set(4, turn(o.ny * .6 - o.cy * .4, 0, o.np * .55 - (o.sp + o.cp) * .6));
    for (const [a, s, k] of [[5, -1, 'aL'], [8, 1, 'aR']]) { const [f, out, e, i] = o[k]; set(a, turn(0, s * -out, 0).multiply(new Q().setFromAxisAngle(Z, f))); set(a + 1, turn(s * i, 0, 0).multiply(q2.setFromAxisAngle(Z, e))); set(a + 2, q2.set(0, 0, 0, 1)); }
    for (const [a, s, k] of [[11, -1, 'L'], [14, 1, 'R']]) { const [h, n, f, w] = o[k]; set(a, turn(0, s * -w, h)); set(a + 1, new Q().setFromAxisAngle(Z, -n)); set(a + 2, turn(0, s * w * .6, f)); }
    // the lowest sole stands on the floor, unless the pose says how high the hips are
    let low = 1e9; if (o.y == null) { for (const b of [13, 16]) for (const [x, y] of this.sole) low = Math.min(low, v0.set(x, y, 0).applyQuaternion(W[b]).add(P[b]).y); low -= o.lift || 0; } else low = P[0].y - o.y; for (const p of P) p.y -= low; return this;
  }
  // the same from turned bones and a place for the hips; and a pose half way between two others
  pose(R, hip) { for (let b = 0; b < 17; b++) { this.R[b].copy(R[b]); this.W[b].copy(R[b]).multiply(this.fix[b]); const p = this.parent[b]; if (p < 0) this.P[b].copy(hip); else this.P[b].copy(this.J[b]).sub(this.J[p]).applyQuaternion(this.W[p]).add(this.P[p]); } return this; }
  locals() { return this.R.map((q, b) => (this.parent[b] < 0 ? q.clone() : this.R[this.parent[b]].clone().invert().multiply(q))); }
  blend(A, a, B, b, k) { const R = this.T ??= this.R.map(() => new Q()); for (let i = 0; i < 17; i++) { R[i].slerpQuaternions(A[i], B[i], k); const p = this.parent[i]; if (p >= 0) R[i].premultiply(R[p]); } return this.pose(R, v0.lerpVectors(a, b, k)); }
  write(A, at) { for (let b = 0; b < 17; b++) { M4.makeRotationFromQuaternion(this.W[b]); const e = M4.elements, j = this.J[b], p = this.P[b], tx = p.x - (e[0] * j.x + e[4] * j.y + e[8] * j.z), ty = p.y - (e[1] * j.x + e[5] * j.y + e[9] * j.z), tz = p.z - (e[2] * j.x + e[6] * j.y + e[10] * j.z), o = at + b * 12; half(A, o, e[0], e[4], e[8], tx); half(A, o + 4, e[1], e[5], e[9], ty); half(A, o + 8, e[2], e[6], e[10], tz); } }
}
const half = (A, o, a, b, c, d) => { const f = THREE.DataUtils.toHalfFloat; A[o] = f(a); A[o + 1] = f(b); A[o + 2] = f(c); A[o + 3] = f(d); };

// ---- bodies ------------------------------------------------------------------------------------------------------------------
const SKIN = /* glsl */`attribute vec4 sI, sW; attribute vec3 aR; uniform sampler2D uBones;
mat4 row_(int y) { mat4 m = mat4(0.); for (int k = 0; k < 3; k++) { int x = int(sI[k]) * 3; float w = sW[k]; if (w < .004) continue; vec4 a = texelFetch(uBones, ivec2(x, y), 0), b = texelFetch(uBones, ivec2(x + 1, y), 0), c = texelFetch(uBones, ivec2(x + 2, y), 0); m += w * mat4(a.x, b.x, c.x, 0., a.y, b.y, c.y, 0., a.z, b.z, c.z, 0., a.w, b.w, c.w, 1.); } return m; }
mat4 body_() { mat4 a = row_(int(aR.x + .5)); return aR.z < .004 ? a : a * (1. - aR.z) + row_(int(aR.y + .5)) * aR.z; }`;
// Everything a crowd needs, loaded once with the other pictures.
let shared = null;
export function loadFolk(lo) {
  return (shared ??= (async () => {
    const dir = lo ? 'assets/lo/' : 'assets/hi/', [bin, im] = await Promise.all([fetch('assets/people.bin').then((r) => r.arrayBuffer()), fetch(dir + 'people.webp').then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))]), n = new DataView(bin).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), at = 4 + n;
    const map = new THREE.Texture(im); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = lo ? 2 : 8; map.needsUpdate = true;
    const geo = info.cast.map((c) => c.lods.map((l) => { const g = new THREE.BufferGeometry(), src = new DataView(bin, at + l.v, l.n * 24), P = new Float32Array(l.n * 3), N = new Int8Array(l.n * 4), U = new Uint16Array(l.n * 2), I = new Uint8Array(l.n * 4), W = new Uint8Array(l.n * 4), R = new Uint8Array(l.n * 4); for (let i = 0; i < l.n; i++) { const o = i * 24; for (let a = 0; a < 3; a++) { P[i * 3 + a] = src.getInt16(o + a * 2, true) / 16000; N[i * 4 + a] = src.getInt8(o + 8 + a); } R[i * 4] = src.getUint8(o + 6); U[i * 2] = src.getUint16(o + 12, true); U[i * 2 + 1] = src.getUint16(o + 14, true); for (let a = 0; a < 4; a++) { I[i * 4 + a] = src.getUint8(o + 16 + a); W[i * 4 + a] = src.getUint8(o + 20 + a); } } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2, true)); g.setAttribute('sI', new THREE.BufferAttribute(I, 4)); g.setAttribute('sW', new THREE.BufferAttribute(W, 4, true)); g.setAttribute('part', new THREE.BufferAttribute(R, 4)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(at + l.i, at + l.i + l.k * 2)), 1)); return g; }));
    const frames = info.cast.map((c) => new Frame(c.joints, info.parent)), H = info.cast.length * CLIP.rows + FREE, W = 17 * 3, A = new Uint16Array(W * H * 4); frames.forEach((f, k) => { for (const c in CLIPS) { const [n, go] = CLIPS[c]; for (let i = 0; i < n; i++) f.solve(go(i / n)).write(A, (k * CLIP.rows + CLIP[c].at + i) * W * 4); } }); const held = {}; frames.forEach((f, k) => { for (const c in HELD) (held[c] ??= [])[k] = Array.from({ length: CLIPS[c][0] }, (_, i) => { f.solve(CLIPS[c][1](i / CLIPS[c][0])); const at = new V3(.03, -.085, -.01).applyQuaternion(f.R[10]).add(f.P[10]), eye = new V3(.09, .11, 0).applyQuaternion(f.R[4]).add(f.P[4]), x = eye.sub(at).normalize(), z = new V3(0, 0, 1).applyQuaternion(f.R[0]), y = new V3().crossVectors(z, x).normalize(); z.crossVectors(x, y); return new THREE.Matrix4().makeBasis(x, y, z).setPosition(at).scale(new V3(...HELD[c])); }); });
    const bones = new THREE.DataTexture(A, W, H, THREE.RGBAFormat, THREE.HalfFloatType); bones.needsUpdate = true; bones.onUpdate = () => { bones.sent = true; };
    const inject = (s, lit, near) => { s.uniforms.uBones = { value: bones }; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SKIN}${near ? '\nattribute vec4 mJ, mL;' : ''}`).replace('#include <begin_vertex>', `vec3 transformed = (body_() * vec4(position${near ? ' + (mJ.xyz * fract(iC.w) + mL.xyz * floor(iC.w) / 31.) * .032' : ''}, 1.)).xyz;`); if (lit) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mat3(body_()) * normal);'); }, cloth = (map, near) => { const m = G.lite ? new THREE.MeshLambertMaterial({ map, alphaTest: .42 }) : new THREE.MeshStandardMaterial({ map, alphaTest: .42, roughness: near ? .66 : .78, envMapIntensity: .95 }); m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, G); inject(s, true, near); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 part, iA, iB, iC; varying vec3 vW, vT; varying vec2 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvec4 w_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw_ = instanceMatrix * w_;\n#endif\nvW = (modelMatrix * w_).xyz; float k_ = part.x; vT = k_ < .5 ? vec3(iA.w, iA.w * .93, iA.w * .84) : k_ < 1.5 ? iA.rgb * 1.75 : k_ < 2.5 ? iB.rgb * 1.75 : k_ < 3.5 ? vec3(.09, .075, .066) * iB.w * 2.1 : k_ < 4.5 ? vec3(1.) : k_ < 5.5 ? iC.rgb * 1.7 : vec3(.03, .036, .04); vG = vec2(k_ > 5.5 ? 1. : 0., k_ > 2.5 && k_ < 4.5 ? 0. : 1.);');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW, vT; varying vec2 vG; uniform float uLamp;${HAZE}${LAMPS}`).replace('#include <map_fragment>', 'vec4 tx_ = texture2D(map, vMapUv); if (vG.x > .5) tx_ = vec4(1.); tx_.a = max(tx_.a, vG.y); diffuseColor *= tx_; diffuseColor.rgb *= vT;').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (uLamp > .02) reflectedLight.directDiffuse += diffuseColor.rgb * lampLight(vW, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * uLamp * uLamp * .75;').replace('#include <opaque_fragment>', 'outgoingLight = haze(outgoingLight, vW);\n#include <opaque_fragment>'); if (G.lite) s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SHADOW); else s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .12, vG.x);');
      // wet eyes: a point of light in each
      if (near) s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'if (vMapUv.x > .75 && vMapUv.x < .875 && vMapUv.y > .5 && vMapUv.y < .75) outgoingLight += vec3(.85) * pow(max(dot(normal, normalize(vec3(-.32, .42, .85))), 0.), 160.) + vec3(.1) * pow(max(dot(normal, normalize(vec3(.3, .2, .93))), 0.), 24.);\n#include <opaque_fragment>');
    }; m.customProgramCacheKey = () => 'folk' + (G.lite ? 'L' : '') + (near ? 'N' : ''); return m; }, m = cloth(map); const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = (s) => inject(s, false); depth.customProgramCacheKey = () => 'folkD'; return { held, info, geo, frames, bones, A, W, m, depth, cloth, free: Array.from({ length: FREE }, (_, i) => i) };
  })());
}

// The same eight people for conversations: finer faces with a jaw and eyelids. Fetched when the first talk is near; without them the
// talk goes on with the bodies of the crowd.
let fine = null;
export function loadNear(a) {
  return (fine ??= (async () => {
    const [bin, im] = await Promise.all([fetch('assets/people-near.gz').then((r) => new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), fetch('assets/people-near.webp').then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))]), n = new DataView(bin).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, n))), at = 4 + n;
    const map = new THREE.Texture(im); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 8; map.needsUpdate = true;
    const geo = info.cast.map((c) => { const g = new THREE.BufferGeometry(), src = new DataView(bin, at + c.v, c.n * 32), P = new Float32Array(c.n * 3), part = new Uint8Array(c.n * 4); const S = (from, T, size, norm) => { const A = new T(c.n * size), k = T.BYTES_PER_ELEMENT; for (let i = 0; i < c.n; i++) for (let j = 0; j < size; j++) A[i * size + j] = k === 2 ? src.getUint16(i * 32 + from + j * 2, true) : T === Int8Array ? src.getInt8(i * 32 + from + j) : src.getUint8(i * 32 + from + j); return new THREE.BufferAttribute(A, size, norm); };
      for (let i = 0; i < c.n; i++) { for (let j = 0; j < 3; j++) P[i * 3 + j] = src.getInt16(i * 32 + j * 2, true) / 16000; part[i * 4] = src.getUint8(i * 32 + 6); } g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', S(8, Int8Array, 4, true)); g.setAttribute('uv', S(12, Uint16Array, 2, true)); g.setAttribute('sI', S(16, Uint8Array, 4, false)); g.setAttribute('sW', S(20, Uint8Array, 4, true)); g.setAttribute('part', new THREE.BufferAttribute(part, 4)); g.setAttribute('mJ', S(24, Int8Array, 4, true)); g.setAttribute('mL', S(28, Int8Array, 4, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin.slice(at + c.i, at + c.i + c.k * 2)), 1)); return g; });
    return { geo, m: a.cloth(map, true), eye: info.cast.map((c) => c.eye) };
  })().catch((e) => { console.warn('faces', e); return null; }));
}

// A crowd in one scene. put() everybody who is about, every frame, then end().
export class Folk {
  constructor(a, { lo = false, max = 60, cast = !lo } = {}) {
    this.a = a; this.g = new THREE.Group(); this.lo = lo; this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.near = lo ? 9 : 22; this.x = this.y = this.z = 0; this.dx = this.dz = 0; this.fresh = true;
    this.m = a.geo.map((L) => L.map((g0, l) => { const g = new THREE.BufferGeometry(); for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]); g.setIndex(g0.index); const n = l ? max : Math.min(max, 24); for (const [k, c] of [['aR', 3], ['iA', 4], ['iB', 4], ['iC', 4]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, a.m, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = a.depth; m.castShadow = cast; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.g.add(m); return m; })); this.thing = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ color: '#0e1113' }), 40); this.thing.frustumCulled = false; this.thing.count = 0; this.g.add(this.thing); this.M = new THREE.Matrix4();
  }
  // the close-up bodies join as a third set
  async faces() { const N = await loadNear(this.a); if (!N || this.fine) return !!N; this.fine = N.geo.map((g0, k) => { const L = this.m[k]; const g = new THREE.BufferGeometry(), n = 5; for (const q in g0.attributes) g.setAttribute(q, g0.attributes[q]); g.setIndex(g0.index); for (const [q, c] of [['aR', 3], ['iA', 4], ['iB', 4], ['iC', 4]]) g.setAttribute(q, new THREE.InstancedBufferAttribute(new Float32Array(n * c), c).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, N.m, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.customDepthMaterial = this.a.depth; m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.g.add(m); if (L) L[2] = m; else this.m.push([m]); return m; }); return true; }
  // where the camera is and which way it looks: far and behind it, nobody is drawn
  eye(cam) { const e = cam.matrixWorld.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; const l = Math.hypot(e[8], e[10]) || 1; this.dx = -e[8] / l; this.dz = -e[10] / l; this.flat = Math.abs(e[9]) < .75; }
  // who: look(). clip and phase in rounds, or free: a row handed out by hold(). to: a second clip to blend into, k of it
  put(who, x, y, z, ry, clip, phase = 0, { rx = 0, rz = 0, free = -1, to = null, k = 0, far = false, size = 1, face = null } = {}) { // face: [mouth open, eyes shut], for somebody in a conversation
    if (this.fresh) { this.fresh = false; this.thing.count = 0; for (const L of this.m) for (const m of L) m.count = 0; } const ex = x - this.x, ez = z - this.z, d = Math.abs(ex) + Math.abs(ez) + Math.abs(y - this.y) * .5; if (this.flat && d > 14 && ex * this.dx + ez * this.dz < -.1 * d) return;
    const m = face && this.fine ? this.fine[who.near ?? who.kit] : this.m[who.kit][far || d > this.near ? 1 : 0], i = m.count; if (i >= m.instanceMatrix.count) return; m.count++; const o = this.o, A = m.geometry.attributes, c = CLIP[clip], b = who.kit * CLIP.rows, u = phase - Math.floor(phase); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(who.size * size); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
    const H = this.a.held[clip]; if (H && !to && free < 0 && d < this.near * 1.6 && this.thing.count < 40) this.thing.setMatrixAt(this.thing.count++, this.M.multiplyMatrices(o.matrix, H[who.kit][Math.floor(u * c.n) % c.n]));
    if (free >= 0) A.aR.setXYZ(i, KITS.length * CLIP.rows + free, 0, 0); else { const f = u * c.n, a = Math.floor(f) % c.n; if (to) A.aR.setXYZ(i, b + c.at + a, b + CLIP[to].at + Math.floor(u * CLIP[to].n), k); else A.aR.setXYZ(i, b + c.at + a, b + c.at + (a + 1) % c.n, d > this.near * 2.4 ? 0 : f - Math.floor(f)); }
    A.iA.setXYZW(i, who.top[0], who.top[1], who.top[2], who.skin); A.iB.setXYZW(i, who.low[0], who.low[1], who.low[2], who.hair); A.iC.setXYZW(i, who.extra[0], who.extra[1], who.extra[2], face ? clamp(face[0], 0, 1) * .99 + Math.floor(clamp(face[1], 0, 1) * 31) : 1);  // sixteen numbers are all a corner may carry, so these two share one
  }
  end() { if (this.fresh) this.thing.count = 0; this.thing.visible = this.thing.count > 0; this.thing.instanceMatrix.needsUpdate = true; if (this.fresh) for (const L of this.m) for (const m of L) m.count = 0; for (const L of this.m) for (const m of L) { m.visible = m.count > 0; if (!m.count) continue; m.instanceMatrix.needsUpdate = true; for (const k of ['aR', 'iA', 'iB', 'iC']) m.geometry.attributes[k].needsUpdate = true; } this.fresh = true; }
  // a row of the bone texture for a body that follows no clip
  hold() { return this.a.free.pop() ?? -1; }
  release(i) { if (i >= 0) this.a.free.push(i); }
  frame(kit) { return this.a.frames[kit]; }
  write(i, f) { const a = this.a, at = (KITS.length * CLIP.rows + i) * a.W * 4; f.write(a.A, at); if (a.bones.sent) a.bones.addUpdateRange(at, a.W * 4); a.bones.needsUpdate = true; }                      // only this row is sent again
}
// Everybody blinks, each in their own time.
export const blink = (now, seed) => { const u = (now + seed * 7.3) % (2.5 + seed * 2.4); return u < .17 ? Math.sin(u / .17 * Math.PI) : .05; };
// metres walked in one round of the clip, measured from the foot on the ground
export const STRIDE = { walk: 1.32, run: 2.5 };
export { CLIPS, Frame };
