// People on the pavements. They walk, cross with the lights, wait at shops and platforms, sell from their carts, read their phones. Most see a
// truck coming in time and jump aside; one who is looking at a phone may not. Who is hit really falls, and the others come to help.
import * as THREE from '../vendor/three.js';
import { Solid } from '../gfx/solid.js';
import { G } from '../gfx/shared.js';
import { Rng } from '../sim/rng.js';
import { around, nearest, paved } from './net.js';
import { MARKS, SITES, BUSWAY } from './plan.js';
import { light, busy, sweep, SIDE } from './physics.js';
import { look, CLIPS, CLIP } from './folk.js';
import { Fall, boxes } from './fall.js';

const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (u) => u * u * (3 - 2 * u), curve = (k) => k.kap ?? (Math.abs(k.v) > 2 ? (k.lat || 0) / (k.v * k.v) : 0), WALK = [1.22, 1.25, 1.19, 1.24, 1.22, 1.11, 1.09, 1.12], RUN = 1.6;
// People who are somewhere for a reason: at the shop door, on the busway platform, in front of the station. y: floor height
export const WAITING = (() => {
  const r = new Rng(808), out = [], put = (o, u, v, y, ry) => { const c = Math.cos(o.ry), s = Math.sin(o.ry); out.push({ x: o.x + u * c + v * s, z: o.z - u * s + v * c, y, ry: o.ry + ry }); }; for (const o of SITES) { if (o.kind === 'dc' || o.kind === 'wh') continue; const v = o.d / 2 - o.yard + (o.kind === 'mall' ? 2.9 : 1.6), n = { mini: 2, resto: 3, super: 4, hyper: 5, mall: 8 }[o.kind] || 2, w = o.kind === 'resto' ? 4.2 : Math.min(o.w / 2 - 6, 4 + n * 1.4); for (let i = 0, k = 0; i < 40 && k < n; i++) { const u = r.range(-w, w), c = Math.cos(o.ry), s = Math.sin(o.ry), x = o.x + u * c + v * s, z = o.z - u * s + v * c; if (o.bay && hyp(x - o.bay.x, z - o.bay.z) < o.bay.l / 2 + 2.6) continue; put(o, u, v + r.range(-.3, .7), .02, r.range(-2.4, -.7)); k++; } }
  for (const b of BUSWAY) for (let i = 0; i < 6; i++) put(b, -8 + i * 2.3 + r.range(-.6, .6), r.range(-.7, .7), 1.06, r.chance(.5) ? -Math.PI / 2 : Math.PI / 2); for (let i = 0; i < 9; i++) put(MARKS.priok, r.range(-9, 9), 11 + r.range(0, 4.5), .02, r.range(0, 6.28));
  // the terminal works round the clock: guards at the gate, checkers in the yard, hands on the quay
  for (const [x, z, ry, act] of [[200.8, -631, 0, 'radio'], [223.4, -637.5, Math.PI, 'tablet'], [225.6, -631.5, 2.6, 'talk'], [226.6, -632.3, -.5, 'talk'], [160, -735.4, -1.4, 'tablet'], [256, -747.8, 1.7, 'radio'], [277.5, -668.6, .4, 'tablet'], [104.2, -710, 0, 'radio'], [128, -823.6, 1.4, 'radio'], [146.5, -811, .7, 'tablet'], [177, -823, .2, 'talk'], [178.2, -823.2, Math.PI + .2, 'talk'], [214, -809.5, 2.2, 'tablet'], [246, -823.4, 1.8, 'radio'], [262, -806, 1.2, 'idle'], [301, -811, 2.6, 'tablet'], [326, -823, 1.5, 'radio']]) out.push({ x, z, y: .02, ry, kit: 'worker', act }); return out;
})();
const SELL = 18, STAND = ['idle', 'phone', 'talk', 'cross', 'idle', 'phone'];                                           // sellers behind their carts
const brolly = (k) => { k.geo(new THREE.ConeGeometry(.62, .24, 10, 1, true), 'paint!:#fff', .16, 2.05, .12).geo(new THREE.ConeGeometry(.62, .24, 10, 1, true).scale(1, 1, -1), 'paint!:#ccc', .16, 2.04, .12).cyl(.012, .85, 'paint:#33393c', .16, 1.15, .12, .012, 5); };

