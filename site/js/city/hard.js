// The building code read a second time, for collisions: whatever stands between bumper and bonnet height is something a truck can hit.
// It answers the same calls as Solid but only writes down boxes and posts, so what you see and what you bump into cannot drift apart.
const LOW = .34, HIGH = 1.7;
export class Hard {
  constructor(box, ring) { this.b = box; this.r = ring; this.n = 1; this.base(); }
  base(x = 0, y = 0, z = 0, ry = 0) { this.bx = x; this.by = y; this.bz = z; this.bry = ry; this.bc = Math.cos(ry); this.bs = Math.sin(ry); return this; }
  at(x, z, ry = 0, y = 0) { return this.base(x, y, z, ry); }
  world(x, y, z) { return [this.bx + x * this.bc + z * this.bs, this.by + y, this.bz - x * this.bs + z * this.bc]; }
  sub(x, y, z, ry, f) { const { bx, by, bz, bry } = this, [a, b, c] = this.world(x, y, z); this.base(a, b, c, bry + ry); f(this); return this.base(bx, by, bz, bry); }
  tall(y, h) { return this.by + y + h > LOW && this.by + y < HIGH && this.by + y + h > .5; }
  box(w, h, d, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { if (rx || rz || !this.tall(y, h) || (w < .09 && d < .09) || w * d < .012 || (y > .3 && h < .1 && Math.min(w, d) < .1 && y > 1.2)) return this; const [X, , Z] = this.world(x, y, z); this.b(X, Z, w, d, this.bry + ry); return this; }
  block(w, h, d, s, r, x = 0, y = 0, z = 0) { return this.box(w, h, d, '', x, y, z); }
  cyl(r, h, m, x = 0, y = 0, z = 0) { if (!this.tall(y, h) || r < .05) return this; const [X, , Z] = this.world(x, y, z); this.r(X, Z, r); return this; }
  solid(w, d, x, z, ry = 0) { const [X, , Z] = this.world(x, 0, z); this.b(X, Z, w, d, this.bry + ry); return this; }
  vert() { return 0; } tri() {} size() { return [1, 1, false]; }
  geo(g) { g?.dispose?.(); return this; }
}
Hard.prototype.hollow = true;
for (const f of ['face', 'quad', 'disc', 'tube', 'beam', 'gable', 'hip', 'ball']) Hard.prototype[f] = function () { return this; };
