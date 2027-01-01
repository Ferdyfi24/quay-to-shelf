// Truck handling, collisions, bots and everyday traffic. Pure numbers, so bots, tests and the race use the same code as the player.
import { FLEET } from './map.js';
import { edges, nodes, around, nearest, paved, isWater, bezier, Line, BOX } from './net.js';
import { B, SITES, TREES, LAMPS, POLES, piers, PARKED, MAST } from './plan.js';
import { near } from './buildings.js';
import { Hard } from './hard.js';
import { HARDMARKS } from './marks.js';
import { portSolids } from './port.js';
import { closed } from './rails.js';
import { clamp01, lerp } from '../world/path.js';
import { TONS, tons, shove, loosen, slide, rejoin, turned } from './shove.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), CELL = 16;

// Solid things in a spatial hash: turned boxes and circles. Buildings are read square by square, the first time somebody comes near.
const SQ = 80; 
export class Ground {
  constructor() {
    this.h = new Map(); this.none = []; this.todo = new Map(); this.last = null; this.wet = 0; const add = (o) => { const k = Math.floor(o.x / SQ) * 4096 + Math.floor(o.z / SQ); let a = this.todo.get(k); if (!a) this.todo.set(k, a = []); a.push(o); }; for (const b of B) add(b); for (const o of SITES) add(o);
    for (const t of TREES) if (t.t !== 'semak') this.ring(t.x, t.z, .24 * t.s + .08, 'tree', { tree: t }); for (const l of LAMPS) this.ring(l.x, l.z, l.arms === 4 ? .5 : .14, 'pole', l.arms === 4 ? null : { lamp: l }); for (const r of POLES) for (const p of r) this.ring(p[0], p[1], .17, 'pole'); for (const p of piers) this.ring(p.x, p.z, 1.15, 'pier'); for (const p of PARKED) this.box({ x: p.x, z: p.z, ry: p.ry }, p.l, p.w, 0, 0, p.kind === 3 ? 'bike' : 'car', { park: p });
    for (const n of nodes) if (n.signal) for (const a of n.A) { const { e, fw } = a, s0 = fw ? e.ta : e.L - e.tb, d = fw ? 1 : -1, q = e.at(s0 + d * 4.4, d * (e.W + MAST)); this.ring(q.x, q.z, .14, 'pole'); if (e.L > 70 && e.c <= 4) { const u = e.at(s0 + d * 26, d * (e.W + MAST)); this.ring(u.x, u.z, .17, 'pole'); } }
    this.hard = new Hard((x, z, w, d, ry) => this.box({ x, z, ry }, w, d, 0, 0, this.name || (Math.min(w, d) < .36 ? 'fence' : 'wall')), (x, z, r) => this.ring(x, z, r, r < .4 ? 'pole' : 'wall')); const g = new Hard(() => {}, () => {}); this.dull = g; for (const f of HARDMARKS) { this.hard.base(); f(this.hard, g); } this.name = 'box'; portSolids(this.hard); this.name = null;
  }
  put(o, x, z, r) { for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) { const k = i * 4096 + j; let a = this.h.get(k); if (!a) this.h.set(k, a = []); a.push(o); } }
  // n: what it is, for the card after a knock
  box(b, w, d, u, v, n, more) { const c = Math.cos(b.ry), s = Math.sin(b.ry), x = b.x + u * c + v * s, z = b.z - u * s + v * c; this.put({ x, z, c, s, a: w / 2, b: d / 2, n, ...more }, x, z, hyp(w, d) / 2 + 1); }
  ring(x, z, r, n, more) { this.put({ x, z, r, n, ...more }, x, z, r + 1); }
  read(x, z) { const i = Math.floor(x / SQ), j = Math.floor(z / SQ); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) { const k = a * 4096 + b, L = this.todo.get(k); if (!L) continue; this.todo.delete(k); this.dull.alt = this.dull; for (const o of L) near(this.hard, this.dull, o); } }
  near(x, z) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL), k = i * 4096 + j; if (this.todo.size && k !== this.last) { this.last = k; this.read(x, z); } return this.h.get(k) || this.none; }
  // 1 on tarmac, less on planting and bare ground
  grip(x, z) { if (paved(x, z)) return 1; for (const o of SITES) if (Math.abs(o.x - x) < o.w && Math.abs(o.z - z) < o.w) { const c = Math.cos(o.ry), s = Math.sin(o.ry), dx = x - o.x, dz = z - o.z; if (Math.abs(dx * c - dz * s) < o.w / 2 + 1 && Math.abs(dx * s + dz * c) < o.d / 2 + 5) return 1; } return .5; }
  stop(x, z) { return isWater(x, z) || x < BOX[0] - 6 || x > BOX[2] + 6 || z > BOX[3] + 6; }
}

