// The street network: centre lines from the real map, widths by class, junction shapes, lanes and routes.
// Units are metres in the game, one fifth of real distances. x is east, z is south. Traffic keeps left.
import { NODES, EDGES, NAMES, BOX, LAND } from './data.js';

export { BOX, NAMES };
// half median, carriageway, pavement, lanes each way
export const CLS = { 2: { m: 2.7, c: 10.2, s: 3.2, n: 3 }, 3: { m: 1.3, c: 7, s: 2.8, n: 2 }, 4: { m: 1.3, c: 7, s: 2.8, n: 2 }, 5: { m: 0, c: 4, s: 1.7, n: 1 } };
const STEP = 5, hyp = Math.hypot;
export const nodes = NODES.map(([x, z], i) => ({ i, x, z, arms: [] }));
// the roads inside the container terminal are not public streets, so they are added by hand
const EXTRA_N = [[212, -676], [212, -742], [330, -742], [330, -676], [110, -742], [110, -676]], EXTRA_E = [[-1, 0, [[211, -606], [212, -640]]], [0, 1], [1, 2], [2, 3], [3, 0], [1, 4], [4, 5], [5, 0]];
const near = (x, z) => nodes.reduce((a, n) => (hyp(n.x - x, n.z - z) < hyp(a.x - x, a.z - z) ? n : a)); const gate = near(211, -600), base = nodes.length; EXTRA_N.forEach(([x, z]) => nodes.push({ i: nodes.length, x, z, arms: [], port: true }));

function resample(P) { // even steps, so offsets and textures stay smooth
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = S.at(-1), n = Math.max(2, Math.round(L / STEP)), out = []; let j = 0; for (let i = 0; i <= n; i++) { const s = L * i / n; while (j < P.length - 2 && S[j + 1] < s) j++; const t = (s - S[j]) / Math.max(1e-6, S[j + 1] - S[j]); out.push([P[j][0] + (P[j + 1][0] - P[j][0]) * t, P[j][1] + (P[j + 1][1] - P[j][1]) * t]); }
  for (let k = 0; k < 2; k++) for (let i = 1; i < out.length - 1; i++) { out[i] = [(out[i - 1][0] + out[i][0] * 2 + out[i + 1][0]) / 4, (out[i - 1][1] + out[i][1] * 2 + out[i + 1][1]) / 4]; } return out;
}
export class Edge {
  constructor(i, a, b, c, name, P) {
    this.i = i; this.a = a; this.b = b; this.c = c; this.name = name; Object.assign(this, CLS[c]); this.W = this.m + this.c; this.c = c; this.cw = CLS[c].c; this.W = this.m + this.cw; this.full = this.W + this.s; this.P = resample(P); this.S = [0]; for (let k = 1; k < this.P.length; k++) this.S.push(this.S[k - 1] + hyp(this.P[k][0] - this.P[k - 1][0], this.P[k][1] - this.P[k - 1][1])); this.L = this.S.at(-1); this.ta = this.tb = 0; this.gaps = []; this.cuts = [];
    this.T = this.P.map((p, k) => { const u = this.P[Math.max(0, k - 1)], v = this.P[Math.min(this.P.length - 1, k + 1)], l = hyp(v[0] - u[0], v[1] - u[1]) || 1; return [(v[0] - u[0]) / l, (v[1] - u[1]) / l]; });
  }
  at(s, o = 0, q = {}) { s = Math.max(0, Math.min(this.L, s)); let k = Math.min(this.P.length - 2, Math.floor(s / this.L * (this.P.length - 1))); while (k > 0 && this.S[k] > s) k--; while (k < this.P.length - 2 && this.S[k + 1] < s) k++; const t = (s - this.S[k]) / (this.S[k + 1] - this.S[k] || 1), A = this.P[k], B = this.P[k + 1], ta = this.T[k], tb = this.T[k + 1]; let dx = ta[0] + (tb[0] - ta[0]) * t, dz = ta[1] + (tb[1] - ta[1]) * t; const l = hyp(dx, dz) || 1; dx /= l; dz /= l; q.dx = dx; q.dz = dz; q.x = A[0] + (B[0] - A[0]) * t - dz * o; q.z = A[1] + (B[1] - A[1]) * t + dx * o; return q; }
  // distance along the line of the point closest to (x, z), and how far off it is (right side positive)
  locate(x, z) { let best = 1e9, s = 0, o = 0; for (let k = 0; k < this.P.length - 1; k++) { const [ax, az] = this.P[k], [bx, bz] = this.P[k + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), px = ax + dx * t, pz = az + dz * t, d = hyp(x - px, z - pz); if (d < best) { best = d; s = this.S[k] + Math.sqrt(L) * t; o = ((x - px) * -dz + (z - pz) * dx) >= 0 ? d : -d; } } return { s, o, d: best }; }
  other(n) { return n === this.a ? this.b : this.a; }
  lane(k = 0) { return this.m + this.cw * (this.n - k - .5) / this.n; }                                 // offset of a lane centre, 0 is the kerb lane
}
export const edges = []; const add = (a, b, c, name, P) => { const e = new Edge(edges.length, a, b, c, name, P); if (e.L < 9) return e; edges.push(e); a.arms.push(e); b.arms.push(e); return e; };
for (const [a, b, c, n, mid] of EDGES) { const P = [[nodes[a].x, nodes[a].z]]; for (let i = 0; i < mid.length; i += 2) P.push([mid[i], mid[i + 1]]); P.push([nodes[b].x, nodes[b].z]); add(nodes[a], nodes[b], c, NAMES[n], P); }
for (const [a, b, mid = []] of EXTRA_E) { const A = a < 0 ? gate : nodes[base + a], B = nodes[base + b]; const e = add(A, B, a < 0 ? 4 : 5, 'Terminal Peti Kemas', [[A.x, A.z], ...mid, [B.x, B.z]]); e.port = true; }

