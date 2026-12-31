// Traffic you can see: the simulated cars, drawn as one instanced mesh per kind, with their lights after dark.
import * as THREE from '../vendor/three.js';
import { G } from '../gfx/shared.js';
import { Rng } from '../sim/rng.js';
import { Traffic, busy } from './physics.js';
import { KINDS, TINTS, JACKETS, trafficMesh } from './cars.js';

const pool = new Map();                                                                      // meshes are kept between modes
export class Flow {
  constructor(city, n, { seed = 7, x = 0, z = 0, radius = 240 } = {}) {
    this.city = city; this.n = n; this.sim = new Traffic(new Rng(seed), n, { x, z, radius }); this.o = new THREE.Object3D(); this.c = new THREE.Color(); let set = pool.get(city); if (!set) { set = KINDS.map((k, i) => { const m = trafficMesh(i, city.mat, i === 3 ? 60 : i < 3 ? 36 : 14); m.setColorAt(0, this.c.set('#fff')); return m; }); pool.set(city, set); } this.m = set; for (const m of set) { m.count = 0; m.castShadow = city.hi; city.scene.add(m); } this.crowd();
  }
  get cars() { return this.sim.cars; }
  crowd() { this.sim.want = Math.max(4, Math.round(this.n * busy(G.uHour.value))); }
  step(dt, players, x, z) { this.beat = (this.beat || 0) + dt; if (this.beat > 2) { this.beat = 0; this.crowd(); } const L = this.city.life; this.sim.walk = L.people.W; this.sim.step(dt, players, x, z); this.city.clock = this.sim.t; L.step(dt, this.sim.t, players, this.sim.cars, x, z, this.horn); this.horn = false; }
  // Everybody ahead hears it: cars hurry on, people step back, birds take off.
  honk(k) { this.horn = true; for (const c of this.sim.cars) { const dx = c.x - k.x, dz = c.z - k.z, a = dx * k.fx + dz * k.fz; if (!c.off && a > 0 && a < 34 && Math.abs(-dx * k.fz + dz * k.fx) < 6) { c.rush = 3.2; c.wait = 0; } } }
  draw(cx, cz) { // cx, cz: the camera
    this.city.life.draw(cx, cz); const { o, c, m } = this, n = m.map(() => 0), lit = G.uLamp.value > .3; for (const v of this.sim.cars) { if (v.off) continue; const M = m[v.kind], i = n[v.kind]; if (i >= M.instanceMatrix.count) continue; if (v.kind > 4) { const x = cx - v.x, z = cz - v.z; if (Math.abs(x * v.fx + z * v.fz) < v.len / 2 + 1.5 && Math.abs(x * v.fz - z * v.fx) < v.wid / 2 + 1) continue; } o.position.set(v.x, 0, v.z); o.rotation.set(0, v.ry, 0); o.updateMatrix(); M.setMatrixAt(i, o.matrix); const K = KINDS[v.kind]; M.setColorAt(i, c.set(v.kind === 3 ? JACKETS[v.tint % 8] : K.tint ? K.tint[v.tint % K.tint.length] : TINTS[v.tint])); n[v.kind]++;
      if (lit && Math.abs(v.x - cx) + Math.abs(v.z - cz) < 330) { const h = v.len / 2, w = v.kind === 3 ? 0 : v.wid * .38, y = v.kind > 5 ? .8 : .68; for (const s of w ? [-1, 1] : [0]) { const px = -v.fz * w * s, pz = v.fx * w * s; this.city.dot(v.x + v.fx * h + px, y, v.z + v.fz * h + pz, 1, .95, .82, 1.5); this.city.dot(v.x - v.fx * h + px, y + .1, v.z - v.fz * h + pz, 1, .05, .02, .62); } } }
    m.forEach((M, i) => { M.count = n[i]; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true; });
  }
  dispose() { this.city.life.clear(); for (const m of this.m) { m.count = 0; this.city.scene.remove(m); } }
}