// how high the pavement is: it dips at driveways, and the strip in the middle has a kerb of its own
const height = (e, s, o) => { const w = Math.abs(o); if (w < e.m) return e.gaps.some(([a, b]) => s > a && s < b) ? 0 : .2; if (w <= e.W + .1) return 0; let y = .16; for (const [a, b, k] of e.cuts) if (k === Math.sign(o) && s > a - .9 && s < b + .9) y = Math.min(y, .16 - .135 * (s < a ? 1 - (a - s) / .9 : s > b ? 1 - (s - b) / .9 : 1)); return y; };
export const footing = (x, z) => ground(x, z), ground = (x, z) => { const L = around(x, z); if (!L.length || paved(x, z)) return .02; const n = nearest(x, z, L); return n.d < n.e.full + .4 ? height(n.e, n.s, n.o) : .02; };

export class People {
  constructor(city, n, x, z, seed = 3) {
    this.city = city; this.r = new Rng(seed); this.R = city.hi ? 84 : 50; this.g = new THREE.Group(); this.wait = city.hi ? 40 : 14; this.near = []; this.beat = 9; this.n = n; this.W = []; this.A = []; this.P = []; this.down = []; this.falls = []; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    if (city.mat) { const s = new Solid(500); brolly(s); this.U = s.instanced(city.mat, n, { cast: city.hi }); this.U.setColorAt(0, this.c.set('#fff')); this.g.add(this.U); }
    // slow: how long it takes to notice a truck. Some read their phone while walking and notice it late.
    for (let i = 0; i < n; i++) { const w = look(i * 7 + seed), p = { i, w, x: 1e6, z: 1e6, ox: 0, oz: 0, ph: i * .27, text: i % 6 === 4 && w.kit !== 6, slow: .22 + (i * 37 % 10) * .03 }; if (p.text) p.slow = 2.3; this.spawn(p, x, z, 8); this.P.push(p); }
  }
  spawn(p, x, z, min) { const r = this.r; p.on = false; for (let i = 0; i < 14; i++) { const a = r.range(0, 6.28318), d = r.range(min, this.R), L = around(x + Math.cos(a) * d, z + Math.sin(a) * d); if (!L.length) continue; const e = r.pick(L); if (e.port || e.L - e.ta - e.tb < 12) continue; const s = r.range(e.ta + 3, e.L - e.tb - 3), sd = r.chance(.5) ? 1 : -1, q = e.at(s, sd * (e.W + 1)), k = hyp(q.x - x, q.z - z); if (k < min || k > this.R || e.xings?.some((c) => Math.abs(c.s - s) < 9)) continue; Object.assign(p, { on: true, e, s, sd, dir: r.chance(.5) ? 1 : -1, off: e.W + e.s * r.range(.42, .72), o: 0, v: r.range(.95, 1.45), mode: 'walk', wait: 0, ox: 0, oz: 0, scare: 0, fast: 0, hold: 0, saw: 0, leap: 0, limp: 0, aid: null, fall: null }); p.o = sd * p.off; this.pose(p); return; } }
  // the ones standing about near here
  gather(x, z) { const L = []; for (const w of WAITING) { const d = hyp(w.x - x, w.z - z); if (d < this.R + 8) L.push([d, w]); } L.sort((a, b) => a[0] - b[0]); const open = L.filter(([, w]) => !w.kit), now = [...L.filter(([, w]) => w.kit), ...open.slice(0, Math.round(this.wait * busy(G.uHour.value)))].slice(0, this.wait).map(([, w], i) => { const h = Math.abs(Math.floor(w.x * 7 + w.z * 3)); return (w.p ??= { i: i + 7, on: true, mode: 'stand', w: look(h, w.kit), at: w, act: w.act ?? STAND[h % 6], ry: w.ry, ox: 0, oz: 0, scare: 0, fast: 0, saw: 0, leap: 0, limp: 0, slow: .3 + (h % 5) * .06, ph: h * .13, x: w.x, y: w.y, z: w.z }); }); for (const p of this.near) if ((p.fall || p.aid) && !now.includes(p)) now.push(p); this.near = now; }
  pose(p) { if (p.at) { p.x = p.at.x + p.ox; p.z = p.at.z + p.oz; p.y = p.at.y; return; } const q = p.e.at(p.s, p.o); p.x = q.x + p.ox; p.z = q.z + p.oz; p.y = height(p.e, p.s, p.o); }
  step(dt, t, x, z, trucks, cars, horn, rain) {
    const want = Math.round(this.n * (.16 + .84 * busy(G.uHour.value)) * (1 - .55 * rain)); this.W = []; this.A = []; this.falls.length = 0; let close = null; if ((this.beat += dt) > .7) { this.beat = 0; this.gather(x, z); }
    for (const p of [...this.P, ...this.near]) {
      if (p.fall) { this.lying(p, dt, trucks); continue; } if (p.aid) { this.helping(p, dt); continue; }
      p.fast = Math.max(0, p.fast - dt); p.scare = Math.max(0, p.scare - dt); const { e } = p, off = hyp(p.ox, p.oz);
      if (p.at) { p.go = 0; if (!p.scare) p.ry = p.at.ry; } else if (!p.on || hyp(p.x - x, p.z - z) > this.R + 24) { if (p.i < want) this.spawn(p, x, z, this.R * .5); else p.on = false; continue; } else if (p.i >= want && hyp(p.x - x, p.z - z) > this.R * .7) { p.on = false; continue; }
      else if (p.mode === 'cross' ? p.push : off > .3 || p.scare) p.go = 0; else this.walk(p, e, dt, t, trucks, cars, rain); // whoever had to step aside goes back first, then walks on
      // a truck coming this way: first it has to be seen, then there is time to jump, or there is not
      let push = 0; for (const [i, k] of trucks.entries()) {
        const dx = p.x - k.x, dz = p.z - k.z; if (Math.abs(dx) > 44 || Math.abs(dz) > 44) continue; const v = Math.abs(k.v), s = Math.sign(k.v) || 1, a = (dx * k.fx + dz * k.fz) * s, b = -dx * k.fz + dz * k.fx, c = curve(k), h = k.f.len / 2, w = k.f.wide / 2, b1 = b - (a > 0 ? .5 * c * a * a : 0); if (horn && !i && a > -2 && a < 24 && Math.abs(b) < 7) { p.fast = 2.2; p.saw = 9; }
        if (v > .8 && a > -h && a < h + 2 + v * 2.2 && Math.min(Math.abs(b1), Math.abs(b)) < w + 3.2) p.saw += dt * 1.5; else if (v < 1.2 && !p.go && sweep(k.f, c, a, b, .75, 5) < 99) { const d = p.way ||= Math.sign(SIDE.b) || 1, n = Math.cos(SIDE.u) * d, o = Math.sin(SIDE.u) * d * -s, X = -k.fz * n + k.fx * o, Z = k.fx * n + k.fz * o; p.ox += X * 1.2 * dt; p.oz += Z * 1.2 * dt; p.scare = Math.max(p.scare, .3); p.go = 1.2; p.ry = Math.atan2(-Z, X); } // it stands there waiting: let it through
        if (v > .8 && sweep(k.f, c, a, b, .55, 1.4 + v * 1.25) < 99 && (p.saw > this.lag(p, e) || v < 3)) { // out of its way, to the side where they will be when it gets there
          const g = p.go ? (-Math.cos(p.ry) * k.fz - Math.sin(p.ry) * k.fx) : 0, d = p.way ||= Math.sign(Math.abs(SIDE.b) < .5 && g ? g : SIDE.b) || 1, n = Math.cos(SIDE.u) * d, o = Math.sin(SIDE.u) * d * -s, X = -k.fz * n + k.fx * o, Z = k.fx * n + k.fz * o;
          push = 1; p.leap = Math.min(4.6, Math.max(p.leap, 1.4) + 13 * dt); p.ox += X * p.leap * dt; p.oz += Z * p.leap * dt; p.scare = 1.1; p.ry = Math.atan2(-Z, X); if (!i && !p.told && a < h + 2.6 && v > 4) { p.told = 6; close = p; } }
        if (Math.abs(a) < h + .24 && Math.abs(b) < w + .2) { if (v > 1.7) { this.hit(p, k, i, a > h * .7); break; } const m = (w + .3 - Math.abs(b)) * (Math.sign(b) || 1); p.ox += -k.fz * m; p.oz += k.fx * m; } // too slow to hurt anybody: they are pushed aside
      } if (p.fall) continue;
      if (!push && !p.scare) p.way = 0; if (off && !push && !p.scare) { const m = Math.min(off, 1.25 * dt), X = -p.ox / off, Z = -p.oz / off; if (!this.barred(p, e, p.x + X * m, p.z + Z * m, trucks, true)) { p.ox += X * m; p.oz += Z * m; if (off > .3) { p.go = 1.25; p.ry = Math.atan2(-Z, X); } } }
      p.told = Math.max(0, (p.told || 0) - dt); if (!push) { p.saw = Math.max(0, p.saw - dt); p.leap = 0; } p.limp = Math.max(0, p.limp - dt); this.pose(p); p.push = push; p.ph += dt * (push ? 4.6 / RUN : p.go / WALK[p.w.kit]); if (!p.at && Math.abs(p.o) < e.W && Math.abs(p.o) > e.m) this.W.push({ x: p.x, z: p.z, fx: Math.cos(p.ry), fz: -Math.sin(p.ry), go: p.go, v: 0, len: .5, wid: .7 }); else this.A.push({ x: p.x, z: p.z, fx: Math.cos(p.ry), fz: -Math.sin(p.ry), go: p.go, side: true });
    } if (this.more) { this.W.push(...this.more); this.more = null; } this.A.push(...this.W);
    return close;
  }
  // seconds before somebody reacts. Phones go down at the kerb, where cars cross the pavement and where something stands in the way.
  lag(p, e) { return p.text && (p.mode !== 'walk' || e.cuts.some(([a, b, k]) => k === p.sd && p.s > a - 3 && p.s < b + 3) || e.stalls?.some(([k, a, w]) => k === p.sd && Math.abs(a - p.s) < w + 2.4)) ? .4 : p.slow; }
  // is a truck there, or about to be? Nobody walks into one that stands; one that comes has to be seen first. back: whoever made room for a truck stays away until it has gone.
  barred(p, e, x, z, trucks, back) {
    for (const k of trucks) { const dx = x - k.x, dz = z - k.z; if (Math.abs(dx) > 34 || Math.abs(dz) > 34) continue; const v = Math.abs(k.v), s = Math.sign(k.v) || 1, c = curve(k), a = (dx * k.fx + dz * k.fz) * s, b = -dx * k.fz + dz * k.fx, m = back || v > .3 ? .8 : .45, far = v > .3 ? 1.5 + v * 1.6 : back ? 5.5 : 0; if (v > .3 && p.saw <= this.lag(p, e) && sweep(k.f, c, a, b, m, 0) === 99) continue; const d = sweep(k.f, c, a, b, m, far); if (d === 99) continue;
      const ox = p.x - k.x, oz = p.z - k.z; if (sweep(k.f, c, (ox * k.fx + oz * k.fz) * s, -ox * k.fz + oz * k.fx, m, far) >= d + .01 || d < 1) return true; } return false; // already in the way: keep going
  }
  // along the pavement, waiting at the kerb, over the road
  walk(p, e, dt, t, trucks, cars, rain) {
    const { s, o, mode, ry } = p; let v = p.v * (p.fast ? 1.9 : 1) * (1 + rain * .35) * (p.limp ? .5 : 1) * (p.text ? .8 : 1); p.go = 0;
    if (p.mode === 'walk') { const end = p.dir > 0 ? e.L - e.tb - 2.4 : e.ta + 2.4, left = (end - p.s) * p.dir; if (left < v * dt + .05) { const n = p.dir > 0 ? e.b : e.a, r = this.r.next(); if (n.end || r < .4) { p.dir = -p.dir; } else { p.mode = 'wait'; p.n = n; p.to = -p.sd; p.arm = n.A.find((a) => a.e === e); } } else { p.s += v * dt * p.dir; let off = p.off; for (const [sd, a, w] of e.stalls || []) if (sd === p.sd && Math.abs(a - p.s) < w + .9) off = e.W + .24; const k = p.sd * off - p.o; p.o += clamp(k, -dt * .9, dt * .9); p.go = v; for (const c of e.xings || []) if (Math.abs(c.s - p.s) < c.r + 4 && c.shut && (c.s - p.s) * p.dir > c.r + 1) { p.s -= v * dt * p.dir; p.go = 0; } } const q = e.at(p.s); p.ry = Math.atan2(-q.dz * p.dir, q.dx * p.dir); }
    else if (p.mode === 'wait') { const mid = Math.abs(p.o) < e.m + .2, edge = mid ? p.o : Math.sign(p.o) * (e.W + .55); p.o += clamp(edge - p.o, -dt, dt); const goal = e.m && !mid ? 0 : p.to * (e.W + .4), need = Math.abs(goal - p.o) / 1.7, q = e.at(p.s), sg = Math.sign(p.to); p.ry = Math.atan2(-q.dx * sg, -q.dz * sg); const ok = p.n.signal ? light(p.n, p.arm, t) === 'r' && light(p.n, p.arm, t + need) === 'r' : !cars.some((c) => !c.off && c.v > 1.5 && hyp(c.x - p.x, c.z - p.z) < 20) && !trucks.some((c) => Math.abs(c.v) > 1.5 && hyp(c.x - p.x, c.z - p.z) < 26); p.hold += dt; if (ok) { p.mode = 'cross'; p.goal = goal; p.hold = 0; } else if (p.hold > 40 && !mid) { p.mode = 'walk'; p.dir = -p.dir; p.hold = 0; } }
    else { const d = p.goal - p.o; v = Math.max(1.7, v); if (Math.abs(d) < v * dt) { p.o = p.goal; if (p.goal === 0 && e.m) p.mode = 'wait'; else { p.mode = 'walk'; p.sd = p.to; p.dir = p.n === e.b ? -1 : 1; } } else { p.o += Math.sign(d) * v * dt; p.go = v; } }
    if (!p.go || p.mode !== mode || !trucks.length) return; const q = e.at(p.s, p.o); if (!this.barred(p, e, q.x + p.ox, q.z + p.oz, trucks)) { p.held = 0; return; } // a step that ends in front of a truck, or in one, is not taken
    p.s = s; p.o = o; p.go = 0; p.ry = ry; if ((p.held = (p.held || 0) + dt) > 5 && mode === 'walk') { p.held = 0; p.dir = -p.dir; }
  }