// ---- junctions ------------------------------------------------------------------------------------
// Where two kerbs cross decides how far each street is cut back and where the corner curve goes.
for (const n of nodes) {
  const A = n.A = n.arms.map((e) => { const fw = e.a === n, q = e.at(fw ? Math.min(11, e.L * .4) : e.L - Math.min(11, e.L * .4)), l = hyp(q.x - n.x, q.z - n.z) || 1, dx = (q.x - n.x) / l, dz = (q.z - n.z) / l; return { e, fw, dx, dz, ang: Math.atan2(dz, dx), t: 0 }; }).sort((p, q) => p.ang - q.ang); if (A.length < 2) { n.end = true; continue; }
  n.big = Math.min(...A.map((a) => a.e.c)); n.signal = A.length > 2 && A.filter((a) => a.e.c <= 4).length > 1 && !n.port;
  A.forEach((a, i) => { const b = A[(i + 1) % A.length]; let f = b.ang - a.ang; if (f <= 0) f += Math.PI * 2; const r = Math.min(a.e.c, b.e.c) < 5 ? 7 : 4.5; a.f = f; if (f < Math.PI * .97) { const sn = Math.sin(f), ta = (b.e.W + a.e.W * Math.cos(f)) / sn, tb = (a.e.W + b.e.W * Math.cos(f)) / sn; a.t = Math.max(a.t, ta + r); b.t = Math.max(b.t, tb + r); a.ctl = [n.x + a.dx * ta - a.dz * a.e.W, n.z + a.dz * ta + a.dx * a.e.W]; } else { a.t = Math.max(a.t, 1.5); b.t = Math.max(b.t, 1.5); a.ctl = null; } });
  for (const a of A) { a.t = Math.min(a.t, 44, a.e.L * .46); if (a.fw) a.e.ta = a.t; else a.e.tb = a.t; }
}
// Finished outline of a junction: kerb corners and, for each corner, the pavement that wraps round it.
export function outline(n) {
  if (n.out) return n.out; const A = n.A, ends = A.map((a) => { const s = a.fw ? a.e.ta : a.e.L - a.e.tb, q = a.e.at(s), sg = a.fw ? 1 : -1, nx = -q.dz * sg, nz = q.dx * sg; return { x: q.x, z: q.z, nx, nz, dx: q.dx * sg, dz: q.dz * sg }; }), ring = [], corners = [];
  A.forEach((a, i) => {
    const j = (i + 1) % A.length, b = A[j], p = ends[i], q = ends[j], P0 = [p.x + p.nx * a.e.W, p.z + p.nz * a.e.W], P1 = [q.x - q.nx * b.e.W, q.z - q.nz * b.e.W]; let C = a.ctl; if (C) { const u = hyp(C[0] - n.x, C[1] - n.z); if (u > 70) C = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2]; } else C = [(P0[0] + P1[0]) / 2, (P0[1] + P1[1]) / 2];
    ring.push([p.x - p.nx * a.e.W, p.z - p.nz * a.e.W]); const pts = [], m = 8; for (let k = 0; k <= m; k++) { const t = k / m, u = 1 - t, x = u * u * P0[0] + 2 * u * t * C[0] + t * t * P1[0], z = u * u * P0[1] + 2 * u * t * C[1] + t * t * P1[1]; let tx = 2 * u * (C[0] - P0[0]) + 2 * t * (P1[0] - C[0]), tz = 2 * u * (C[1] - P0[1]) + 2 * t * (P1[1] - C[1]); const l = hyp(tx, tz) || 1; tx /= l; tz /= l; const w = a.e.s * u + b.e.s * t; let ox = tz, oz = -tx; if (ox * (x - n.x) + oz * (z - n.z) < 0) { ox = -ox; oz = -oz; } pts.push([x, z, ox, oz, w]); ring.push([x, z]); }
    corners.push({ pts, a: a.e, b: b.e });
  }); return n.out = { ring, corners, ends };
}

