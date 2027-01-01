// Most of an hour in the yard of a warehouse, in six seconds: a container is emptied or filled while the clock runs. The truck on the
// road stays where it is; this is a second one, backed up to a ramp in front of the building.
import * as THREE from '../vendor/three.js';
import { Solid } from '../gfx/solid.js';
import { esc } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { pick } from '../ui/papers.js';
import { hhmm } from '../gfx/sun.js';
import { forklift } from '../world/hall.js';
import { vehicle, poseVehicle, dropVehicle } from '../city/cars.js';
import { look, blink } from '../city/folk.js';
import { num } from '../i18n.js';
import { GOODS, PACK, minutes, low } from '../sim/goods.js';
import { Rng, hash } from '../sim/rng.js';
import { lerp, smooth } from '../world/path.js';

const SEC = 6.4, FLOOR = 1.34, W = { strip: ['Unloading', 'Bongkar'], stuff: ['Loading', 'Muat'], skip: ['Skip', 'Lewati'] }, clamp = (v) => Math.max(0, Math.min(1, v));
// one pallet of it, or one piece when it is that big
function lump(k, g, r) {
  const P = g.pack, wood = () => { for (const z of [-.42, 0, .42]) k.box(1.14, .1, .1, 'wood:#a5764a', 0, .02, z); k.box(1.14, .035, 1.06, 'wood:#b08254', 0, .12, 0); };
  if (P === 'coil') { k.geo(new THREE.CylinderGeometry(.62, .62, 1.05, 28).rotateX(Math.PI / 2), 'plate:#aeb6b9', 0, .72, 0).geo(new THREE.CylinderGeometry(.25, .25, 1.07, 18).rotateX(Math.PI / 2), 'paint:#1b2022', 0, .72, 0); for (const z of [-.3, 0, .3]) k.geo(new THREE.TorusGeometry(.625, .012, 4, 28), 'plate:#6b7477', 0, .72, z); for (const x of [-.42, .42]) k.box(.2, .2, 1.1, 'wood:#9a7046', x, .02, 0); return; } wood();
  if (P === 'bag') { for (let y = 0; y < 6; y++) for (const a of [-1, 1]) for (const b of [-1, 0, 1]) { const w = y % 2; k.geo(new THREE.SphereGeometry(.5, 10, 7).scale(w ? .62 : .58, .2, w ? .38 : .36), 'plaster:#e6dfcb', a * .27 + r.range(-.02, .02), .24 + y * .17, b * .34, 0, r.range(-.06, .06)); } }
  else if (P === 'drum') { for (const x of [-.29, .29]) for (const z of [-.29, .29]) { k.cyl(.27, .84, 'paint:#1f4f8f', x, .16, z, .27, 16); for (const y of [.2, .44, .7, .97]) k.cyl(.283, .025, 'paint:#173d70', x, y, z, .283, 16); k.cyl(.04, .03, 'plate:#c9cfd0', x + .12, 1, z, .04, 8); } }
  else if (P === 'crate') { k.box(1.08, 1.05, 1.02, 'wood:#a98254', 0, .16, 0); for (const s of [-1, 1]) { for (const e of [-.48, 0, .48]) k.box(.09, 1.05, .025, 'wood:#8a6840', e, .16, s * .525).box(.025, 1.05, .09, 'wood:#8a6840', s * .555, .16, e); for (const y of [.18, 1.1]) k.box(1.1, .09, .03, 'wood:#8a6840', 0, y, s * .53).box(.03, .09, 1.06, 'wood:#8a6840', s * .56, y, 0); } }
  else if (P === 'loose') { for (const x of [-.29, .29]) for (const z of [-.28, .28]) for (let y = 0; y < 5; y++) k.geo(new THREE.TorusGeometry(.2, .082, 8, 18).rotateX(Math.PI / 2), 'rubber:#fff', x + r.range(-.02, .02), .25 + y * .168, z + r.range(-.02, .02)); }
  else if (P === 'pal') { k.box(1.1, 1.14, 1.02, 'tarp:#dfe5e6', 0, .16, 0); for (const y of [.4, .8, 1.14]) k.box(1.12, .02, 1.04, 'tarp:#c3ccce', 0, y, 0); }
  else for (let y = 0; y < 4; y++) for (const x of [-.37, 0, .37]) for (const z of [-.26, .26]) k.box(.355, .285, .5, 'carton:#fff', x, .158 + y * .29, z, r.range(-.02, .02));
}
export class Works {
  // H: the hand-over it belongs to. s: the stop. fill: loading instead of unloading
  constructor(H, s, fill) {
    const D = this.D = H.D, C = this.C = D.city, u = s.u, g = this.g = GOODS[s.good], h = D.haul, app = D.app; this.fill = fill; this.t = 0; this.end = false; this.who = H.who; this.me = H.me; this.h0 = app.engine.weather.hour; this.mins = minutes(s.good, s.n); this.n = s.n; this.gone = 0; this.r = new Rng(hash(h.seed + s.id));
    const c = Math.cos(u.ry), q = Math.sin(u.ry), front = u.d / 2 - u.yard, V = front + 12.6; this.at = (a, b) => [u.x + a * c + (V + b) * q, u.z - a * q + (V + b) * c]; this.ry = u.ry; this.wall = -12.6;                        // a: along the front, b: towards the street from where the truck stands
    const [x, z] = this.at(-10.2, 0), ry = u.ry + Math.PI, k = this.k = { x, z, ry, v: 0, steer: 0, tow: { ry } }, V3 = this.car = vehicle('trailer', app.p.paint, h.paint, C.mat, C.signs[0], { cold: h.cold !== undefined, dg: fill ? null : h.dg, open: true }); poseVehicle(V3, k, 0, true, 0); C.scene.add(V3); const G = this.G = new THREE.Group(), S = new Solid(6000), put = (a, b, t, f) => { const [X, Z] = this.at(a, b); S.at(X, Z, u.ry + t); f(); };
    // the ramp up to the floor of the box, cones, a pallet jack
    put(0, 0, 0, () => { const L = 7, tilt = Math.atan2(FLOOR - .06, L); S.quad([2, FLOOR, 1.12], [2 + L, .05, 1.12], [2 + L, .05, -1.12], [2, FLOOR, -1.12], 'plate:#7f8a8d'); for (let i = 1; i < 14; i++) { const a = i / 14; S.box(.05, .025, 2.2, 'plate:#a3adaf', 2 + L * a, lerp(FLOOR, .05, a), 0, 0, 0, -tilt); } for (const e of [-1.17, 1.17]) S.beam([2, FLOOR + .06, e], [2 + L, .12, e], .09, .18, 'paint:#d9a21b').beam([2, FLOOR - .12, e], [2 + L * .92, .02, e], .07, .12, 'paint:#33393c'); for (const a of [2.3, 4.6]) for (const e of [-1, 1]) S.box(.09, lerp(FLOOR, .05, (a - 2) / L), .09, 'paint:#33393c', a, 0, e); for (const [a, b] of [[10.4, 2.2], [12.6, 3.4], [1, 3.1]]) S.cyl(.17, .02, 'rubber:#fff', a, .03, b, .17, 10).cyl(.12, .46, 'paint:#dd5a1c', a, .05, b, .03, 12).cyl(.085, .09, 'paint:#eceae2', a, .25, b, .066, 12); });
    if (g.pack === 'flexi') put(0, 0, 0, () => { S.box(1.5, .7, .9, 'paint:#1f6b3f', 10.6, .1, -1.9).cyl(.3, .5, 'plate:#9aa3a5', 10.9, .8, -1.9, .3, 14).box(.4, .5, .5, 'paint:#22282b', 10.1, .8, -1.9); let p = [9.9, .5, -1.7]; for (const q of [[9, .12, -1.5], [7.6, .08, -1.5], [5, .12, -1.45], [2.6, 1.1, -1.3], [1.9, 1.9, -.6], [.6, 1.8, -.1]]) { S.tube(p, q, .065, 'rubber:#fff', 8); p = q; } });
    G.add(S.mesh(C.mat)); C.scene.add(G); const N = this.N = g.pack === 'flexi' ? 0 : g.pack === 'coil' ? 4 : 16;
    if (N) { const b = new Solid(4000); lump(b, g, this.r); const m = this.M = b.instanced(C.mat, N * 2 + 1); m.frustumCulled = false; m.setColorAt?.(0, new THREE.Color('#fff')); G.add(m); this.lift = forklift(C); this.lift.scale.setScalar(1); C.scene.add(this.lift); } else { const b = new Solid(800); b.geo(new THREE.SphereGeometry(1, 20, 12).scale(5.6, 1, 1.1), 'plaster:#e9e6da', 0, 0, 0); const m = this.sack = b.mesh(C.mat); m.matrixAutoUpdate = true; G.add(m); }
    this.men = [1, 2, 3].map((i) => look(hash(u.id) % 500 + i * 37, 'worker')); const el = this.el = document.createElement('div'); el.className = 'lapsed'; el.innerHTML = `<div class="lapse"><div><b>${esc(u.name)}</b><span>${pick(W[fill ? 'stuff' : 'strip'])}, ${esc(low(pick(g.n)))}</span></div><time></time><div class="bar"><i></i></div><em></em></div><button class="skip">${pick(W.skip)}</button>`; document.body.append(el); el.querySelector('.skip').onclick = () => { sfx.tap(); this.t = SEC; }; this.done = new Promise((ok) => { this.ok = ok; }); sfx.rattle(.5); sfx.clang?.(.4);
  }
  put(i, x, y, z, ry) { const o = this.o ??= new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.updateMatrix(); this.M.setMatrixAt(i, o.matrix); }
  // where a pallet stands inside the box, and where it waits in front of the building
  inside(i) { const two = this.g.pack !== 'coil', j = two ? i >> 1 : i, a = 1.6 - .75 - (two ? j * 1.36 : 1.2 + j * 2.8); return [a, two ? (i % 2 ? .57 : -.57) : 0]; }
  waiting(i) { const two = this.g.pack !== 'coil'; return two ? [3.6 + (i % 4) * 1.5, this.wall + 2.2 + (i >> 2) * 1.35] : [4.4 + i * 1.9, this.wall + 2.8]; }
  // the forklift goes round: up the ramp, into the box, back down, round the corner, sets it down, and again
  step(dt) {
    this.t += dt; const u = clamp(this.t / SEC), e = lerp(u, smooth(u), .5), W = this.D.app.engine.weather, m = this.mins / 60 * e; W.hour = (this.h0 + m) % 24; const p = this.p = this.fill ? 1 - e : e, n = Math.round(this.n * e), q = this.el.firstChild.children; q[1].textContent = hhmm(W.hour); q[2].firstChild.style.width = Math.round(e * 100) + '%'; q[3].textContent = this.g.pack === 'flexi' ? `${num(e * 21, 1)} t` : `${num(n)} / ${num(this.n)} ${pick(PACK[this.g.pack])}`; const k = Math.floor(e * 9); if (k !== this.beat) { this.beat = k; k % 3 ? sfx.clunk() : sfx.tap(); } if (this.t >= SEC + .35 && !this.end) { this.end = true; this.ok(); }
  }
  draw(now) {
    const { C, N, p } = this, K = C.folk, more = C.life.people.more ??= [], turn = (a, b) => Math.atan2(-(b[1] - a[1]), b[0] - a[0]); if (this.M) {
      const out = Math.min(N, Math.floor(p * N + 1e-6)); let i = 0; for (let j = out + (this.end ? 0 : 1); j < N; j++) { const [a, b] = this.inside(j), [x, z] = this.at(a, b); this.put(i++, x, FLOOR, z, this.ry); } for (let j = 0; j < out; j++) { const [a, b] = this.waiting(j), [x, z] = this.at(a, b); this.put(i++, x, .03, z, this.ry); }
      const T = 2.15, c = (this.t / T + .1) % 1, go = this.fill ? 1 - c : c, L = this.lift, P = [[-1.6, 0, FLOOR], [2, 0, FLOOR], [9, 0, .05], [10.9, -1.4, .05], [9.6, -5.4, .05], [6.4, this.wall + 5.2, .05]], f = go < .5 ? go * 2 : 2 - go * 2, v = smooth(f) * (P.length - 1), a = Math.min(P.length - 2, Math.floor(v)), w = v - a, A = P[a], B = P[a + 1], [x, z] = this.at(lerp(A[0], B[0], w), lerp(A[1], B[1], w)), y = lerp(A[2], B[2], w), face = [Math.PI, Math.PI, Math.PI, Math.PI * .72, Math.PI * .5, Math.PI * .5], ry = this.ry + lerp(face[a], face[a + 1], w); L.position.set(x, y, z); L.rotation.y = ry; L.rotation.order = 'YXZ'; L.rotation.z = a === 1 ? Math.atan2(FLOOR, 7) : 0; const full = go < .5; L.userData.mast.position.y = .16; if (full && out < N && !this.end) this.put(i++, x + Math.cos(ry) * 1.5, y + .22, z - Math.sin(ry) * 1.5, ry); this.M.count = i; this.M.instanceMatrix.needsUpdate = true; more.push({ x, z, fx: Math.cos(ry), fz: -Math.sin(ry), v: 2, len: 2, wid: 1.2 });
      K?.put(this.men[0], x - Math.cos(ry) * .4, y + .02, z + Math.sin(ry) * .4, ry, 'steer', now * .9);
    } else { const s = this.sack, f = 1 - p, [x, z] = this.at(-4.5, 0); s.position.set(x, FLOOR + .1 + .45 * f, z); s.rotation.y = this.ry; s.scale.set(1, Math.max(.06, .55 * f), .98); }
    if (!K) return; const you = this.at(10.4, 4), they = this.at(9.2, 4.2); K.put(this.me, you[0], .05, you[1], turn(you, this.at(2, 0)), 'idle', now * .9, { face: [0, blink(now, 1)] }); K.put(this.who.body, they[0], .05, they[1], turn(they, this.at(2, 0)), 'tablet', now * .8, { face: [0, blink(now, 2)] });
    for (const [i, off] of [[1, 0], [2, .5]]) { const c = (now * .42 + off) % 1, f = c < .5 ? c * 2 : 2 - c * 2, a = this.at(lerp(2.6, 8.2, f), lerp(-2.3, this.wall + 3.6, f)), to = this.at(c < .5 ? 8.2 : 2.6, c < .5 ? this.wall + 3.6 : -2.3); K.put(this.men[i], a[0], .05, a[1], turn(a, to), 'walk', now * 2.4 + i); }
  }
  eye(c) { const u = clamp(this.t / SEC), at = (a, b, y) => { const [x, z] = this.at(a, b); return [x, y, z]; }, tall = c.aspect < .8, p = at(lerp(15.2, 13.2, u), lerp(8.6, 7.6, u), lerp(3.3, 2.9, u)), l = at(lerp(2.6, 2.1, u), lerp(-3.8, -3.4, u), 2.05); c.position.set(...p); c.lookAt(...l); c.fov = tall ? 62 : 45; c.near = .1; c.updateProjectionMatrix(); this.D.app.engine.stage.focus = null; }
  leave() { if (this.left) return; this.left = true; this.ok(); this.el.remove(); const S = this.C.scene; S.remove(this.car); dropVehicle(this.car); S.remove(this.G); this.G.traverse((o) => o.geometry?.dispose()); if (this.lift) { S.remove(this.lift); this.lift.traverse((o) => o.geometry?.dispose()); } }
}
