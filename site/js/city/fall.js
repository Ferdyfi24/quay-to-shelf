// Somebody who is hit by a truck. Fifteen points of the body, held together by sticks that bend no further than joints do, are thrown
// by the front of the truck, slide over the tarmac and come to rest. Then the person lies, sits up, and is helped. Nothing gory is shown.
import * as THREE from '../vendor/three.js';
import { touch, HIT } from './physics.js';

const Q = THREE.Quaternion, V3 = THREE.Vector3, hL = 0, hR = 1, BE = 2, sL = 3, sR = 4, ST = 5, HD = 6, eL = 7, wL = 8, eR = 9, wR = 10, kL = 11, aL = 12, kR = 13, aR = 14, N = 15;
const LIGHTNESS = [.5, .5, .6, .6, .6, .5, 1.1, 2, 2.6, 2, 2.6, 1.2, 1.7, 1.2, 1.7], RADIUS = [.1, .1, .1, .08, .08, .1, .11, .045, .045, .045, .045, .06, .07, .06, .07];
const STICKS = [[hL, hR], [hL, BE], [hR, BE], [sL, sR], [sL, ST], [sR, ST], [sL, eL], [eL, wL], [sR, eR], [eR, wR], [hL, kL], [kL, aL], [hR, kR], [kR, aR]];
// how far two points may come together or move apart, as a part of their distance when standing
const LIMITS = [[hL, sL, .9, 1.02], [hR, sR, .9, 1.02], [hL, sR, .91, 1.02], [hR, sL, .91, 1.02], [BE, ST, .68, 1.05], [BE, sL, .82, 1.02], [BE, sR, .82, 1.02], [hL, ST, .82, 1.03], [hR, ST, .82, 1.03], [HD, sL, .86, 1.12], [HD, sR, .86, 1.12], [HD, ST, .74, 1.16], [sL, wL, .42, 1], [sR, wR, .42, 1], [hL, aL, .48, .996], [hR, aR, .48, .996], [kL, sL, .5, 1.02], [kR, sR, .5, 1.02], [kL, BE, .6, 1.13], [kR, BE, .6, 1.13], [kL, hR, .86, 1.5], [kR, hL, .86, 1.5], [kL, kR, .8, 3.6], [aL, aR, .5, 4.4], [eL, hL, .4, 1.9], [eR, hR, .4, 1.9], [eL, sR, .72, 1.4], [eR, sL, .72, 1.4]];
const t0 = new V3(), t1 = new V3(), t2 = new V3(), y0 = new V3(), z0 = new V3(), x0 = new V3(), M = new THREE.Matrix4(), q0 = new Q();
const basis = (q, y, z) => { y0.copy(y).normalize(); z0.copy(z).addScaledVector(y0, -z.dot(y0)); if (z0.lengthSq() < 1e-8) z0.set(y0.y, y0.z, y0.x).addScaledVector(y0, -(y0.y * y0.x + y0.z * y0.y + y0.x * y0.z)); z0.normalize(); x0.crossVectors(y0, z0); return q.setFromRotationMatrix(M.makeBasis(x0, y0, z0)); };