// ---- land, streets and other occupied ground as one coarse picture ---------------------------------
export const CELL = 2; const GW = Math.ceil((BOX[2] - BOX[0] + 160) / CELL), GH = Math.ceil((BOX[3] - BOX[1] + 160) / CELL), GX = BOX[0] - 80, GZ = BOX[1] - 80;
export const occ = new Uint8Array(GW * GH);                               // 0 free land, 1 water, 2 street, 3 built, 4 kept clear
export const cell = (x, z) => { const i = Math.floor((x - GX) / CELL), j = Math.floor((z - GZ) / CELL); return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i; };
{ // even-odd fill of the land outline, row by row
  occ.fill(1); for (const poly of LAND) for (let j = 0; j < GH; j++) { const z = GZ + (j + .5) * CELL, X = []; for (const r of poly) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) { const z0 = r[b + 1], z1 = r[a + 1]; if ((z0 > z) !== (z1 > z)) X.push(r[b] + (z - z0) / (z1 - z0) * (r[a] - r[b])); } X.sort((p, q) => p - q); for (let k = 0; k + 1 < X.length; k += 2) { const i0 = Math.max(0, Math.ceil((X[k] - GX) / CELL - .5)), i1 = Math.min(GW - 1, Math.floor((X[k + 1] - GX) / CELL - .5)); for (let i = i0; i <= i1; i++) occ[j * GW + i] = 0; } }
}
export const wet = occ.slice(); export const isWater = (x, z) => { const c = cell(x, z); return c < 0 || wet[c] === 1; };
export function stamp(x, z, r, v) { const R = Math.ceil(r / CELL), ci = Math.floor((x - GX) / CELL), cj = Math.floor((z - GZ) / CELL); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const a = ci + i, b = cj + j; if (hyp(GX + (a + .5) * CELL - x, GZ + (b + .5) * CELL - z) > r) continue; if (a >= 0 && b >= 0 && a < GW && b < GH) { const c = b * GW + a; if (occ[c] !== 1 || v === 3) occ[c] = v; } } }
for (const e of edges) for (let s = 0; s <= e.L; s += 2) { const q = e.at(s); stamp(q.x, q.z, e.full - 1.1, 2); }
for (const n of nodes) if (!n.end) for (const c of outline(n).corners) for (const [x, z, ox, oz, w] of c.pts) stamp(x + ox * w * .4, z + oz * w * .4, Math.max(1.5, w * .55), 2);
// Is this turned rectangle free? pad keeps neighbours apart.
export function free(x, z, w, d, ry, pad = 0, ok = 0) { const c = Math.cos(ry), s = Math.sin(ry), a = w / 2 + pad, b = d / 2 + pad, nx = Math.max(2, Math.ceil(2 * a / 1.9)), nz = Math.max(2, Math.ceil(2 * b / 1.9)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = -a + 2 * a * i / nx, v = -b + 2 * b * j / nz, k = cell(x + u * c + v * s, z - u * s + v * c); if (k < 0 || (occ[k] !== 0 && occ[k] !== ok)) return false; } return true; }
export function fill(x, z, w, d, ry, v = 3) { const c = Math.cos(ry), s = Math.sin(ry), nx = Math.ceil(w / 1.4), nz = Math.ceil(d / 1.4); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) { const u = -w / 2 + w * i / nx, q = -d / 2 + d * j / nz, k = cell(x + u * c + q * s, z - u * s + q * c); if (k >= 0) occ[k] = v; } }

