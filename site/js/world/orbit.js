// A camera that circles a point on the ground. inset keeps the subject in the free part of the screen when a panel covers the rest.
import * as THREE from '../vendor/three.js';
export class Orbit {
  constructor(o = {}) { this.cam = new THREE.PerspectiveCamera(o.fov || 42, 1, .5, 4200); this.at = { x: 0, y: 8, z: 0, d: 260 }; Object.assign(this.at, o.at); this.goal = { ...this.at }; this.az = o.az ?? 0; this.el = o.el ?? .3; this.inset = { l: 0, r: 0, t: 0, b: 0 }; }
  size(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; }
  update(dt) { const k = 1 - Math.exp(-dt * 4), a = this.at, g = this.goal; for (const q in a) a[q] += (g[q] - a[q]) * k; const c = this.cam, ce = Math.cos(this.el), D = a.d * (c.aspect < .8 ? 1.25 : 1); c.position.set(a.x + Math.sin(this.az) * ce * D, Math.max(2.2, a.y + Math.sin(this.el) * D), a.z + Math.cos(this.az) * ce * D); c.lookAt(a.x, a.y, a.z); const { l, r, t, b } = this.inset; c.setViewOffset(this.w, this.h, (r - l) / 2, (b - t) / 2, this.w, this.h); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
}