export class Fall {
  // f: the skeleton, already bent into the pose the person was in; at x, y, z, facing ry
  constructor(f, x, y, z, ry, size = 1) {
    this.f = f; this.size = size; this.X = new Float64Array(N * 3); this.V = new Float64Array(N * 3); this.O = new Float64Array(N * 3); const J = f.J, X = this.X, at = (P, R, half) => { const o = [P[11], P[14], half(P[11], P[14], R[0]), P[5], P[8], half(P[5], P[8], R[2]), t0.set(.02, .11, 0).applyQuaternion(R[4]).add(P[4]).clone(), P[6], P[7], P[9], P[10], P[12], P[13], P[15], P[16]]; return o; }, half = (a, b, r) => new V3(.13, 0, 0).applyQuaternion(r).add(t1.addVectors(a, b).multiplyScalar(.5)).clone();
    const c = Math.cos(ry), s = Math.sin(ry); at(f.P, f.R, half).forEach((p, i) => { X[i * 3] = x + (p.x * c + p.z * s) * size; X[i * 3 + 1] = y + p.y * size; X[i * 3 + 2] = z + (-p.x * s + p.z * c) * size; });
    // lengths come from the body at rest, standing with straight limbs
    const id = J.map(() => new Q()), R0 = at(J, id, half), D = (a, b) => R0[a].distanceTo(R0[b]) * size; this.sticks = STICKS.map(([a, b]) => [a, b, D(a, b)]); const len = (a, b, m) => D(a, m) + D(m, b), full = { [sL * 20 + wL]: len(sL, wL, eL), [sR * 20 + wR]: len(sR, wR, eR), [hL * 20 + aL]: len(hL, aL, kL), [hR * 20 + aR]: len(hR, aR, kR) }; this.full = { aL: full[sL * 20 + wL], aR: full[sR * 20 + wR], lL: full[hL * 20 + aL], lR: full[hR * 20 + aR], bL: D(kL, sL), bR: D(kR, sR) }; this.limits = LIMITS.map(([a, b, lo, hi]) => { const d = full[a * 20 + b] ?? D(a, b); return [a, b, d * lo, d * hi]; });
    this.neck = J[3].clone().sub(t1.addVectors(J[5], J[8]).multiplyScalar(.5)); this.pelvis = J[0].clone().sub(t1.addVectors(J[11], J[14]).multiplyScalar(.5)); this.t = 0; this.calm = 0; this.max = 6; this.rest = false; this.R = J.map(() => new Q()); this.hip = new V3(); this.at = [x, y, z];
  }
  // the person is touched at the skin, not from inside: move them out of the vehicle first, all of a piece
  free(boxes) {
    const X = this.X; for (const b of boxes) { const cx = (X[0] + X[3]) / 2 - b.x, cz = (X[2] + X[5]) / 2 - b.z, a = cx * b.fx + cz * b.fz, c = -cx * b.fz + cz * b.fx, front = b.a1 - a < b.w - Math.abs(c) + .35, back = !front && a - b.a0 < b.w - Math.abs(c), g = Math.sign(c) || 1; let m = 0; for (let i = 0; i < N; i++) { const dx = X[i * 3] - b.x, dz = X[i * 3 + 2] - b.z, p = dx * b.fx + dz * b.fz, q = (-dx * b.fz + dz * b.fx) * g, r = RADIUS[i]; if (X[i * 3 + 1] > b.top + r || p > b.a1 + r || p < b.a0 - r || q > b.w + r) continue; m = Math.max(m, front ? b.a1 + r - p : back ? p - b.a0 + r : b.w + r - q); } if (!m) continue; const ux = front ? b.fx : back ? -b.fx : -b.fz * g, uz = front ? b.fz : back ? -b.fz : b.fx * g; for (let i = 0; i < N; i++) { X[i * 3] += ux * m; X[i * 3 + 2] += uz * m; } } return this;
  }
  push(vx, vy, vz, spin = 0) { const { V, X } = this; for (let i = 0; i < N; i++) { V[i * 3] += vx; V[i * 3 + 1] += vy; V[i * 3 + 2] += vz; if (spin) { V[i * 3] += spin * (X[i * 3 + 2] - this.at[2]); V[i * 3 + 2] -= spin * (X[i * 3] - this.at[0]); } } }
  // boxes: { x, z, fx, fz, a0, a1, w, top, v } the vehicles near here. floor: height of the ground. solid: walls and poles nearby
  step(dt, boxes, floor, solid = []) {
    if (this.rest || !(dt > 0)) return; this.t += dt; const { X, V, O, full: L } = this, n = Math.max(1, Math.ceil(dt / .004)), h = dt / n; let fast = 0; const y = []; for (let i = 0; i < N; i++) y.push(floor(X[i * 3], X[i * 3 + 2]) + RADIUS[i]);
    // once the speed is gone the body goes limp and stretches out, instead of staying propped up on knees and elbows
    const limp = this.t > .5 && (this.fast ?? 9) < 2.2, grip = limp ? .16 : .62, up = (X[sL * 3 + 1] + X[sR * 3 + 1]) / 2 - (X[1] + X[4]) / 2, tx = (X[sL * 3] + X[sR * 3] - X[0] - X[3]) / 2, tz = (X[sL * 3 + 2] + X[sR * 3 + 2] - X[2] - X[5]) / 2, tl = Math.hypot(tx, tz) || 1; if (limp && up > .16) for (const i of [sL, sR, ST, HD]) { V[i * 3] += tx / tl * 5 * dt; V[i * 3 + 2] += tz / tl * 5 * dt; }
    for (let q = 0; q < n; q++) {
      for (let i = 0; i < N; i++) { const k = i * 3; V[k + 1] -= 9.81 * h; const d = 1 - .25 * h; V[k] *= d; V[k + 1] *= d; V[k + 2] *= d; O[k] = X[k]; O[k + 1] = X[k + 1]; O[k + 2] = X[k + 2]; X[k] += V[k] * h; X[k + 1] += V[k + 1] * h; X[k + 2] += V[k + 2] * h; }
      for (const b of boxes) { b.x += b.fx * b.v * h; b.z += b.fz * b.v * h; }
      for (let r = 0; r < 4; r++) { for (const [a, b, lo, hi] of this.limits) this.pull(a, b, lo, hi, .9); for (const [a, b, d] of this.sticks) this.pull(a, b, d, d, 1); }
      this.pull(sL, wL, 0, L.aL * .84, .012); this.pull(sR, wR, 0, L.aR * .84, .012); this.pull(hL, aL, 0, L.lL * .9, .01); this.pull(hR, aR, 0, L.lR * .9, .01); if (limp) { this.pull(hL, aL, L.lL * .9, 9, .02); this.pull(hR, aR, L.lR * .84, 9, .02); this.pull(kL, sL, L.bL * .94, 9, .02); this.pull(kR, sR, L.bR * .88, 9, .02); this.pull(sL, wL, L.aL * .72, 9, .01); this.pull(sR, wR, L.aR * .72, 9, .01); } this.knee(hL, kL, aL); this.knee(hR, kR, aR);
      for (let i = 0; i < N; i++) { const k = i * 3, r = RADIUS[i];
        for (const b of boxes) { const dx = X[k] - b.x, dz = X[k + 2] - b.z, a = dx * b.fx + dz * b.fz, c = -dx * b.fz + dz * b.fx; if (a < b.a0 - r || a > b.a1 + r || Math.abs(c) > b.w + r || X[k + 1] > b.top + r) continue; const F = b.a1 + r - a, B = a - b.a0 + r, S = b.w + r - Math.abs(c), T = X[k + 1] > b.top - .3 ? b.top + r - X[k + 1] : 9, m = Math.min(F, B, S, T); if (m === T) X[k + 1] += m; else if (m === S) { const g = Math.sign(c) || 1; X[k] -= b.fz * m * g; X[k + 2] += b.fx * m * g; } else { const g = m === F ? 1 : -1; X[k] += b.fx * m * g; X[k + 2] += b.fz * m * g; } }
        for (const o of solid) if (touch(o, X[k], X[k + 2], r)) { X[k] += HIT.x * HIT.pen; X[k + 2] += HIT.z * HIT.pen; }
        if (X[k + 1] < y[i]) { const p = y[i] - X[k + 1]; X[k + 1] = y[i]; const ux = X[k] - O[k], uz = X[k + 2] - O[k + 2], u = Math.hypot(ux, uz), g = u > 0 ? Math.min(1, grip * (p + .00012) / u) : 0; X[k] -= ux * g; X[k + 2] -= uz * g; } }
      for (let i = 0; i < N; i++) { const k = i * 3; V[k] = (X[k] - O[k]) / h; V[k + 1] = (X[k + 1] - O[k + 1]) / h; V[k + 2] = (X[k + 2] - O[k + 2]) / h; const v = Math.hypot(V[k], V[k + 1], V[k + 2]); if (v > this.max) { const g = this.max / v; V[k] *= g; V[k + 1] *= g; V[k + 2] *= g; } }
    }
    for (let i = 0; i < N; i++) fast = Math.max(fast, Math.hypot(V[i * 3], V[i * 3 + 1], V[i * 3 + 2])); this.fast = fast; this.calm = fast < .45 ? this.calm + dt : 0; if (this.calm > .45 || this.t > 7) this.rest = true;
  }
  pull(a, b, lo, hi, k) { const X = this.X, i = a * 3, j = b * 3, dx = X[j] - X[i], dy = X[j + 1] - X[i + 1], dz = X[j + 2] - X[i + 2], d = Math.hypot(dx, dy, dz) || 1e-6, to = d < lo ? lo : d > hi ? hi : d; if (to === d) return; const g = (d - to) / d * k / (LIGHTNESS[a] + LIGHTNESS[b]), p = g * LIGHTNESS[a], q = g * LIGHTNESS[b]; X[i] += dx * p; X[i + 1] += dy * p; X[i + 2] += dz * p; X[j] -= dx * q; X[j + 1] -= dy * q; X[j + 2] -= dz * q; }
  get(i, v) { return v.set(this.X[i * 3], this.X[i * 3 + 1], this.X[i * 3 + 2]); }
  // a knee bends backwards only: behind the line from hip to ankle it is pushed forward again
  knee(h, k, a) {
    const r = t0.subVectors(this.get(hR, t1), this.get(hL, t2)).normalize(), H = this.get(h, y0), K = this.get(k, z0), A = this.get(a, x0), t = t1.subVectors(K, H), s = t2.subVectors(A, K), c = (t.y * s.z - t.z * s.y) * r.x + (t.z * s.x - t.x * s.z) * r.y + (t.x * s.y - t.y * s.x) * r.z; if (c <= 0) return;
    const u = A.sub(H), l = u.length() || 1, w = Math.min(.03, c / l), f = r.cross(u).multiplyScalar(w / l), X = this.X; X[k * 3] += f.x; X[k * 3 + 1] += f.y; X[k * 3 + 2] += f.z; for (const i of [h, a]) { X[i * 3] -= f.x / 2; X[i * 3 + 1] -= f.y / 2; X[i * 3 + 2] -= f.z / 2; }
  }
  // turn the points back into a skeleton. x, y, z: where the figure is placed
  frame(x, y, z) {
    const { f, R, size } = this, g = (i) => this.get(i, new V3()), P = Array.from({ length: N }, (_, i) => g(i)), hz = t0.subVectors(P[hR], P[hL]).clone(), hf = P[BE].clone().sub(t1.addVectors(P[hL], P[hR]).multiplyScalar(.5)), cz = P[sR].clone().sub(P[sL]), cf = P[ST].clone().sub(t1.addVectors(P[sL], P[sR]).multiplyScalar(.5));
    basis(R[0], new V3().crossVectors(hz, hf), hz); basis(R[2], new V3().crossVectors(cz, cf), cz); R[1].slerpQuaternions(R[0], R[2], .5); const nk = this.neck.clone().multiplyScalar(size).applyQuaternion(R[2]).add(t1.addVectors(P[sL], P[sR]).multiplyScalar(.5)); basis(R[4], t2.subVectors(P[HD], nk), cz); R[3].slerpQuaternions(R[2], R[4], .5);
    const limb = (a, b, c, i, dir, side) => { const u = P[b].clone().sub(P[a]), v = P[c].clone().sub(P[b]), nn = new V3().crossVectors(u, v).multiplyScalar(dir), k = Math.min(1, nn.length() / (u.length() * v.length()) / .3), z = nn.normalize().multiplyScalar(k).addScaledVector(side.clone().normalize(), 1 - k * .9); basis(R[i], u.clone().negate(), z); basis(R[i + 1], v.clone().negate(), z); };
    limb(sL, eL, wL, 5, 1, cz); limb(sR, eR, wR, 8, 1, cz); limb(hL, kL, aL, 11, -1, hz); limb(hR, kR, aR, 14, -1, hz); R[7].copy(R[6]); R[10].copy(R[9]);
    for (const [i, a] of [[13, aL], [16, aR]]) { let best = -.5; for (const w of [-.55, -.3, 0, .25, .45]) { q0.copy(R[i - 1]).multiply(aboutZ(w)); const toe = t1.set(.17, -.06, 0).applyQuaternion(q0); if (P[a].y + toe.y * size > y + .015) { best = w; break; } best = w; } R[i].copy(R[i - 1]).multiply(aboutZ(best)); }
    this.hip.addVectors(P[hL], P[hR]).multiplyScalar(.5).sub(t1.set(x, y, z)).divideScalar(size).add(t2.copy(this.pelvis).applyQuaternion(R[0])); return f.pose(R, this.hip);
  }
}
const zq = new Map(); function aboutZ(w) { let q = zq.get(w); if (!q) zq.set(w, q = new Q().setFromAxisAngle(new V3(0, 0, 1), w)); return q; }
// the vehicle as boxes a body can meet; a van has a bonnet, a truck is flat in front
export function boxes(k) { const h = k.f.len / 2, w = k.f.wide / 2, b = { x: k.x, z: k.z, fx: k.fx, fz: k.fz, v: k.v, w, a0: -h }; return k.f.len < 4.6 ? [{ ...b, a1: h - 1.15, top: 1.7 }, { ...b, a1: h, a0: h - 1.2, top: .95 }] : [{ ...b, a1: h, top: k.f.len > 6 ? 2.9 : 2.2 }]; }