  // ---- when it goes wrong ---------------------------------------------------------------------------------
  // How hard decides what follows: up again by oneself, sitting until somebody helps, or lying until the ambulance is there.
  hit(p, k, i, front) {
    const v = Math.abs(k.v), sev = v < 3.4 ? 0 : v < 8.4 ? 1 : 2, F = p.fall = { p, by: i, v, sev, t: 0, state: 'air', x: p.x, z: p.z, front, row: -1, seed: (p.i * 7919 + 13) % 97 }; this.down.push(F); this.falls.push(F); p.on = true; p.saw = 0;
    const f = this.city.folk?.frame(p.w.kit) ?? this.city.frame; if (f) { f.solve(CLIPS[p.push ? 'scare' : p.go ? 'walk' : 'idle'][1](p.ph - Math.floor(p.ph))); F.body = new Fall(f, p.x, p.y, p.z, p.ry, p.w.size).free(boxes(k)); F.row = this.city.folk?.hold() ?? -1; const side = -(p.x - k.x) * k.fz + (p.z - k.z) * k.fx; F.body.max = v * 1.25 + 2.5; F.body.push(k.fx * k.v * .7, .2 + Math.min(.9, v * .06), k.fz * k.v * .7, clamp(-side * .6, -1.8, 1.8)); F.y = p.y; this.show(F, F.body.frame(F.x, F.y, F.z)); }
    if (sev) this.call(F);
  }
  // Somebody is thrown off a scooter. They take the place of a walker nobody sees, fall, and later walk away from it, helmet on.
  toss(who, x, z, ry, vx, vz, v, by = 0, near = []) {
    const n = nearest(x, z), p = this.P.filter((q) => !q.fall && !q.aid).sort((a, b) => (a.on - b.on) || hyp(b.x - x, b.z - z) - hyp(a.x - x, a.z - z))[0], f = this.city.folk?.frame(who.kit) ?? this.city.frame; if (!p || !n?.e || !f) return null; const e = n.e, sd = Math.sign(n.o) || 1;
    Object.assign(p, { on: true, e, s: n.s, sd, dir: 1, off: e.W + e.s * .5, o: sd * (e.W + e.s * .5), v: 1.1, mode: 'walk', wait: 0, ox: 0, oz: 0, scare: 0, fast: 0, hold: 0, saw: 0, leap: 0, limp: 0, aid: null, w: who, text: false, push: 0, go: 0 }); this.pose(p); p.ox = x - p.x; p.oz = z - p.z; this.pose(p); p.ry = ry; p.y = .02;
    const sev = v < 5.5 ? 0 : v < 13 || by ? 1 : 2, F = p.fall = { p, by, v, sev, t: 0, state: 'air', x, z, front: false, row: -1, seed: (p.i * 7919 + 13) % 97, rode: true }; this.down.push(F); f.solve(CLIPS.ride[1](0)); F.body = new Fall(f, x, .12, z, ry, who.size).free(near); F.row = this.city.folk?.hold() ?? -1; F.body.max = Math.min(11, v * 1.1 + 3); F.body.push(vx, .8 + Math.min(1.4, v * .11), vz, (p.i % 2 ? 1 : -1) * Math.min(1.6, v * .16)); F.y = .02; this.show(F, F.body.frame(F.x, F.y, F.z)); if (sev) this.call(F); return F;
  }
  // a bang close by: whoever walks there ducks and looks
  startle(x, z, r) { for (const p of [...this.P, ...this.near]) if (p.on && !p.fall && !p.aid && hyp(p.x - x, p.z - z) < r) { p.scare = Math.max(p.scare, 1 + (p.i % 5) * .2); p.saw = 4; p.ry = Math.atan2(-(z - p.z), x - p.x); } }
  // the nearest people run over: one or two kneel beside the person, one warns the traffic
  call(F) { const L = [...this.P, ...this.near].filter((q) => q.on && !q.fall && !q.aid && q.mode !== 'cross' && hyp(q.x - F.x, q.z - F.z) < 46).sort((a, b) => hyp(a.x - F.x, a.z - F.z) - hyp(b.x - F.x, b.z - F.z)); L.slice(0, 3).forEach((q, i) => { q.aid = { F, job: i, wait: .7 + i * .5, x: q.x, z: q.z }; q.saw = 0; }); L.slice(3, 8).forEach((q, i) => { q.aid = { F, job: 9, wait: .5 + i * .25, x: q.x, z: q.z }; }); }
  lying(p, dt, trucks) {
    const F = p.fall, B = F.body, floor = ground; F.t += dt; if (!B) { if (F.t > 2 && F.sev < 2) this.up(F); return; }
    if (F.state === 'air') { const S = (this.solid ? this.solid(F.x, F.z) : []); B.step(dt, trucks.filter((k) => hyp(k.x - F.x, k.z - F.z) < 18).flatMap(boxes), floor, S); F.x = (B.X[0] + B.X[3]) / 2; F.z = (B.X[2] + B.X[5]) / 2; F.y = floor(F.x, F.z); this.show(F, B.frame(F.x, F.y, F.z)); if (B.rest) { F.state = 'lie'; F.t = 0; const f = B.f, d = new THREE.Vector3(B.X[33] + B.X[39] - B.X[0] - B.X[3], 0, B.X[35] + B.X[41] - B.X[2] - B.X[5]); F.ry = Math.atan2(-d.z, d.x); F.A = f.locals(); F.hip = f.P[0].clone(); } }
    else if (F.state === 'lie') { if (F.t > [1.1, 3.2, 1e9][F.sev]) { F.state = 'rise'; F.t = 0; const f = B.f, o = CLIPS.sit[1](0); f.solve(o); f.R[0].premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F.ry)); const w = f.R.map((q) => q.clone()); for (let i = 1; i < 17; i++) w[i].copy(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), F.ry).multiply(f.R[i])); f.pose(w, new THREE.Vector3(0, o.y, 0)); F.B = f.locals(); F.seat = new THREE.Vector3(0, o.y, 0); } }
    else if (F.state === 'rise') { const u = Math.min(1, F.t / 1.7), h = Math.sin(u * Math.PI) * .06; const f = B.f.blend(F.A, F.hip, F.B, F.seat, ease(u)); f.P.forEach((q) => { q.y += h; }); this.show(F, f); if (u >= 1) { F.state = 'sit'; F.t = 0; this.city.folk?.release(F.row); F.row = -1; } }
    else if (F.state === 'sit') { if (F.free || F.t > (F.sev ? 60 : 2.6)) { F.state = 'stand'; F.t = 0; } } else if (F.state === 'stand' && F.t > 1.5) { F.state = 'cross'; F.t = 0; } else if (F.state === 'cross' && F.t > (F.sev ? .4 : 2.6)) this.up(F);
    if (paved(F.x, F.z)) this.W.push({ x: F.x, z: F.z, fx: 1, fz: 0, v: 0, len: 1.6, wid: 1.6 });
  }
  show(F, f) { if (F.row >= 0) this.city.folk.write(F.row, f); }
  // back on their feet: walks on from here, slowly
  up(F) { const p = F.p; this.down.splice(this.down.indexOf(F), 1); if (F.row >= 0) this.city.folk.release(F.row); p.fall = null; p.limp = 26; p.scare = 0; p.leap = 0; p.ox += F.x - p.x; p.oz += F.z - p.z; this.pose(p); if (!F.sev && p.mode === 'cross') p.mode = 'walk'; for (const q of [...this.P, ...this.near]) if (q.aid?.F === F) this.leave(q); }
  leave(q) { q.aid = null; q.scare = 0; }
  // everybody involved is gone: taken care of while the screen was dark
  clear(F) { const i = this.down.indexOf(F); if (i < 0) return; this.down.splice(i, 1); if (F.row >= 0) this.city.folk.release(F.row); F.p.fall = null; F.p.on = false; F.p.x = 1e6; if (F.p.at) { F.p.on = true; F.p.ox = F.p.oz = 0; this.pose(F.p); } for (const q of [...this.P, ...this.near]) if (q.aid?.F === F) { this.leave(q); q.ox = q.oz = 0; } }
  helping(p, dt) {
    const A = p.aid, F = A.F; if (!this.down.includes(F)) { this.leave(p); return; } p.go = 0; p.ph += dt * .2; const to = (x, z) => Math.atan2(-(z - p.z), x - p.x); if ((A.wait -= dt) > 0 || F.state === 'air') { p.ry = to(F.x, F.z); A.do = 'scare'; return; }
    if (A.job === 9) { // onlookers keep a few steps away, and out of the picture's way
      let b = Math.atan2(-(p.z - F.z), p.x - F.x), d = hyp(p.x - F.x, p.z - F.z); if (F.eye !== undefined && d < 9) { const u = Math.atan2(Math.sin(b - F.eye), Math.cos(b - F.eye)); if (Math.abs(u) < .75) b = F.eye + (u < 0 ? -.85 : .85); } d = Math.max(3, d); const gx = F.x + Math.cos(b) * d, gz = F.z - Math.sin(b) * d, l = hyp(gx - p.x, gz - p.z); if (l > .25) { p.ox += (gx - p.x) / l * 1.5 * dt; p.oz += (gz - p.z) / l * 1.5 * dt; p.ry = to(gx, gz); p.ph += dt * 1.5 / 1.22 - dt * .2; A.do = 'walk'; this.pose(p); p.y = ground(p.x, p.z); return; } p.ry = to(F.x, F.z); A.do = ['idle', 'phone', 'talk'][p.i % 3]; return; } const a = F.seed + A.job * 2.4, r = [.85, .9, 4.6][A.job], gx = F.x + Math.cos(a) * r, gz = F.z + Math.sin(a) * r, d = hyp(gx - p.x, gz - p.z); if (d > .12) { const v = Math.min(d / dt, d > 2 ? 3.1 : 1.3); p.ox += (gx - p.x) / d * v * dt; p.oz += (gz - p.z) / d * v * dt; p.ry = to(gx, gz); p.ph += dt * v / (v > 2 ? 1.97 : 1.22) - dt * .2; A.do = v > 2 ? 'run' : 'walk'; this.pose(p); p.y = ground(p.x, p.z); } else { p.ry = A.job === 2 ? to(F.x, F.z) + Math.PI : to(F.x, F.z); A.do = A.job === 2 ? 'halt' : 'help'; } if (paved(p.x, p.z)) this.W.push({ x: p.x, z: p.z, fx: 1, fz: 0, v: 0, len: .6, wid: .7 });
  }

  // carts: the food carts that are out, with a flag when somebody has knocked one over
  draw(rain, carts = [], t = 0) {
    const K = this.city.folk, { o, c } = this; if (!K) return; let u = 0;
    for (const p of [...this.P, ...this.near]) {
      if (!p.on) continue; const F = p.fall; if (F) { if (F.row >= 0) K.put(p.w, F.x, F.y ?? p.y, F.z, 0, 'idle', 0, { free: F.row }); else if (F.state === 'sit') K.put(p.w, F.x, F.y, F.z, F.ry, 'sit', F.t * .22); else if (F.state === 'stand') { const k = ease(Math.min(1, F.t / 1.4)); K.put(p.w, F.x, F.y, F.z, F.ry, 'sit', 0, { to: F.sev ? 'idle' : 'angry', k }); } else if (F.state === 'cross') K.put(p.w, F.x, F.y, F.z, F.ry, F.sev ? 'idle' : 'angry', F.t * .8); continue; }
      if (p.aid) { const d = p.aid.do || 'idle'; K.put(p.w, p.x, p.y, p.z, p.ry, d, d === 'walk' || d === 'run' ? p.ph : p.ph * 1.2); continue; }
      const wet = rain > .25 && p.i % 2 && !p.push; if (p.push) K.put(p.w, p.x, p.y, p.z, p.ry, 'run', p.ph); else if (p.scare && !p.go) K.put(p.w, p.x, p.y, p.z, p.ry, 'scare', t * 1.4 + p.i); else if (p.go) K.put(p.w, p.x, p.y, p.z, p.ry, p.limp ? 'limp' : wet ? 'shade' : p.fast || p.v > 1.9 ? 'walk' : p.text ? 'text' : 'walk', p.ph); else K.put(p.w, p.x, p.y, p.z, p.ry, p.act && !wet ? p.act : p.text ? 'phone' : p.mode === 'wait' && p.i % 3 === 0 ? 'phone' : 'idle', t * (p.act === 'talk' ? .22 : .17) + p.ph);
      if (wet && p.go && u < this.U.instanceMatrix.count) { o.position.set(p.x, p.y, p.z); o.rotation.set(0, p.ry, 0); o.updateMatrix(); this.U.setMatrixAt(u, o.matrix); this.U.setColorAt(u++, c.setRGB(...look(p.i + 5, 'tee').top)); }
    }
    let q = 0; for (const [k, down] of carts) { if (q >= SELL) break; q++; const c0 = Math.cos(k.ry), s0 = Math.sin(k.ry), a = down ? 2.3 : 1.2, b = down ? -.7 : -.04; K.put(k.who ??= look(k.c * 5 + 301, k.c % 3 === 1 ? 'hijab' : k.c % 3 ? 'tee' : 'elder'), k.x + a * c0 + b * s0, .16, k.z - a * s0 + b * c0, k.ry + (down ? -Math.PI / 2 : Math.PI + .45), down ? 'scare' : 'cook', t * (down ? 1.2 : .4) + k.c * .3); } // the seller stands between the handles
    this.U.count = u; this.U.visible = u > 0; if (u) { this.U.instanceMatrix.needsUpdate = true; this.U.instanceColor.needsUpdate = true; }
  }
}
void CLIP;
