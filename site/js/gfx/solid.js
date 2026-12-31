// Builds geometry for the surface material. Positions in metres; every face gets texture coordinates in real size.
// Colours can name a surface: 'zinc:#9aa' wears corrugated steel, 'plaster!:#fff' can be repainted per instance.
import * as THREE from '../vendor/three.js';
import { LAYERS } from './layers.js';
import { KIND } from './surface.js';

const SZ = Object.values(LAYERS).map((l) => [l.w, l.h, l.cells[0] > 0 || l.h >= 3 && l.i > 23]);
const cache = new Map(), col = new THREE.Color(), srgb = (v) => Math.round((v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055) * 255);
export function look(c, names = {}) {
  let r = cache.get(c); if (r) return r; let kind = 'paint', hex = c, flag = 0; const i = String(c).indexOf(':'); if (i > 0) { kind = c.slice(0, i); hex = c.slice(i + 1); } if (kind.endsWith('!')) { flag = 64; kind = kind.slice(0, -1); }
  if (!(kind in KIND)) throw new Error('no surface called ' + kind); col.set(names[hex] || hex || '#fff'); r = [srgb(col.r), srgb(col.g), srgb(col.b), KIND[kind] + flag, KIND[kind]]; cache.set(c, r); return r;
}
class Arr { constructor(T, n) { this.a = new T(n); this.n = 0; } room(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(Math.max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } } cut() { return this.a.slice(0, this.n); } }

