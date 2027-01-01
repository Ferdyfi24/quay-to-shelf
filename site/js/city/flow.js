// Traffic you can see: the simulated cars, drawn as one instanced mesh per kind, with their lights after dark.
import * as THREE from '../vendor/three.js';
import { G } from '../gfx/shared.js';
import { Rng } from '../sim/rng.js';
import { Traffic, busy } from './physics.js';
import { nearest, Line } from './net.js';
import { KINDS, TINTS, BIKES, trafficMesh } from './cars.js';
import { look } from './folk.js';
import { rollWheels } from '../gfx/solid.js';


const WHITE = new THREE.Color('#fff'), pool = new Map();                                                                      // meshes are kept between modes
export class Flow {
  constructor(city, n, { seed = 7, x = 0, z = 0, radius = 240 } = {}) {
    this.city = city; this.n = n; this.sim = new Traffic(new Rng(seed), n, { x, z, radius }); this.o = new THREE.Object3D(); this.o.rotation.order = 'YXZ'; this.c = new THREE.Color(); let set = pool.get(city); if (!set) { set = KINDS.map((k, i) => { const m = trafficMesh(i, city.rolls, i === 3 ? 60 : i < 3 ? 36 : 14); m.setColorAt(0, this.c.set('#fff')); return m; }); pool.set(city, set); } this.m = set; for (const m of set) { m.count = 0; m.castShadow = city.hi; city.scene.add(m); } this.crowd();
  }
  get cars() { return this.sim.cars; }
  crowd() { this.sim.want = Math.max(4, Math.round(this.n * busy(G.uHour.value))); }
  // x, z: where the traffic should be. at: where you are looking, if that is somewhere else
  step(dt, players, x, z, at = null) { this.beat = (this.beat || 0) + dt; if (this.beat > 2) { this.beat = 0; this.crowd(); } const L = this.city.life; this.sim.walk = L.people.W; this.sim.step(dt, players, x, z); this.city.clock = this.sim.t; L.step(dt, this.sim.t, this.soft ? [] : players, this.sim.cars, at?.x ?? x, at?.z ?? z, this.horn); this.horn = false; }
  // A queue around this truck: cars nobody is looking at come and stand in front of it and behind it.
  jam(k, on) {
    if (!on) { for (const c of this.stood || []) c.wait = Math.min(c.wait, 1.5); this.stood = null; return; } if (this.stood) { for (const c of this.stood) if (!c.off) c.wait = 2; return; }
    if (!k.line) return; const l = k.line, end = l.at(l.length), n = nearest(end.x, end.z), q = n.e.at(n.s), last = { e: n.e, dir: q.dx * Math.cos(end.ry) - q.dz * Math.sin(end.ry) > 0 ? 1 : -1, lane: 0 }, m = nearest(k.x, k.z), wide = m.e.n > 1 && m.d < m.e.W, side = new Line(l.P.map(([x, z], i) => { const a = l.P[Math.max(0, i - 1)], b = l.P[Math.min(l.P.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x - (b[1] - a[1]) / d * 3.4, z + (b[0] - a[0]) / d * 3.4]; })), L = this.sim.cars.filter((c) => !c.home && !c.free && Math.hypot(c.x - k.x, c.z - k.z) > 40), T = this.stood = [];
    for (const [path, s0, room] of [[l, k.s, [k.f.len / 2 + 7.5, k.tow ? 14 : k.f.len / 2 + 1]], ...(wide ? [[side, k.s, [1, 1]]] : [])]) for (const way of [1, -1]) { let s = s0 + way * room[way > 0 ? 0 : 1]; for (let i = 0; i < 5 && L.length; i++) { const c = L.pop(); s += way * (c.len / 2 + .8); if (s < 3 || s > path.length - 3) { L.push(c); break; } Object.assign(c, { off: false, dead: false, path, s, e1: last, v: 0, wait: 2, stuck: 0, go: 0 }); this.sim.pose(c); s += way * (c.len / 2 + .8); T.push(c); } }
  }
  // cars in the way of a truck that runs on rails step aside, out of the picture
  yield(k) { if (k.v < 1.5) return; const a = k.f.len / 2 + (k.tow ? 1 : 0), b = k.tow ? 12.5 : a; for (const c of this.sim.cars) { if (c.off) continue; const dx = c.x - k.x, dz = c.z - k.z, u = dx * k.fx + dz * k.fz; if (u < a + c.len / 2 + 2 + k.v * .25 && u > -b - 2 && Math.abs(-dx * k.fz + dz * k.fx) < 2) c.dead = true; } }
  // Everybody ahead hears it: cars hurry on, people step back, birds take off.
  honk(k) { this.horn = true; for (const c of this.sim.cars) { const dx = c.x - k.x, dz = c.z - k.z, a = dx * k.fx + dz * k.fz; if (!c.off && a > 0 && a < 34 && Math.abs(-dx * k.fz + dz * k.fx) < 6) { c.rush = 3.2; c.wait = 0; } } }
  draw(cx, cz) { // cx, cz: the camera
    this.city.life.draw(cx, cz); const { o, c, m } = this, n = m.map(() => 0), lit = G.uLamp.value > .3; for (const v of this.sim.cars) { if (v.off) continue; const M = m[v.kind], i = n[v.kind]; if (i >= M.instanceMatrix.count) continue; if (v.kind > 4) { const x = cx - v.x, z = cz - v.z; if (Math.abs(x * v.fx + z * v.fz) < v.len / 2 + 1.5 && Math.abs(x * v.fz - z * v.fx) < v.wid / 2 + 1) continue; } const F = v.free; o.position.set(v.x, F && v.kind === 3 ? Math.abs(Math.sin(F.tip)) * .2 : 0, v.z); o.rotation.set(F ? F.roll + F.tip : v.kind === 3 ? this.ride(v) : 0, v.ry, F ? F.pitch : 0); o.updateMatrix(); const K = KINDS[v.kind]; c.set(v.kind === 3 ? BIKES[v.tint % 8] : K.tint ? K.tint[v.tint % K.tint.length] : TINTS[v.tint]); if (v.lit > 0) c.lerp(WHITE, v.lit).multiplyScalar(1 + v.lit * 1.6); if (v.hurt) { this.wrecks?.place(v, o.matrix, c); } else { M.setMatrixAt(i, o.matrix); M.setColorAt(i, c); n[v.kind]++; } if (v.home) continue;
      if (lit && Math.abs(v.x - cx) + Math.abs(v.z - cz) < 330) { const h = v.len / 2, w = v.kind === 3 ? 0 : v.wid * .38, y = v.kind > 5 ? .8 : .68; for (const s of w ? [-1, 1] : [0]) { const px = -v.fz * w * s, pz = v.fx * w * s; this.city.dot(v.x + v.fx * h + px, y, v.z + v.fz * h + pz, 1, .95, .82, 1.5); this.city.dot(v.x - v.fx * h + px, y + .1, v.z - v.fz * h + pz, 1, .05, .02, .62); } } }
    m.forEach((M, i) => { M.count = n[i]; rollWheels(M, n[i], KINDS[i].len * .58); M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; });
  }
  // scooters lean into a bend, and somebody real sits on them, sometimes two
  ride(v) {
    const T = this.sim.t, dt = T - (v.lt ?? T), K = this.city.folk; if (dt > 0) { const turn = Math.atan2(Math.sin(v.ry - v.lr), Math.cos(v.ry - v.lr)) / dt; v.lean = (v.lean || 0) + (Math.max(-.42, Math.min(.42, -v.v * turn / 9.8)) - (v.lean || 0)) * Math.min(1, dt * 5); } v.lt = T; v.lr = v.ry; const wait = v.v < .5, lean = wait ? -.1 : v.lean || 0; if (!K) return lean;
    if (v.rid) return lean; const n = v.id = v.id ?? (this.ids = (this.ids || 0) + 1), sit = (who, back, clip) => K.put(who, v.x - v.fx * back, 0, v.z - v.fz * back, v.ry, clip, T * .4 + n * .3, { rx: lean }); sit(v.who ??= look(n * 17 + v.tint, 'rider'), .16, wait ? 'stop' : 'ride'); if (n % 5 === 0) sit(v.pal ??= look(n * 31 + 9, 'rider'), .52, 'pillion'); return lean;
  }
  dispose() { this.wrecks?.dispose(); this.sim.clear(); this.city.straighten(); this.city.life.clear(); for (const m of this.m) { m.count = 0; this.city.scene.remove(m); } }
}
