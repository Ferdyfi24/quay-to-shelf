// A camera that circles a point on the ground. inset keeps the subject in the free part of the screen when a panel covers the rest.
import * as THREE from '../vendor/three.js';
export class Orbit {
  constructor(o = {}) { this.cam = new THREE.PerspectiveCamera(o.fov || 42, 1, .5, 4200); this.at = { x: 0, y: 8, z: 0, d: 260 }; Object.assign(this.at, o.at); this.goal = { ...this.at }; this.az = o.az ?? 0; this.el = o.el ?? .3; this.inset = { l: 0, r: 0, t: 0, b: 0 }; }
  size(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; }
  update(dt) { const k = 1 - Math.exp(-dt * 4), a = this.at, g = this.goal; for (const q in a) a[q] += (g[q] - a[q]) * k; const c = this.cam, ce = Math.cos(this.el), D = a.d * (c.aspect < .8 ? 1.25 : 1); c.position.set(a.x + Math.sin(this.az) * ce * D, Math.max(2.2, a.y + Math.sin(this.el) * D), a.z + Math.cos(this.az) * ce * D); c.lookAt(a.x, a.y, a.z); const { l, r, t, b } = this.inset; c.setViewOffset(this.w, this.h, (r - l) / 2, (b - t) / 2, this.w, this.h); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
}

// Turning a view by hand, the same in every mode: all the way round as often as you like, and it glides on for a moment when you let go.
// y and t are what the camera uses, in radians, z is the zoom. step() says how far it came since the last picture.
export class Spin {
  constructor({ lo = -9, hi = 9, near = .4, far = 2.4 } = {}) { Object.assign(this, { lo, hi, near, far, y: 0, t: 0, z: 1, gy: 0, gt: 0, gz: 1, vy: 0, vt: 0, on: false, idle: 99, at: 0, a: 0, b: 0 }); }
  get k() { return 6.3 / Math.max(560, Math.min(1080, innerWidth)); }                                                       // one swipe across the screen is about one turn
  down() { this.on = true; this.vy = this.vt = 0; this.idle = 0; }
  up() { this.on = false; if (performance.now() - this.at > 90) this.vy = this.vt = 0; }                                      // held still before letting go: stay there
  drag(dx, dy) { const n = performance.now(), dt = Math.max(.006, Math.min(.05, (n - this.at) / 1000)), f = Math.min(1, dt * 26), a = dx * this.k, b = dy * this.k * .8; this.at = n; this.gy += a; this.gt += b; this.vy += (a / dt - this.vy) * f; this.vt += (b / dt - this.vt) * f; this.idle = 0; }
  twist(a) { this.gy += a; this.idle = 0; }
  zoom(k) { this.gz = Math.max(this.near, Math.min(this.far, this.gz * k)); this.idle = 0; }
  step(dt) {
    this.idle = this.on ? 0 : this.idle + dt; if (!this.on) { this.gy += this.vy * dt; this.gt += this.vt * dt; const e = Math.exp(-dt * 3.2); this.vy *= e; this.vt *= e; } if (this.gt > this.hi) { this.gt = this.hi; this.vt = 0; } else if (this.gt < this.lo) { this.gt = this.lo; this.vt = 0; }
    const s = 1 - Math.exp(-dt * 22), y = this.y, t = this.t; this.y += (this.gy - y) * s; this.t += (this.gt - t) * s; this.z += (this.gz - this.z) * (1 - Math.exp(-dt * 9)); this.a = this.y - y; this.b = this.t - t; return this;
  }
  // back to the middle, by the shorter way round
  home(dt, rate = 2.4) { const w = Math.atan2(Math.sin(this.gy), Math.cos(this.gy)), e = Math.exp(-dt * rate); this.y += w - this.gy; this.gy = w * e; this.gt *= e; this.vy = this.vt = 0; }
  reset() { this.y = this.t = this.gy = this.gt = this.vy = this.vt = 0; this.z = this.gz = 1; }
}

// Sliding a view by hand: the ground sticks to the pointer and glides on for a moment when you let go. A map passes out(x, z), which
// moves it for good. A camera that follows something has max instead: x and z say how far it was pulled away, and home() brings it back.
export class Slide {
  constructor(max, out = null) { Object.assign(this, { max, out, x: 0, z: 0, vx: 0, vz: 0, on: false, idle: 99, at: 0 }); }
  down() { this.on = true; this.vx = this.vz = 0; this.idle = 0; }
  up() { this.on = false; if (performance.now() - this.at > 90) this.vx = this.vz = 0; }
  move(x, z) { if (this.out) return this.out(x, z); this.x += x; this.z += z; const n = Math.hypot(this.x, this.z); if (n > this.max) { this.x *= this.max / n; this.z *= this.max / n; } }
  by(x, z) { const n = performance.now(), dt = Math.max(.006, Math.min(.05, (n - this.at) / 1000)), f = Math.min(1, dt * 26); this.at = n; this.vx += (x / dt - this.vx) * f; this.vz += (z / dt - this.vz) * f; this.idle = 0; this.move(x, z); }
  step(dt, slow = .02) { this.idle = this.on ? 0 : this.idle + dt; if (this.on || !(this.vx || this.vz)) return; this.move(this.vx * dt, this.vz * dt); const e = Math.exp(-dt * 6.5); this.vx *= e; this.vz *= e; if (Math.hypot(this.vx, this.vz) < slow) this.vx = this.vz = 0; }
  home(dt, rate = 2.4) { const e = Math.exp(-dt * rate); this.x *= e; this.z *= e; this.vx = this.vz = 0; }
  reset() { this.x = this.z = this.vx = this.vz = 0; }
}
const O = new THREE.Vector3(), D = new THREE.Vector3();
// Where the line of sight through a pixel meets the ground at height y0, at most far away.
export function under(cam, w, h, px, py, y0 = 0, far = 1e5) { O.setFromMatrixPosition(cam.matrixWorld); D.set(px / w * 2 - 1, 1 - py / h * 2, .5).unproject(cam).sub(O).normalize(); const f = Math.max(1e-6, Math.hypot(D.x, D.z)), k = Math.min(far / f, D.y < -1e-5 ? (y0 - O.y) / D.y : Infinity); return [O.x + D.x * k, O.z + D.z * k]; }
// What a drag of dx, dy pixels ending at x, y does to the ground. Close to the horizon that would be kilometres, so there it goes by
// the size of the picture: size is how much ground one pixel covers in the middle.
export function slip(cam, w, h, x, y, dx, dy, size, y0 = 0) {
  const a = under(cam, w, h, x - dx, y - dy, y0), b = under(cam, w, h, x, y, y0), mx = a[0] - b[0], mz = a[1] - b[1]; if (Math.hypot(mx, mz) < Math.hypot(dx, dy) * size * 4) return [mx, mz]; const e = cam.matrixWorld.elements, n = Math.max(1e-6, Math.hypot(e[0], e[2])), rx = e[0] / n, rz = e[2] / n; return [(-dx * rx + dy * 2.2 * rz) * size, (-dx * rz - dy * 2.2 * rx) * size];
}