let one = null; export const theGround = () => (one ??= new Ground());                                                   // built once, kept between jobs
// Does a disc at (sx, sz) overlap this post or box? Leaves the way out in HIT.
export const HIT = { x: 0, z: 0, pen: 0 }; const ROLL = ['car', 'car', 'car', 'bike', 'car', 'truck', 'bus', 'truck'];
export function touch(o, sx, sz, r) {
  if (o.off) return false;
  if (o.r !== undefined) { const dx = sx - o.x, dz = sz - o.z, d = hyp(dx, dz) || 1e-4; if (d >= r + o.r) return false; HIT.x = dx / d; HIT.z = dz / d; HIT.pen = r + o.r - d; return true; }
  const A = Array.isArray(o), cx = A ? (o[0] + o[2]) / 2 : o.x, cz = A ? (o[1] + o[3]) / 2 : o.z, c = A ? 1 : o.c, s = A ? 0 : o.s, a = A ? (o[2] - o[0]) / 2 : o.a, b = A ? (o[3] - o[1]) / 2 : o.b, u = (sx - cx) * c - (sz - cz) * s, v = (sx - cx) * s + (sz - cz) * c, pu = clamp(u, -a, a), pv = clamp(v, -b, b); let du = u - pu, dv = v - pv; const d = hyp(du, dv); if (d >= r) return false; // box, in its own axes; plain arrays are upright boxes
  if (d < 1e-4) { const e = [u + a, a - u, v + b, b - v], i = e.indexOf(Math.min(...e)); [du, dv] = [[-1, 0], [1, 0], [0, -1], [0, 1]][i]; HIT.pen = e[i] + r; } else { du /= d; dv /= d; HIT.pen = r - d; } HIT.x = du * c + dv * s; HIT.z = -du * s + dv * c; return true;
}