// ---- finding streets and routes --------------------------------------------------------------------
const HASH = 50, buckets = new Map(), bk = (x, z) => Math.floor(x / HASH) * 4096 + Math.floor(z / HASH); for (const e of edges) { const seen = new Set(); for (const [x, z] of e.P) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = bk(x + i * HASH * .5, z + j * HASH * .5); if (!seen.has(k)) { seen.add(k); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(e); } } }
export const around = (x, z) => buckets.get(bk(x, z)) || [];
export function nearest(x, z, list) { let best = null; for (const e of list || (around(x, z).length ? around(x, z) : edges)) { const l = e.locate(x, z); if (!best || l.d < best.d) best = { e, ...l }; } return best; }
// Is this spot asphalt? Used for grip and for keeping traffic honest.
export function paved(x, z) { for (const e of around(x, z)) { const l = e.locate(x, z); if (l.d <= e.W + .3 && l.d >= e.m - .3) return true; if (l.d < e.m && e.gaps.some(([a, b]) => l.s > a && l.s < b)) return true; if (l.d <= e.W + e.s + .5 && e.cuts.some(([a, b, sd]) => l.s > a && l.s < b && Math.sign(l.o) === sd)) return true; for (const n of [e.a, e.b]) if (!n.end && hyp(x - n.x, z - n.z) < Math.max(...n.A.map((a) => a.t)) * .8) return true; } return false; }