export class Solid {
  constructor(size = 4096) { this.P = new Arr(Float32Array, size * 3); this.N = new Arr(Int8Array, size * 4); this.T = new Arr(Uint8Array, size * 4); this.U = new Arr(Float32Array, size * 2); this.I = new Arr(Uint32Array, size * 2); this.n = 0; this.base(); this.shade = 1; }
  // Everything added afterwards stands at this spot, turned by ry.
  base(x = 0, y = 0, z = 0, ry = 0) { this.bx = x; this.by = y; this.bz = z; this.bc = Math.cos(ry); this.bs = Math.sin(ry); this.bry = ry; return this; }
  at(x, z, ry = 0, y = 0) { return this.base(x, y, z, ry); }
  // place relative to the current base, run, and come back
  sub(x, y, z, ry, f) { const { bx, by, bz, bry } = this, [a, b, c] = this.world(x, y, z); this.base(a, b, c, bry + ry); f(this); return this.base(bx, by, bz, bry); }
  world(x, y, z) { return [this.bx + x * this.bc + z * this.bs, this.by + y, this.bz - x * this.bs + z * this.bc]; }
  vert(x, y, z, nx, ny, nz, u, v, L) {
    const { P, N, T, U } = this, c = this.bc, s = this.bs, k = this.shade; P.room(3); N.room(4); T.room(4); U.room(2); const p = P.n, n = N.n; P.a[p] = this.bx + x * c + z * s; P.a[p + 1] = this.by + y; P.a[p + 2] = this.bz - x * s + z * c; P.n += 3;
    N.a[n] = (nx * c + nz * s) * 127; N.a[n + 1] = ny * 127; N.a[n + 2] = (-nx * s + nz * c) * 127; N.n += 4; const t = T.n; T.a[t] = L[0] * k; T.a[t + 1] = L[1] * k; T.a[t + 2] = L[2] * k; T.a[t + 3] = L[3]; T.n += 4; const q = U.n; U.a[q] = u; U.a[q + 1] = v; U.n += 2; return this.n++;
  }
  size(kind) { return SZ[kind]; }
  // Everything added since corner i0 is a wheel of radius r around this axle (along z). steer: it also swivels.
  axle(i0, x, y, z, r, steer = false) { (this.axles ||= []).push([i0, this.n, ...this.world(x, y, z), steer ? -r : r]); return this; }
  tri(a, b, c) { const I = this.I; I.room(3); I.a[I.n] = a; I.a[I.n + 1] = b; I.a[I.n + 2] = c; I.n += 3; }
  // four corners, counter-clockwise seen from outside; uv given in tiles
  face(a, b, c, d, nx, ny, nz, L, u0, v0, u1, v1) { const i = this.vert(...a, nx, ny, nz, u0, v0, L), j = this.vert(...b, nx, ny, nz, u1, v0, L), k = this.vert(...c, nx, ny, nz, u1, v1, L), l = this.vert(...d, nx, ny, nz, u0, v1, L); this.tri(i, j, k); this.tri(i, k, l); return this; }
  // any flat quad; texture runs in metres from corner a
  quad(a, b, c, d, m, off = 0) { const L = look(m), S = SZ[L[4]], e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], w = Math.hypot(...e), h = Math.hypot(...f); let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l); return this.face(a, b, c, d, ...n, L, off, 0, off + w / S[0], h / S[1]); }
  // Box with its underside at y. Fronts with windows repeat a whole number of times, so no window is ever cut.
  box(w, h, d, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) {
    if (rx || rz) return this.geo(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, rx, ry, rz); if (ry) return this.sub(x, y, z, ry, () => this.box(w, h, d, m));
    const L = look(m), S = SZ[L[4]], a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, fit = S[2], uw = fit ? Math.max(1, Math.round(w / S[0])) : w / S[0], ud = fit ? Math.max(1, Math.round(d / S[0])) : d / S[0], vh = fit ? Math.max(1, Math.round(h / S[1])) : h / S[1], o = fit ? 0 : ((x * 1.7 + z * 2.3) % 7) / 7, v = fit ? 0 : y / S[1];
    this.face([a, y, e], [b, y, e], [b, t, e], [a, t, e], 0, 0, 1, L, o, v, o + uw, v + vh); this.face([b, y, c], [a, y, c], [a, t, c], [b, t, c], 0, 0, -1, L, o, v, o + uw, v + vh); this.face([b, y, e], [b, y, c], [b, t, c], [b, t, e], 1, 0, 0, L, o, v, o + ud, v + vh); this.face([a, y, c], [a, y, e], [a, t, e], [a, t, c], -1, 0, 0, L, o, v, o + ud, v + vh);
    this.face([a, t, e], [b, t, e], [b, t, c], [a, t, c], 0, 1, 0, L, a / S[0], -e / S[1], b / S[0], -c / S[1]); if (y > .3) this.face([a, y, c], [b, y, c], [b, y, e], [a, y, e], 0, -1, 0, L, a / S[0], c / S[1], b / S[0], e / S[1]); return this;
  }
  // Four walls, each side its own material, plus a flat roof. Sides: front (+z), back, right (+x), left.
  block(w, h, d, sides, roof, x = 0, y = 0, z = 0) {
    const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2, t = y + h, [F, B, R, Lf] = Array.isArray(sides) ? sides : [sides, sides, sides, sides], go = (p, q, r, s, nx, nz, len, m) => { if (!m) return; const L = look(m), S = SZ[L[4]]; this.face(p, q, r, s, nx, 0, nz, L, 0, 0, S[2] ? Math.max(1, Math.round(len / S[0])) : len / S[0], S[2] ? Math.max(1, Math.round(h / S[1])) : h / S[1]); };
    go([a, y, e], [b, y, e], [b, t, e], [a, t, e], 0, 1, w, F); go([b, y, c], [a, y, c], [a, t, c], [b, t, c], 0, -1, w, B); go([b, y, e], [b, y, c], [b, t, c], [b, t, e], 1, 0, d, R); go([a, y, c], [a, y, e], [a, t, e], [a, t, c], -1, 0, d, Lf);
    if (roof) { const L = look(roof), S = SZ[L[4]]; this.face([a, t, e], [b, t, e], [b, t, c], [a, t, c], 0, 1, 0, L, 0, 0, w / S[0], d / S[1]); } return this;
  }
  cyl(r, h, m, x = 0, y = 0, z = 0, top = r, seg = 12, cap = true) {
    const L = look(m), S = SZ[L[4]], i0 = this.n, sl = (r - top) / h, ln = Math.hypot(1, sl), per = Math.max(1, Math.round(2 * Math.PI * r / S[0])); for (let i = 0; i <= seg; i++) { const a = i / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); this.vert(x + c * r, y, z + s * r, c / ln, sl / ln, s / ln, -i / seg * per, y / S[1], L); this.vert(x + c * top, y + h, z + s * top, c / ln, sl / ln, s / ln, -i / seg * per, (y + h) / S[1], L); }
    for (let i = 0; i < seg; i++) { const a = i0 + i * 2; this.tri(a, a + 1, a + 2); this.tri(a + 1, a + 3, a + 2); } if (cap && top > .01) this.disc(top, m, x, y + h, z, seg); return this;
  }
  disc(r, m, x, y, z, seg = 12) { const L = look(m), S = SZ[L[4]], c = this.vert(x, y, z, 0, 1, 0, x / S[0], -z / S[1], L); let p = 0; for (let i = 0; i <= seg; i++) { const a = -i / seg * Math.PI * 2, q = this.vert(x + Math.cos(a) * r, y, z + Math.sin(a) * r, 0, 1, 0, (x + Math.cos(a) * r) / S[0], -(z + Math.sin(a) * r) / S[1], L); if (i) this.tri(c, p, q); p = q; } return this; }
  // round bar between two points
  tube(a, b, r, m, seg = 6, r2 = r) {
    const L = look(m), S = SZ[L[4]], d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 1e-5) return this; d.divideScalar(l); const u = Math.abs(d.y) > .9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), p = new THREE.Vector3().crossVectors(u, d).normalize(), q = new THREE.Vector3().crossVectors(d, p), i0 = this.n;
    for (let i = 0; i <= seg; i++) { const t = i / seg * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), nx = p.x * c + q.x * s, ny = p.y * c + q.y * s, nz = p.z * c + q.z * s; this.vert(a[0] + nx * r, a[1] + ny * r, a[2] + nz * r, nx, ny, nz, i / seg, 0, L); this.vert(b[0] + nx * r2, b[1] + ny * r2, b[2] + nz * r2, nx, ny, nz, i / seg, l / S[1], L); }
    for (let i = 0; i < seg; i++) { const k = i0 + i * 2; this.tri(k, k + 2, k + 1); this.tri(k + 1, k + 2, k + 3); } return this;
  }
  // square bar between two points, with its own width and height
  beam(a, b, w, h, m) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(); if (l < 1e-5) return this; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), d.normalize()); if (Math.abs(d.y) < .999) { const f = new THREE.Vector3(d.x, d.y, d.z), side = new THREE.Vector3(-f.z, 0, f.x).normalize(), up = new THREE.Vector3().crossVectors(side, f); q.setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, up, side)); }
    return this.geo(new THREE.BoxGeometry(l, h, w).applyQuaternion(q), m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  }
  gable(w, h, d, m, x, y, z, over = .4, ends = null) { // roof, ridge along x, with an overhang
    const a = x - w / 2 - over, b = x + w / 2 + over, e = d / 2 + over, k = h / (d / 2), y0 = y - over * k, T = .12; this.quad([a, y0, z + e], [b, y0, z + e], [b, y + h, z], [a, y + h, z], m); this.quad([b, y0, z - e], [a, y0, z - e], [a, y + h, z], [b, y + h, z], m);
    this.quad([a, y0 - T, z + e], [b, y0 - T, z + e], [b, y0, z + e], [a, y0, z + e], '#6b4a35'); this.quad([b, y0 - T, z - e], [a, y0 - T, z - e], [a, y0, z - e], [b, y0, z - e], '#6b4a35');
    if (ends) for (const s of [-1, 1]) { const X = x + s * w / 2, L = look(ends), S = SZ[L[4]], v = [[X, y, z + s * d / 2 * 1], [X, y, z - s * d / 2 * 1], [X, y + h, z]]; const i = v.map((p, j) => this.vert(...p, s, 0, 0, (j === 2 ? .5 : j) * d / S[0], (j === 2 ? h : 0) / S[1], L)); this.tri(i[0], i[1], i[2]); } return this;
  }
  hip(w, h, d, m, x, y, z, over = .45) { // four-sided roof
    const a = w / 2 + over, b = d / 2 + over, r = Math.max(.01, w / 2 - d / 2), y0 = y - over * h / (d / 2), t = y + h; const L = look(m), S = SZ[L[4]], sl = Math.hypot(b, t - y0);
    const trap = (p, q, u, v, n) => { const l = Math.hypot(...n), nn = n.map((k) => k / l), wd = Math.hypot(q[0] - p[0], q[2] - p[2]), tw = Math.hypot(v[0] - u[0], v[2] - u[2]), i = this.vert(...p, ...nn, 0, 0, L), j = this.vert(...q, ...nn, wd / S[0], 0, L), k = this.vert(...v, ...nn, (wd + tw) / 2 / S[0], sl / S[1], L), o = this.vert(...u, ...nn, (wd - tw) / 2 / S[0], sl / S[1], L); this.tri(i, j, k); if (tw > .02) this.tri(i, k, o); };
    trap([x - a, y0, z + b], [x + a, y0, z + b], [x - r, t, z], [x + r, t, z], [0, b, t - y0]); trap([x + a, y0, z - b], [x - a, y0, z - b], [x + r, t, z], [x - r, t, z], [0, b, -(t - y0)]); trap([x + a, y0, z + b], [x + a, y0, z - b], [x + r, t, z], [x + r, t, z], [t - y0, a - r, 0]); trap([x - a, y0, z - b], [x - a, y0, z + b], [x - r, t, z], [x - r, t, z], [-(t - y0), a - r, 0]);
    for (const [p, q] of [[[-a, b], [a, b]], [[a, b], [a, -b]], [[a, -b], [-a, -b]], [[-a, -b], [-a, b]]]) this.quad([x + p[0], y0 - .14, z + p[1]], [x + q[0], y0 - .14, z + q[1]], [x + q[0], y0, z + q[1]], [x + p[0], y0, z + p[1]], '#5d4231'); return this;
  }
  ball(r, m, x, y, z, sy = 1, seg = 12, cut = 1) { return this.geo(new THREE.SphereGeometry(r, seg, Math.max(6, seg >> 1), 0, Math.PI * 2, 0, Math.PI * cut).scale(1, sy, 1), m, x, y, z); }
  // Any three.js geometry. Smooth ones keep their normals; texture is projected along the main axis.
  geo(g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz))); const p = g.attributes.position.array, n = g.attributes.normal.array, L = look(m), S = SZ[L[4]], i0 = this.n, ix = g.index ? g.index.array : null;
    for (let i = 0; i < p.length; i += 3) { const X = p[i] + x, Y = p[i + 1] + y, Z = p[i + 2] + z, ax = Math.abs(n[i]), ay = Math.abs(n[i + 1]), az = Math.abs(n[i + 2]); const [u, v] = ay > ax && ay > az ? [X, -Z] : ax > az ? [-Z * Math.sign(n[i]), Y] : [X * Math.sign(n[i + 2] || 1), Y]; this.vert(X, Y, Z, n[i], n[i + 1], n[i + 2], u / S[0], v / S[1], L); }
    if (ix) for (let i = 0; i < ix.length; i += 3) this.tri(i0 + ix[i], i0 + ix[i + 1], i0 + ix[i + 2]); else for (let i = 0; i < p.length / 3; i += 3) this.tri(i0 + i, i0 + i + 1, i0 + i + 2); g.dispose(); return this;
  }
  geometry(turn = false) {
    const g = new THREE.BufferGeometry(); if (turn) { const A = new Float32Array(this.n * 4); for (const [a, b, ...w] of this.axles || []) for (let i = a; i < b; i++) A.set(w, i * 4); g.setAttribute('wheelAt', new THREE.BufferAttribute(A, 4)); } g.setAttribute('position', new THREE.BufferAttribute(this.P.cut(), 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N.cut(), 4, true)); g.setAttribute('tint', new THREE.BufferAttribute(this.T.cut(), 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(this.U.cut(), 2)); const I = this.I.cut(); g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? Uint16Array.from(I) : I, 1)); return g;
  }
  mesh(mat, { cast = true, receive = true } = {}) { const m = new THREE.Mesh(this.geometry(), mat); m.geometry.computeBoundingSphere(); m.castShadow = cast; m.receiveShadow = receive; m.matrixAutoUpdate = false; return m; }
  instanced(mat, count, { cast = true, receive = true } = {}) { const turn = !!mat.defines && 'K_WHEEL' in mat.defines, m = new THREE.InstancedMesh(this.geometry(turn), mat, count); if (turn) { const r = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2); r.setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('rolled', r); m.userData.was = new Float32Array(count * 3); } m.castShadow = cast; m.receiveShadow = receive; m.frustumCulled = false; m.count = 0; return m; }
}