export class Truck {
  constructor(type, x, z, ry) { this.type = type; this.f = FLEET[type]; this.x = x; this.z = z; this.ry = ry; this.v = 0; this.steer = 0; this.care = 100; this.dist = 0; this.hit = 0; this.lat = 0; this.acc = 0; this.tow = type === 'trailer' ? { ry, l: 7.6 } : null; }
  get fx() { return Math.cos(this.ry); } get fz() { return -Math.sin(this.ry); } get len() { return this.f.len; } get wid() { return this.f.wide; }
  // input: { gas, brake, steer } each -1..1 or 0..1
  step(dt, input, ground, others = []) {
    const f = this.f, slip = this.slip = 1 - .24 * (ground.wet || 0), grip = ground.grip(this.x, this.z), top = f.top * grip, v0 = this.v, big = f.grip ? 1 : 0; this.grip = grip; this.hit = Math.max(0, this.hit - dt);
    this.steer += clamp(input.steer - this.steer, -dt * (big ? 3 : 4.2), dt * (big ? 3 : 4.2));
    if (input.gas > 0) this.v += f.acc * (this.pull ?? 1) * input.gas * dt * (this.v < 0 ? 2 : Math.max(0, 1.12 - this.v / top));
    if (input.hold) this.v = 0; else if (input.rev) this.v = Math.max(-3, this.v - f.acc * .8 * dt); else if (input.brake > 0) this.v = this.v > .3 || input.auto ? Math.max(0, this.v - (big ? 10.5 * slip * (this.halt ?? 1) : 17) * input.brake * dt) : Math.max(big ? -5 : -4.2, this.v - f.acc * .7 * input.brake * dt);
    this.v -= this.v * (input.gas > 0 ? .03 : big ? .28 : .5) * dt; if (this.v > top) this.v -= (this.v - top) * Math.min(1, dt * 2.4);
    if (!input.gas && !input.brake && Math.abs(this.v) < .12) this.v = 0;
    if (this.slosh) { const w = this.wave ??= { x: 0, v: 0 }, a = (this.v - v0) / Math.max(dt, 1e-4); w.v += (-a * .5 - w.x * 4.6 - w.v * .8) * dt; w.x += w.v * dt; if (Math.abs(this.v) > .4) this.v += w.x * 1.5 * dt; }          // liquid: runs to the front when you brake, and pushes
    const L = f.base || f.turn, a = this.steer * (big ? Math.min(.6, Math.atan(f.grip * slip * 1.12 * L / Math.max(this.v * this.v, .01))) : lerp(.66, .16, Math.min(1, Math.abs(this.v) / f.top * 1.05))), w = this.v / L * Math.tan(a), ox = this.x, oz = this.z;
    this.ry -= w * dt; this.lat = w * this.v; this.kap = Math.tan(a) / L; const m = this.v * dt; this.x += this.fx * m; this.z += this.fz * m; this.dist += Math.abs(m); this.acc = lerp(this.acc, (this.v - v0) / Math.max(dt, 1e-4), .2);
    if (big && Math.abs(this.lat) > f.grip * slip * .92) this.care = Math.max(0, this.care - dt * 1.5 * (this.tender ?? 1));                    // cargo slides when a corner is taken too fast
    if (this.tow) { let d = wrap(this.ry - this.tow.ry); this.tow.ry += this.v / this.tow.l * Math.sin(d) * dt; const lim = 1.3, e = wrap(this.ry - this.tow.ry); if (Math.abs(e) > lim) this.tow.ry = this.ry - Math.sign(e) * lim; }
    this.collide(ground, others); if (ground.stop) for (const [x, z] of this.spots()) if (ground.stop(x, z)) { this.x = ox; this.z = oz; this.bump(Math.abs(this.v)); this.v = -this.v * .3; break; }
  }
  spots() { const L = this.f.len, r = this.f.wide / 2 + (this.f.grip ? .06 : .08), n = L > 9 ? 7 : L > 5 ? 5 : L > 4 ? 4 : 3, out = []; for (let i = 0; i < n; i++) { const o = lerp(-L / 2 + r, L / 2 - r, i / (n - 1)); out.push([this.x + this.fx * o, this.z + this.fz * o, r]); } return out; }
  collide(ground, others) {
    for (const [sx, sz, r] of this.spots()) {
      for (const o of ground.near(sx, sz)) if (touch(o, sx, sz, r)) { if (o.park && ground.unpark && -(this.fx * HIT.x + this.fz * HIT.z) * this.v > 1.6) { others.push(ground.unpark(o)); continue; } this.x += HIT.x * HIT.pen; this.z += HIT.z * HIT.pen; this.bump(-(this.fx * HIT.x + this.fz * HIT.z) * this.v, o.n || 'wall', sx - HIT.x * r, sz - HIT.z * r, HIT.x, HIT.z, null, o); }
      for (const o of others) { if (Math.abs(o.x - sx) > 9 || Math.abs(o.z - sz) > 9) continue; const ps = o.pts || (o.pts0 ??= [[0, 0]]); for (const [a, b] of ps) { const ox = o.x + a, oz = o.z + b, dx = sx - ox, dz = sz - oz, R = r + o.r, d = hyp(dx, dz); if (d >= R || d < 1e-4) continue; if (o.soft && this.press(o, dx / d, dz / d, R - d, sx - dx / d * r, sz - dz / d * r)) continue; this.x += dx / d * (R - d); this.z += dz / d * (R - d); this.bump(-(this.fx * dx + this.fz * dz) / d * (this.v - (o.v || 0) * .4), o.train ? 'train' : ROLL[o.kind] || 'truck', sx - dx / d * r, sz - dz / d * r, dx / d, dz / d, o); if (o.train) this.rail = o.v; if (o.bump) o.bump(); } }
    }
    if (this.tow) this.drag(ground);
  }
  // A car gives way: it takes its share of the blow, by weight, and the truck keeps the rest of its speed. Slow touches push nobody.
  press(o, nx, nz, pen, x, z) {
    if (o.ghost > 0) return false; const F = o.free, mine = -(this.fx * nx + this.fz * nz) * this.v, u = mine + (F ? F.vx * nx + F.vz * nz : (o.fx * nx + o.fz * nz) * (o.v || 0)); if (!F && (mine < 1.6 || u < 1.6)) return false; const M = tons(this), k = M / (M + o.soft); this.x += nx * pen * (1 - k); this.z += nz * pen * (1 - k); o.x -= nx * pen * k; o.z -= nz * pen * k; if (u <= 0) return true;
    const e = u > 3 ? 1.16 : 1; shove(o, x, z, -nx * u * e * k, -nz * u * e * k); this.v += u * e * (1 - k) * (nx * this.fx + nz * this.fz); if (u > .9) { this.bump(u, ROLL[o.kind] || 'car', x, z, nx, nz, o, null, true); if (this.knock?.o === o) this.knock.mine = Math.max(this.knock.mine || 0, mine / u); } return true;
  }
  // The semi-trailer scrapes along walls and swings back; thin posts are let through, because a real driver would leave more room.
  drag(ground) {
    const T = this.tow, r = this.f.wide / 2, hx = this.x + this.fx * -1.5, hz = this.z + this.fz * -1.5; for (const d of [2.2, 4.2, 6.2, 8, 9.4]) { const c = Math.cos(T.ry), s = -Math.sin(T.ry), x = hx - c * d, z = hz - s * d; for (const o of ground.near(x, z)) { if (o.r !== undefined ? o.r < .3 : (o.a ?? 9) * (o.b ?? 9) < .02) continue; if (!touch(o, x, z, r)) continue; const side = -HIT.x * s + HIT.z * c, along = HIT.x * c + HIT.z * s; T.ry += side * HIT.pen / d; this.x += c * along * HIT.pen; this.z += s * along * HIT.pen; this.bump(Math.abs(along) * Math.abs(this.v), o.n || 'wall', x - HIT.x * r, z - HIT.z * r, HIT.x, HIT.z, null, o); this.v *= .97; } }
    const e = wrap(this.ry - T.ry); if (Math.abs(e) > 1.3) this.ry = T.ry + Math.sign(e) * 1.3;
  }
  // speed: how fast the two came together. What was hit, where and how hard is kept for whoever wants to show it.
  // o: the vehicle it hit, s: the thing that stood there; gave: it moved, so the truck was not stopped
  bump(speed, what = 'wall', x = 0, z = 0, nx = 0, nz = 0, o = null, s = null, gave = false) { if (speed < 1.2 && Math.abs(this.v) > 2.5) this.rub = { what, x, z, nx, nz, v: Math.abs(this.v) }; if (speed <= .05) return; if (speed > .9 && speed > (this.knock?.v || 0)) this.knock = { v: speed, what, x, z, nx, nz, o, s }; const big = this.f.grip ? 2.3 : 1; if (speed > 3 * big && !this.hit) { this.care = Math.max(0, this.care - (speed / big - 2) * 1.5 * (this.tender ?? 1)); this.hit = .6; this.crash = speed / big; } if (!gave) this.v *= speed > big ? .3 : .8; }
  parked(bay) { let d = Math.abs(wrap(this.ry - bay.ry)); d = Math.min(d, Math.PI - d); const c = Math.cos(bay.ry), s = -Math.sin(bay.ry), ax = this.x - bay.x, az = this.z - bay.z, along = Math.abs(ax * c + az * s), side = Math.abs(-ax * s + az * c); return { in: along < bay.l / 2 && side < bay.w / 2 + .5, straight: d < .4, still: Math.abs(this.v) < 1.1 }; }
}