// Cheapest way for a vehicle that keeps left and does not turn on the spot unless it has to. States are streets with a direction.
// A: { e, s }, dir: which way it faces along that street (0 = either). Returns the cost of reaching the far end of every street, and where from.
const far = (e, d) => (d > 0 ? e.b : e.a), turnCost = (e, d, f, g) => { const p = d > 0 ? e.at(e.L) : e.at(0), q = g > 0 ? f.at(0) : f.at(f.L), c = (p.dx * q.dx + p.dz * q.dz) * d * g, s = (p.dx * q.dz - p.dz * q.dx) * d * g; return c > .7 ? 3 : s > 0 ? 16 : 8; };
export function spread(A, dir = 0) {
  const n = edges.length * 2, D = new Float64Array(n).fill(1e9), F = new Int32Array(n).fill(-1), done = new Uint8Array(n), id = (e, d) => e.i * 2 + (d > 0 ? 1 : 0); for (const d of [1, -1]) D[id(A.e, d)] = (d > 0 ? A.e.L - A.s : A.s) + (dir && d !== dir ? 420 : 0);
  for (;;) { let u = -1, m = 1e9; for (let i = 0; i < n; i++) if (!done[i] && D[i] < m) { m = D[i]; u = i; } if (u < 0) break; done[u] = 1; const e = edges[u >> 1], d = u & 1 ? 1 : -1, v = far(e, d); for (const f of v.arms) { if (f === e && v.arms.length > 1) continue; const g = f.a === v ? 1 : -1, c = m + f.L * (f.c === 5 ? 1.15 : 1) + (f === e ? 60 : turnCost(e, d, f, g)), k = id(f, g); if (c < D[k]) { D[k] = c; F[k] = u; } } }
  return { A, dir, D, F };
}
const reach = (S, B) => { let best = { c: 1e9 }; const { A, dir, D, F } = S; for (const d of [1, -1]) { const near = B.side ? (d === -B.side ? 0 : 34) : 0; if (B.e === A.e && (B.s - A.s) * d > 14) { const c = Math.abs(B.s - A.s) + near + (dir && d !== dir ? 420 : 0); if (c < best.c) best = { c, d, direct: true }; } const k = B.e.i * 2 + (d > 0 ? 1 : 0); if (F[k] >= 0) { const c = D[k] - B.e.L * (B.e.c === 5 ? 1.15 : 1) + (d > 0 ? B.s : B.e.L - B.s) + near; if (c < best.c) best = { c, d, k }; } } return best; };
export const cost = (S, B) => reach(S, B).c;
// legs: [{ e, from, to }], distances along each street in the order they are driven
export function route(A, B, dir = 0, S = spread(A, dir)) {
  const r = reach(S, B); if (r.c > 1e8) return null; if (r.direct) return { legs: [{ e: A.e, from: A.s, to: B.s }], len: Math.abs(A.s - B.s) };
  const legs = []; let k = r.k, first = true; while (k >= 0) { const e = edges[k >> 1], d = k & 1 ? 1 : -1, from = d > 0 ? 0 : e.L, to = first ? B.s : d > 0 ? e.L : 0; first = false; const p = S.F[k]; legs.unshift({ e, from: p < 0 ? A.s : from, to }); k = p; } return { legs, len: legs.reduce((a, l) => a + Math.abs(l.to - l.from), 0) };
}
export const KM = .005 / 1;                                               // one game metre stands for five real ones