// Call after the places have been set: how far has each machine come since the last picture, forwards or backwards, and how tight is its bend.
// base: distance between the axles, in the same unit as the geometry. A jump means another machine has taken this place in the list.
export function rollWheels(m, n = m.count, base = 2.7) {
  const A = m.instanceMatrix.array, W = m.userData.was, R = m.geometry.attributes.rolled, r = R.array; for (let i = 0; i < n; i++) {
    const q = i * 16, l = Math.hypot(A[q], A[q + 2]) || 1, fx = A[q] / l, fz = A[q + 2] / l, x = A[q + 12], z = A[q + 14], ry = Math.atan2(-fz, fx), d = (x - W[i * 3]) * fx + (z - W[i * 3 + 1]) * fz, t = Math.atan2(Math.sin(ry - W[i * 3 + 2]), Math.cos(ry - W[i * 3 + 2])); W[i * 3] = x; W[i * 3 + 1] = z; W[i * 3 + 2] = ry; if (Math.abs(d) > 3) { r[i * 2 + 1] = 0; continue; }
    r[i * 2] = (r[i * 2] + d) % 5000; if (Math.abs(d) > .002) r[i * 2 + 1] += (Math.max(-.6, Math.min(.6, Math.atan(base * t / d))) - r[i * 2 + 1]) * Math.min(1, Math.abs(d) * 1.5); } R.needsUpdate = true;
}
