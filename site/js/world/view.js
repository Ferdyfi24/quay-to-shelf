// One world for every mode: the city, and on its container pier the working model that the control room, the crane and the
// forklift use. The model keeps its own units (1 = 2.5 m); its group is scaled and moved onto the real pier.
import * as THREE from '../vendor/three.js';
import { G, still, STILL } from '../gfx/shared.js';
import { glowPoints } from '../city/build.js';
import { Flow } from '../city/flow.js';
import { lerp, smooth, clamp01 } from './path.js';

export const UNIT = 2.5, PIER = { x: 167, y: .3, z: -711 };
export class View {
  constructor(engine) {
    this.e = engine; this.w = this.h = 1; this.v = new THREE.Vector3(); this.cam = new THREE.PerspectiveCamera(24, 1, 6, 1700); this.at = { x: 0, z: -2, wide: 140 }; this.goal = { ...this.at }; this.inset = { l: 0, r: 0, t: 0, b: 0 }; this.az = .2; this.el = .8; this.other = null;
    this.scene = new THREE.Group(); this.scene.scale.setScalar(UNIT); this.scene.position.set(PIER.x, PIER.y, PIER.z); this.scene.add(this.cam);
  }
  // Puts the working model on the pier (and takes the ordinary terminal away), or the other way round.
  async stage(on) {
    this.want = on; const C = this.city; if (!C) return; if (on && !this.land) { const { land } = await import('./land.js'); this.land = still(land(C)); still(this.land.userData.forest.group); this.scene.add(this.land); this.scene.updateMatrixWorld(true); } if (this.want !== on) return; const X = this.land?.userData; if (on) { C.scene.add(this.scene, X.forest.group, X.glow ??= glowPoints(X.masts.map((p) => [...p, 1, .93, .8, 9]))); } else if (X) C.scene.remove(this.scene, X.forest.group, X.glow); C.port.yard.visible = !on; STILL.stir++; C.low = false; this.flow?.dispose(); this.flow = on ? new Flow(C, this.e.hi ? 34 : 10, { x: 200, z: -595, radius: 210, seed: 3 }) : null;
  }
  setLight(name, o) { return this.e.mood(name, o); }
  size(w, h, dpr, out) { this.w = w; this.h = h; this.e.stage.size(w, h, dpr, out); this.cam.aspect = w / h; if (this.other) { this.other.cam.aspect = w / h; this.other.cam.updateProjectionMatrix(); } }
  // Another scene or camera for a while. mirror() may return { y, hide } for wet streets or calm water.
  borrow(scene, cam, mirror) { if (this.other && this.other.scene === this.scene) this.scene.remove(this.other.cam); this.other = scene ? { scene, cam, mirror } : null; if (cam) { if (scene === this.scene) this.scene.add(cam); cam.aspect = this.w / this.h; cam.clearViewOffset(); cam.updateProjectionMatrix(); } }
  // wide = how many units should fit across the free part of the screen
  look(x, z, wide, now = false) { this.goal = { x, z, wide }; if (now) this.at = { ...this.goal }; }
  update(dt) {
    const k = 1 - Math.exp(-dt * 5), a = this.at, g = this.goal; a.x = lerp(a.x, g.x, k); a.z = lerp(a.z, g.z, k); a.wide = lerp(a.wide, g.wide, k);
    // seen from above it is a map; the lower and the closer you come, the wider the lens and the deeper the picture
    const { l, r, t, b } = this.inset, c = this.cam, low = 1 - smooth(clamp01((this.el - .12) / .75)), near = 1 - smooth(clamp01((a.wide - 14) / 90)); c.fov = 24 + 24 * Math.max(low, near * .75); const fw = Math.max(80, this.w - l - r), tan = Math.tan(c.fov * Math.PI / 360), dist = a.wide / 2 * (this.w / fw) / (tan * c.aspect), ce = Math.cos(this.el), se = Math.sin(this.el);
    c.position.set(a.x + Math.sin(this.az) * ce * dist, Math.max(.72, se * dist), a.z + Math.cos(this.az) * ce * dist); c.lookAt(this.w3(a.x, .7 * low, a.z)); c.near = Math.max(.8, dist * lerp(.2, .05, Math.max(low, near))); c.far = dist + 1500; c.setViewOffset(this.w, this.h, (r - l) / 2, (b - t) / 2, this.w, this.h); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  w3(x, y, z) { return new THREE.Vector3(x * UNIT + PIER.x, y * UNIT + PIER.y, z * UNIT + PIER.z); }
  // a point of the model (or of the city, when a city scene is on) to CSS pixels
  project(x, y, z) { const o = this.other, v = this.v, m = !o || o.scene === this.scene; if (m) v.set(x * UNIT + PIER.x, y * UNIT + PIER.y, z * UNIT + PIER.z); else v.set(x, y, z); v.project(o ? o.cam : this.cam); return { x: (v.x + 1) / 2 * this.w, y: (1 - v.y) / 2 * this.h, on: v.z < 1 }; }
  // CSS pixels to a point on the ground of the model
  ground(px, py) { const o = new THREE.Vector3().setFromMatrixPosition(this.cam.matrixWorld), v = new THREE.Vector3(px / this.w * 2 - 1, 1 - py / this.h * 2, .5).unproject(this.cam), d = v.sub(o).normalize(), k = -(o.y - PIER.y) / d.y; return { x: (o.x + d.x * k - PIER.x) / UNIT, z: (o.z + d.z * k - PIER.z) / UNIT }; }
  render(t) {
    const o = this.other, C = this.city; if (!C) return; const model = !o || o.scene === this.scene, cam = o ? o.cam : this.cam; if (model) { cam.updateMatrixWorld(); const p = this.v.setFromMatrixPosition(cam.matrixWorld), dt = Math.min(.05, Math.max(0, t - (this.t0 || t))); this.t0 = t; if (this.flow) { this.flow.step(dt, [], 200, -595); this.flow.draw(p.x, p.z); } const fx = p.x * .3 + PIER.x * .7, fz = p.z * .3 + (PIER.z + 90) * .7; this.land?.userData.forest.update(PIER.x, PIER.z); C.update(fx, fz, p); C.flush(); G.uHead.value.w = 0; } G.uHaze.value.z = model && !o ? .42 : 1;
    this.e.show(model ? C.scene : o.scene, cam, t, o?.mirror ? o.mirror() : this.e.hi && G.uWet.value ? { y: 0, hide: C.wetStuff } : null);
  }
}