// How far a truck can still go on its present curve before it touches somebody at (a ahead, b to the right), m metres of room included. 99: it misses them.
// SIDE says on which side of the truck they will be then, and how far it has turned.
export const SIDE = { b: 0, u: 0 };
export function sweep(f, c, a, b, m, reach) {
  const h = f.len / 2 + m, w = f.wide / 2 + m; if (Math.abs(a) < h && Math.abs(b) < w) { SIDE.b = b; SIDE.u = 0; return 0; } if (a < -h || a > h + reach || Math.abs(b) > w + reach) return 99;
  for (let d = .5; d <= reach; d += .5) { const u = c * d, k = Math.cos(u), n = Math.sin(u), flat = Math.abs(u) < 1e-3, p = a - (flat ? d : n / c), q = b - (flat ? u * d / 2 : (1 - k) / c), B = q * k - p * n; if (Math.abs(p * k + q * n) < h && Math.abs(B) < w) { SIDE.b = B; SIDE.u = u; return d; } } return 99;
}
// Where a line runs over a pavement: the way in and out of a yard.
function kerbs(line) { const L = [], q = {}; let from = null; for (let s = 0; s <= line.length; s += 1.2) { line.at(s, q); const E = around(q.x, q.z), n = E.length ? nearest(q.x, q.z, E) : null, on = !!n && !n.e.port && n.d > n.e.W + .15 && n.d < n.e.full + .3 && n.s > n.e.ta && n.s < n.e.L - n.e.tb; if (on && from === null) from = s; if (!on && from !== null) { if (s - from < 16) L.push([from, s]); from = null; } } return L; }
// Steers a truck along a line. Used by race bots, by the tests and by the "drive for me" button.
// With cars given it also looks for a free lane and pulls out to pass.
export function autopilot(t, line, st, dt, { pace = 1, stop = true, cars = null, bend = 1, halt = null, node = null, slow = null, people = null, patience = 14 } = {}) {
  const n = line.near(t.x, t.z, Math.max(0, (st.s || 0) - 4), 26); st.s = Math.max(st.s || 0, n.s); const f = t.f, look = f.len * .55 + 3 + Math.abs(t.v) * .42, q = line.at(st.s + look, {}); let gap = 99; if (cars) { const L0 = line.at(st.s, {}), bx = Math.sin(L0.ry), bz = Math.cos(L0.ry), hx = Math.cos(L0.ry), hz = -Math.sin(L0.ry), free = (o) => { let g = 40; for (const c of cars) { const dx = c.x - L0.x, dz = c.z - L0.z, a = dx * hx + dz * hz, on = c.fx * hx + c.fz * hz < -.3; if (a < -2 || a > (on ? 80 : 40)) continue; const b = dx * bx + dz * bz - o; if (Math.abs(b) < (f.wide + c.wid) / 2 + .5) g = Math.min(g, a - (c.len + f.len) / 2 - (on ? (c.v + t.v) * 1.5 : 0)); } return g; }; const was = st.off || 0, near = line.length - st.s < 45 || (node !== null && node < 32 && !st.off); let best = 0, bs = -1e9; for (const o of near ? [0] : [0, 3.3, -3.3]) { if (o && ![8, 16, 24, 16 + Math.abs(t.v) * 1.9].every((d) => { const a = line.at(st.s + d, {}); return paved(a.x + Math.sin(a.ry) * o, a.z + Math.cos(a.ry) * o); })) continue; const s = Math.min(26, free(o)) - Math.abs(o) * .8 - Math.abs(o - (st.want || 0)) * .9; if (s > bs) { bs = s; best = o; } } st.want = best; st.off = was + clamp(best - was, -dt * 2.6, dt * 2.6); gap = Math.min(free(st.off), free(best) + 6); q.x += Math.sin(q.ry) * st.off; q.z += Math.cos(q.ry) * st.off; } let e = wrap(Math.atan2(-(q.z - t.z), q.x - t.x) - t.ry);
  // the bend itself: how far the wheels have to be turned to follow it, so that only what is left has to be corrected
  const k0 = clamp01((t.v - 6) / 5) * .6 * wrap(line.at(Math.min(line.length, st.s + look), {}).ry - line.at(st.s, {}).ry) / look, base = f.base || f.turn, lock = f.grip ? Math.min(.6, Math.atan(f.grip * (t.slip ?? 1) * 1.12 * base / Math.max(t.v * t.v, .01))) : .4, hold = -Math.atan(base * k0) / lock; e -= k0 * look / 2;
  // brake early enough for the sharpest bend within stopping distance
  let want = f.top * pace; const a0 = line.at(st.s + 1, {}).ry; let prev = a0; for (let d = 4; d < 10 + t.v * t.v / 11; d += 4) { const r = line.at(st.s + d, {}).ry, k = Math.abs(wrap(r - prev)) / 4; prev = r; if (k > .004) { const v = Math.sqrt(f.grip * (t.slip ?? 1) * .8 / k) * bend; want = Math.min(want, Math.sqrt(v * v + 2 * 5 * Math.max(0, d - 4))); } }
  if (Math.abs(e) > .5) want = Math.min(want, Math.max(2.4, 8 - 6.5 * Math.abs(e)));                                       // not lined up yet: no hurry
  if (cars) { // stuck behind something for too long: squeeze past
    st.jam = Math.abs(t.v) < .5 && gap < 4.5 && !(halt < 1.5 && halt !== null) ? (st.jam || 0) + dt : Math.max(0, (st.jam || 0) - dt); if (st.jam > patience) { st.jam = 0; st.push = 3.2; } if (st.push > 0) st.push -= dt; else want = Math.min(want, Math.sqrt(Math.max(0, gap - 2.5) * 11));
  }
  // People: whoever is in the way now or will be by the time the truck is there, on the planned line as well as on the curve the truck is really on.
  // Where the line crosses a pavement it goes at walking pace.
  if (people) {
    const v = Math.max(1, Math.abs(t.v)), h = f.len / 2, w = f.wide / 2, c0 = t.kap || 0, c1 = Math.tan(clamp(hold - e * 2.6, -1, 1) * lock) / base, Q = {}; let pw = 99, down = false; for (const p of people) {
      const dx = p.x - t.x, dz = p.z - t.z, a = dx * t.fx + dz * t.fz, b = -dx * t.fz + dz * t.fx; if (a < -h || a > 36 || Math.abs(b) > 24) continue; const m = p.side ? .45 : p.go ? .95 : .6, when = Math.min(1.7, Math.max(0, a - h) / v) * (p.go || 0), go = when ? [0, when] : [0]; let gap = 99;
      for (const u of go) { const x = p.x + (p.fx || 0) * u, z = p.z + (p.fz || 0) * u, k = line.near(x, z, st.s, 28); if (k.d < 9 && k.s > st.s + h * .7) { line.at(k.s, Q); if (Math.abs((x - Q.x) * Math.sin(Q.ry) + (z - Q.z) * Math.cos(Q.ry) - (st.off || 0)) < w + m) gap = Math.min(gap, k.s - st.s - h); }
        const a1 = a + ((p.fx || 0) * t.fx + (p.fz || 0) * t.fz) * u, b1 = b + (-(p.fx || 0) * t.fz + (p.fz || 0) * t.fx) * u, far = 2.5 + v * .8; for (const c of [c0, c1]) { const d = sweep(f, c, a1, b1, m * .8, far); if (d < 99 && (d || u || Math.abs(a) > h - .6)) gap = Math.min(gap, d); } }
      if (gap < 99) { pw = Math.min(pw, Math.sqrt(9 * Math.max(0, gap - 1.1))); if (p.len > 1) down = true; } }
    // Nobody lets it through: a short touch of the horn, and after ten seconds it creeps, too slow to hurt anybody. Not when somebody lies there.
    if (pw < .6 && Math.abs(t.v) < .4 && !(halt !== null && halt < 2)) { st.wait = (st.wait || 0) + dt; st.toot = (st.toot ?? 2.2) - dt; } else if (pw > 2) { st.wait = 0; st.toot = 2.2; } if (st.wait > 10 && !down) pw = Math.max(pw, 1.15); want = Math.min(want, pw);
    for (const [a, b] of line.kerbs ??= kerbs(line)) if (b > st.s - h * .3 && a < st.s + 40) want = Math.min(want, Math.sqrt(11.5 + 7 * Math.max(0, a - st.s - h - .5)));
  }
  if (halt !== null) want = Math.min(want, Math.sqrt(2 * 3.6 * Math.max(0, halt - .5))); if (slow !== null) want = Math.min(want, Math.sqrt(12 + 2 * 3 * Math.max(0, slow)));
  const left = line.length - st.s; if (stop) want = Math.min(want, Math.sqrt(2 * 3.2 * Math.max(0, left - .7))); 
  // pushing against something that does not give way: back off, then try again a little to one side
  if (st.back > 0) { st.back -= dt; return { steer: st.turn, gas: 0, brake: 0, rev: true, left, auto: true }; } st.nud = want > 1.2 && Math.abs(t.v) < .45 ? (st.nud || 0) + dt : 0;
  if (st.nud > 1.6) { st.nud = 0; st.tries = (st.tries || 0) + 1; st.back = 1.1 + (st.tries % 3) * .5; st.turn = Math.abs(e) > .12 ? clamp(e * 2.6, -1, 1) : st.tries % 2 ? .7 : -.7; }
  const horn = st.toot < 0; if (horn) st.toot = 4; return { horn, steer: clamp(hold - e * 2.6, -1, 1), gas: t.v < want ? 1 : 0, brake: t.v > want + 1.4 ? .75 : (left < 1.2 && stop) || (halt !== null && halt < .8) ? 1 : 0, left, auto: true };
}