// ---- a line you can drive ----------------------------------------------------------------------------
export class Line {
  constructor(pts) { const P = this.P = []; for (const p of pts) if (!P.length || hyp(p[0] - P.at(-1)[0], p[1] - P.at(-1)[1]) > .25) P.push(p); this.S = [0]; for (let i = 1; i < P.length; i++) this.S.push(this.S[i - 1] + hyp(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); this.length = this.S.at(-1); }
  at(s, q = {}) { const { P, S } = this; s = Math.max(0, Math.min(this.length, s)); let a = 0, b = P.length - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } const t = (s - S[a]) / (S[b] - S[a] || 1); q.x = P[a][0] + (P[b][0] - P[a][0]) * t; q.z = P[a][1] + (P[b][1] - P[a][1]) * t; q.ry = Math.atan2(-(P[b][1] - P[a][1]), P[b][0] - P[a][0]); return q; }
  near(x, z, from = 0, span = 1e9) { let best = 1e9, s = from; for (let i = 0; i < this.P.length - 1; i++) { if (this.S[i + 1] < from - 4 || this.S[i] > from + span) continue; const [ax, az] = this.P[i], [bx, bz] = this.P[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L)), d = hyp(ax + dx * t - x, az + dz * t - z); if (d < best) { best = d; s = this.S[i] + Math.sqrt(L) * t; } } return { s, d: best }; }
}
export function bezier(p, d, q, e, k = .42, n = 10) { const l = hyp(q[0] - p[0], q[1] - p[1]) * k, a = [p[0] + d[0] * l, p[1] + d[1] * l], b = [q[0] - e[0] * l, q[1] - e[1] * l], out = []; for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t; out.push([u * u * u * p[0] + 3 * u * u * t * a[0] + 3 * u * t * t * b[0] + t * t * t * q[0], u * u * u * p[1] + 3 * u * u * t * a[1] + 3 * u * t * t * b[1] + t * t * t * q[1]]); } return out; }
// A tour through several points, never turning round between them. end is a site with a bay.
export function chain(A, points, end) { let legs = [], at = A, dir = 0; for (const B of [...points, end]) { const r = route(at, B, dir); if (!r) return null; r.legs.forEach((l, i) => { const p = legs.at(-1); if (!i && p && p.e === l.e && (l.to - l.from) * (p.to - p.from) > 0) p.to = l.to; else legs.push({ ...l }); }); const l = legs.at(-1); dir = l.to >= l.from ? 1 : -1; at = B; } return legs; }
// Into a bay beside the street: from the near lane, or across the median from the far side.
export function approach(o, dir) {
  const { e, s, side, off, bay } = o, near = dir === -side, from = -dir * e.lane(near ? 0 : e.n - 1), shift = Math.abs(side * off - from), run = near ? Math.max(14, shift * 1.9) : Math.max(20, shift * 1.3), s1 = s - dir * (bay.l / 2 + 2), s0 = Math.max(Math.min(e.ta + 2, s1), Math.min(Math.max(e.L - e.tb - 2, s1), s1 - dir * run)), p = e.at(s0, from), q = e.at(s1, side * off), u = [p.dx * dir, p.dz * dir], v = [q.dx * dir, q.dz * dir];
  return { s0, from, pts: [[p.x, p.z], ...bezier([p.x, p.z], u, [q.x, q.z], v, near ? .5 : .62, 16), [q.x, q.z], [bay.x, bay.z], [bay.x + v[0] * .8, bay.z + v[1] * .8]], p: [p.x, p.z], u };
}
// Follows the legs in the left lane with smooth turns: from where the truck stands (start) to a site (o) or just to the end.
export function lineFor(legs, start, o) {
  const pts = []; let last = null; if (start) { last = { p: [start.x, start.z], d: [Math.cos(start.ry), -Math.sin(start.ry)] }; pts.push(last.p); }
  legs.forEach((g, i) => {
    const { e } = g, dir = g.to >= g.from ? 1 : -1, end = i === legs.length - 1, nx = legs[i + 1]; let a = g.from, b = g.to, la = 0, lb = 0, ap = null;
    if (nx) { const p = e.at(dir > 0 ? e.L : 0), d2 = nx.to >= nx.from ? 1 : -1, q = nx.e.at(d2 > 0 ? 0 : nx.e.L), t = (p.dx * q.dz - p.dz * q.dx) * dir * d2, c = (p.dx * q.dx + p.dz * q.dz) * dir * d2; if (c < .7 && t > 0 || nx.e === e) lb = e.n - 1; } if (end && o) { ap = approach(o, dir); b = ap.s0; if (dir !== -o.side) lb = e.n - 1; }
    if (i > 0) a = dir > 0 ? Math.max(a, e.ta) : Math.min(a, e.L - e.tb); else if (start) { const n = e.locate(start.x, start.z), off = Math.abs(n.o + dir * e.lane(0)); a += dir * Math.max(9, off * 1.7); } if (nx) b = dir > 0 ? Math.min(b, e.L - e.tb) : Math.max(b, e.ta);
    const span = (b - a) * dir; if (span > 1) { const n = Math.max(1, Math.round(span / 4)), oa = e.lane(la), ob = e.lane(lb); for (let k = 0; k <= n; k++) { let t = Math.min(1, Math.max(0, (k / n - .15) / .7)); t = t * t * (3 - 2 * t); const q = e.at(a + (b - a) * k / n, -dir * (oa + (ob - oa) * t)), p = [q.x, q.z], d = [q.dx * dir, q.dz * dir]; if (!k && last) pts.push(...bezier(last.p, last.d, p, d, .46, 12)); pts.push(p); last = { p, d }; } }
    if (ap) { if (last && span <= 1) pts.push(...bezier(last.p, last.d, ap.p, ap.u, .46, 8)); pts.push(...ap.pts); }
  }); return new Line(pts);
}