// ---- traffic lights ----------------------------------------------------------------------------------------
// Shorter than in the street, because the distances are too. The main road gets the longer green.
const GREEN = [10.5, 6.5], CLEAR = 1.8, CYCLE = GREEN[0] + GREEN[1] + 2 * CLEAR; for (const n of nodes) if (n.signal) { n.off = (n.i * 7.3) % CYCLE; const a0 = n.A.find((a) => a.e.c === n.big) || n.A[0]; for (const a of n.A) a.ph = Math.abs(a.dx * a0.dx + a.dz * a0.dz) > .6 ? 0 : 1; }
export function light(n, arm, t) { if (n.open) return n.open.includes(arm.e) ? 'g' : 'r'; const d = (t + n.off) % CYCLE - (arm.ph ? GREEN[0] + CLEAR : 0), g = GREEN[arm.ph]; return d >= 0 && d < g ? (d > g - 2 ? 'y' : 'g') : 'r'; }
// During a race the lights along the route stay green.
export function openRoute(legs) { for (const n of nodes) n.open = null; legs?.forEach((l, i) => { const nx = legs[i + 1], n = l.to > l.from ? l.e.b : l.e.a; if (nx && n.signal) n.open = [l.e, nx.e]; }); }

// Everyday traffic: keeps to its lane, stops at red, brakes for whatever is ahead, and is always somewhere near the player.
const WEIGHT = [[3, .4], [0, .22], [1, .1], [2, .08], [4, .06], [5, .07], [6, .03], [7, .04]], LEN = [4.45, 3.85, 4.6, 1.95, 3.9, 6, 11.7, 11.9], WID = [1.75, 1.7, 1.88, .72, 1.62, 1.95, 2.5, 2.5];
// How busy the streets are, hour by hour: empty at three, packed when offices open and close.
const BUSY = [.3, .24, .2, .2, .3, .55, .9, 1, 1, .9, .8, .78, .84, .8, .78, .86, .95, 1, 1, .92, .76, .62, .48, .38];
export const busy = (h) => { const i = Math.floor(h) % 24, u = h - Math.floor(h); return BUSY[i] * (1 - u) + BUSY[(i + 1) % 24] * u; };
export class Traffic {
  constructor(rng, n, { radius = 250, x = 0, z = 0 } = {}) { this.r = rng; this.R = radius; this.t = 0; this.want = n; this.trains = true; this.cars = []; for (let i = 0; i < n; i++) { const c = { i }; this.spawn(c, x, z, 24); this.cars.push(c); } }
  kind() { let p = this.r.next(); for (const [k, w] of WEIGHT) if ((p -= w) < 0) return k; return 0; }
  spawn(c, x, z, min) {
    const r = this.r; for (let i = 0; i < 40; i++) { const a = r.range(0, 6.28318), d = r.range(min, this.R), L = around(x + Math.cos(a) * d, z + Math.sin(a) * d); if (!L.length) continue; const e = r.pick(L); if (e.port || e.L - e.ta - e.tb < 16) continue; c.kind = this.kind(); if (c.kind > 5 && e.c === 5) continue; c.e = e; c.dir = r.chance(.5) ? 1 : -1; c.lane = c.kind === 6 ? e.n - 1 : r.int(0, e.n - 1); c.s = r.range(e.ta + 3, e.L - e.tb - 9); c.free = null; c.hurt = null; c.rid = false; c.soft = TONS[c.kind]; c.len = LEN[c.kind]; c.wid = WID[c.kind]; c.r = c.wid / 2 + .02; const jit = c.kind === 3 ? r.range(-1.1, 1.1) : r.range(-.15, .15); c.jit = jit; c.top = c.kind === 3 ? r.range(9.5, 14) : r.range(8.5, 12.5); c.rush = 0; if (e.c === 5) c.top *= .8; c.v = c.top * .7; c.wait = 0; c.stuck = 0; c.path = null; c.tint = r.int(0, 9); c.next = this.choose(c); this.pose(c); if (hyp(c.x - x, c.z - z) < min || this.cars.some((o) => o !== c && hyp(o.x - c.x, o.z - c.z) < (o.len + c.len) / 2 + 2)) continue; return; } if (!c.e) { c.off = true; c.x = c.z = 1e6; }                             // no street anywhere near
  }
  choose(c) { const n = c.dir > 0 ? c.e.b : c.e.a, P = n.arms.filter((e) => e !== c.e && !e.port && !(c.kind > 5 && e.c === 5) && e.L - e.ta - e.tb > 8); if (!P.length) return null; const main = P.filter((e) => e.c <= c.e.c), e = main.length && this.r.chance(.75) ? this.r.pick(main) : this.r.pick(P), dir = e.a === n ? 1 : -1; return { e, dir, lane: Math.min(c.kind === 6 ? e.n - 1 : c.lane, e.n - 1), n }; }
  pose(c, q = {}) { if (c.path) { c.path.at(c.s, q); c.x = q.x; c.z = q.z; c.ry = q.ry; } else { const o = -c.dir * (c.e.lane(c.lane) + c.jit); c.e.at(c.s, o, q); c.x = q.x; c.z = q.z; c.ry = Math.atan2(-q.dz * c.dir, q.dx * c.dir); } turned(c); }
  // A parked car that is hit is not part of the street any more: it slides like the others, and stands at its place again once nobody is near.
  unpark(o) { const p = o.park, c = turned({ i: -1, home: o, kind: p.kind, tint: p.tint, x: p.x, z: p.z, ry: p.ry, len: p.l, wid: p.w, r: p.w / 2 + .02, soft: TONS[p.kind], v: 0, top: 0, wait: 0, stuck: 0, lane: 0, jit: 0, e: null }); o.off = p.off = true; loosen(c); this.cars.push(c); this.moved?.(); return c; }
  repark(c) { c.home.off = c.home.park.off = false; c.off = true; this.cars.splice(this.cars.indexOf(c), 1); this.moved?.(); }
  clear() { for (const c of this.cars.filter((c) => c.home)) this.repark(c); }
  // Somebody who was hit: sliding, then standing there, then on the way again or a wreck until nobody looks.
  loose(c, dt, px, pz) {
    const F = slide(c, dt, this.ground, this.cars, this.ground?.wet || 0), d = hyp(c.x - px, c.z - pz); for (const h of F.hits.splice(0)) (this.events ??= []).push({ ...h, c }); if (c.home) { if (d > 170) this.repark(c); return; } if (F.state !== 'stand') return; if (F.sev < 2 && F.s > (F.sev ? 10.5 : 1.9) && !F.stay && !rejoin(c)) F.stay = true; if (c.free && d > (F.s > 25 ? 75 : 130)) c.dead = true;
  }
  // Seconds until this car and a truck would touch, the way both are going now; 99 if they miss each other. Drivers look around: they brake for a
  // truck that turns into their lane or cuts a corner, as long as there is time for it. Who comes from behind has to look out himself.
  meet(c, p) {
    const dx = c.x - p.x, dz = c.z - p.z, far = 7 + (c.v + Math.abs(p.v)) * 1.9 + p.f.len / 2; const same = c.fx * p.fx + c.fz * p.fz, k = p.kap || 0, h = p.f.len / 2, w = p.f.wide / 2; if (dx * dx + dz * dz > far * far) return 99;
    // riding next to it in the same direction while the gap closes: drop back, or get out in front when that is nearer
    if (same > .3) { const a = dx * p.fx + dz * p.fz; if (c.v > .6 && Math.abs(a) < h + c.len / 2 + .3) { const B = (t) => { const q = p.ry - p.v * k * t * .5, x = p.x + Math.cos(q) * p.v * t, z = p.z - Math.sin(q) * p.v * t, b = p.ry - p.v * k * t; let cx = c.x + c.fx * c.v * t, cz = c.z + c.fz * c.v * t; if (c.path) { const o = c.path.at(Math.min(c.path.length, c.s + c.v * t), this.Q2 ??= {}); cx = o.x; cz = o.z; } return Math.abs((cx - x) * Math.sin(b) + (cz - z) * Math.cos(b)) - w - c.wid / 2; }, now = B(0), then = Math.min(B(.5), B(1)); if (then < .35 && then < now - .04) return a > h * .55 ? -1 : .7; } if (dx * c.fx + dz * c.fz > -1) return 99; }
    const v = Math.max(c.v, 1.5), Q = this.Q ??= {}; for (let t = 0; t <= 1.8; t += .2) {
      const a = p.ry - p.v * k * t * .5, x = p.x + Math.cos(a) * p.v * t, z = p.z - Math.sin(a) * p.v * t, b = p.ry - p.v * k * t, fx = Math.cos(b), fz = -Math.sin(b); let cx = c.x + c.fx * v * t, cz = c.z + c.fz * v * t, gx = c.fx, gz = c.fz; if (c.path) { c.path.at(Math.min(c.path.length, c.s + v * t), Q); cx = Q.x; cz = Q.z; gx = Math.cos(Q.ry); gz = -Math.sin(Q.ry); }
      const X = cx - x, Z = cz - z, s = Math.abs(gx * fx + gz * fz), n = Math.sqrt(Math.max(0, 1 - s * s)), A = Math.abs(X * fx + Z * fz) - h - (s * c.len + n * c.wid) / 2, B = Math.abs(-X * fz + Z * fx) - w - (n * c.len + s * c.wid) / 2; if (A < .5 && B < .3) return t ? t : 99; // already side by side: nothing to brake for
    } return 99;
  }
  // Is there room for a car of this length just past the junction? If not it waits at the line and keeps the crossing free.
  full(N, len) { const s1 = N.dir > 0 ? N.e.ta : N.e.L - N.e.tb; for (const o of this.on.get(N.e) || []) if (!o.path && o.dir === N.dir && o.lane === N.lane && o.v < 2.5 && (o.s - s1) * N.dir - o.len / 2 < len + 2.5) return true; return false; }
  // is somebody standing just behind the track, so there would be no room to clear it?
  queued(c, x) { for (const o of this.on.get(c.e) || []) if (o !== c && !o.path && o.dir === c.dir && o.lane === c.lane && o.v < 1.5) { const d = (o.s - x.s) * c.dir - o.len / 2; if (d > -2 && d < x.r + c.len + 2.5) return true; } return false; }
  // a level crossing so close behind the junction that there is no room to wait in front of it: then wait before the junction
  barred(N, len) { if (!N.e.xings || !this.trains) return false; const s1 = N.dir > 0 ? N.e.ta : N.e.L - N.e.tb; return N.e.xings.some((x) => { const d = (x.s - s1) * N.dir - x.r - 3.2; return d > -20 && d < len + 3 && (closed(x, this.t) || closed(x, this.t + 2) || closed(x, this.t - 1.5)); }); }
  step(dt, player, fx, fz) {
    this.t += dt; const C = this.cars, px = fx ?? player[0]?.x ?? 0, pz = fz ?? player[0]?.z ?? 0;
    if (this.grid === undefined || !(this.tick = (this.tick + 1) % 2)) { this.tick ??= 0; this.grid = new Map(); this.on = new Map(); const add = (m, k, c) => { const a = m.get(k); a ? a.push(c) : m.set(k, [c]); }; for (const c of C) if (!c.off) { add(this.grid, Math.floor(c.x / 24) * 4096 + Math.floor(c.z / 24), c); add(this.on, c.path ? c.e1.e : c.e, c); } }
    for (const c of [...C]) {
      if (c.free && !c.off && !c.dead) { this.loose(c, dt, px, pz); continue; } if (c.home) continue;
      // quiet hours: cars that are out of sight go home, and come back when the street fills up again
      if (c.off) { if (c.i < this.want) { c.off = false; this.spawn(c, px, pz, this.R * .6); } continue; } if (c.i >= this.want && hyp(c.x - px, c.z - pz) > 120) { c.off = true; c.path = null; c.x = c.z = 1e6; continue; }
      if (hyp(c.x - px, c.z - pz) > this.R + 40 || c.dead) { c.dead = false; this.spawn(c, px, pz, this.R * .55); continue; }
      c.rush = Math.max(0, (c.rush || 0) - dt); let want = c.path ? Math.min(c.top, 7.5) : c.rush ? c.top * 1.3 : c.top; c.wait = Math.max(0, c.wait - dt); c.go = Math.max(0, (c.go || 0) - dt); c.ghost = Math.max(0, (c.ghost || 0) - dt); if (c.wait) want = 0;
      const see = (o, len, wid, v) => { const dx = o.x - c.x, dz = o.z - c.z, f = dx * c.fx + dz * c.fz, gap = f - (len + c.len) / 2; if (f < .5 || gap > 24) return false; const s = Math.abs(-dx * c.fz + dz * c.fx); if (s > (wid + c.wid) / 2 + (c.path ? .1 : .25)) return false; const w = Math.max(0, Math.sqrt(Math.max(0, gap - 1.6) * 6) + v * .6); if (w < want) { want = w; return w < .5; } return false; };
      const gi = Math.floor(c.x / 24), gj = Math.floor(c.z / 24); for (let i = gi - 1; i <= gi + 1; i++) for (let j = gj - 1; j <= gj + 1; j++) for (const o of this.grid.get(i * 4096 + j) || []) if (o !== c) {
        const same = o.fx * c.fx + o.fz * c.fz; if (o.free) { const s = Math.abs(same), n = Math.sqrt(1 - Math.min(1, s * s)); see(o, s * o.len + n * o.wid, n * o.len + s * o.wid, 0); continue; } const cross = c.path || o.path; if (same > (cross ? .88 : .3)) { see(o, o.len, o.wid, o.v * same); continue; } if (!cross || c.go || hyp(o.x - c.x, o.z - c.z) > 16) continue;
        if ((c.x - o.x) * o.fx + (c.z - o.z) * o.fz > .5 && c.i < o.i) continue;                                          // each stands in front of the other: the lower number goes first
        same > .3 ? see(o, o.len, o.wid, o.v * same) : see(o, Math.max(2, o.wid), o.len, 0);
      }
      for (const p of this.walk || []) if (Math.abs(p.x - c.x) < 26 && Math.abs(p.z - c.z) < 26) see(p, .5, .9, 0);
      let held = false; if (!c.ghost) for (const p of player) { const same = p.fx * c.fx + p.fz * c.fz; if (see(p, p.f.len + (p.tow ? 7 : 0), p.f.wide, Math.max(0, p.v) * Math.max(0, same))) held = same > .7 ? .25 : 1; else if (c.v > .6 || c.shy > 0) { const u = this.meet(c, p); if (u < 0) want = Math.max(want, c.v + 2.5); else if (u < 9) { want = Math.min(want, u > 1.1 ? c.v * .6 : 0); held = 1; c.shy = .35; } } } c.shy = Math.max(0, (c.shy || 0) - dt); c.held = held ? (c.held || 0) + dt * held : 0; if (c.held > 6) { c.ghost = 4; c.held = 0; }
      if (!c.path) {
        const end = c.dir > 0 ? c.e.L - c.e.tb : c.e.ta, left = (end - c.s) * c.dir - c.len / 2, n = c.dir > 0 ? c.e.b : c.e.a, stopAt = (d) => { if (d - 5.6 < 34 && d > 3.6) want = Math.min(want, Math.max(0, Math.sqrt(Math.max(0, d - 5.6) * 6.5))); };
        if (n.signal && left > -1.5) { const arm = n.A.find((a) => a.e === c.e), k = light(n, arm, this.t); if (k === 'r' || (k === 'y' && left > 9)) stopAt(left); } else if (left < 16 && !n.end) want = Math.min(want, 7.5);
        if (left < 12 && c.next && (c.stuck < 16 && this.full(c.next, c.len) || this.barred(c.next, c.len))) stopAt(left);
        if (c.e.bumps) for (const b of c.e.bumps) { const d = (b.s - c.s) * c.dir; if (d > -2.5 && d < 16) want = Math.min(want, 3.6 + Math.max(0, d) * .55); }
        if (c.e.xings && this.trains) for (const x of c.e.xings) { const d = (x.s - c.s) * c.dir - x.r - 3.2 - c.len / 2; if (d < -1.4 || d > 34) continue; if (closed(x, this.t) || closed(x, this.t - 1.5)) stopAt(d + 4.6); else if (d < 3 && this.queued(c, x)) stopAt(d + 4.6); }
        if (left <= -c.len / 2 + .5) { if (!c.next) { c.dead = true; continue; } const N = c.next, p = [c.x, c.z], d = [c.fx, c.fz], s1 = N.dir > 0 ? N.e.ta : N.e.L - N.e.tb, q = N.e.at(s1, -N.dir * (N.e.lane(N.lane) + c.jit)), g = [q.x, q.z], h = [q.dx * N.dir, q.dz * N.dir]; c.path = new Line([p, ...bezier(p, d, g, h, .46, 12), g]); c.s = 0; c.e1 = N; }
      }
      c.v += clamp(want - c.v, -dt * 9, dt * 3); if (c.v < 0) c.v = 0; c.stuck = c.v < .4 ? c.stuck + dt : Math.max(0, c.stuck - dt * 3); if (c.stuck > 5 && c.path && !c.go) c.go = 3; if (c.stuck > 32) c.dead = hyp(c.x - px, c.z - pz) > 70; c.s += c.path ? c.v * dt : c.v * dt * c.dir;
      if (c.path && c.s >= c.path.length) { const N = c.e1, over = c.s - c.path.length; c.e = N.e; c.dir = N.dir; c.lane = N.lane; c.path = null; c.s = (N.s ?? (N.dir > 0 ? N.e.ta : N.e.L - N.e.tb)) + over * N.dir; c.next = this.choose(c); } this.pose(c); c.bump ??= () => { if (this.t < (c.calm || 0)) return; c.wait = 1.1; c.v = 0; c.calm = this.t + 5; };
    }
  }
}
export { clamp01 };
