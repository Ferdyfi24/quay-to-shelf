// Railways of the district. The commuter line and the freight branch follow the real track to Tanjung Priok station and on into
// the terminal; at one fifth of the distances they are nudged to the edge of the road they run beside. The light rail stands on
// its columns above Boulevard Raya, exactly where it does. Trains keep a timetable, so everything about them follows from the time.
import { edges, nodes, Line, cell, occ, isWater } from './net.js';

const hyp = Math.hypot, along = (i, s0, s1, o, step = 6) => { const e = edges[i], n = Math.max(1, Math.round(Math.abs(s1 - s0) / step)), P = []; for (let k = 0; k <= n; k++) { const s = s0 + (s1 - s0) * k / n, q = e.at(s, typeof o === 'function' ? o(s) : o); P.push([q.x, q.z]); } return P; };
// even steps, corners rounded
export function smooth(P, passes, step = 4) { const L = new Line(P), n = Math.max(2, Math.round(L.length / step)), q = {}; let O = []; for (let i = 0; i <= n; i++) { L.at(L.length * i / n, q); O.push([q.x, q.z]); } for (let k = 0; k < passes; k++) O = O.map((p, i) => (!i || i === O.length - 1 ? p : [(O[i - 1][0] + p[0] * 2 + O[i + 1][0]) / 4, (O[i - 1][1] + p[1] * 2 + O[i + 1][1]) / 4])); return O; }
const priok = edges.find((e) => e.c === 2 && e.L > 700 && Math.abs(e.at(400).x + 400) < 90), R = priok.i, F = priok.full, by = (name, n) => edges.filter((e) => e.i === n)[0];

// o < 0 is the south side of R. E. Martadinata
export const COMMUTER = new Line(smooth([[-900, -176], [-800, -200], [-752, -214], [-716, -226.5], [-690, -233], [-664, -241], ...along(R, 598, 150, -(F + 10.2)), ...along(R, 144, 64, -(F + 9.6))], 8));
export const FREIGHT = new Line(smooth([[-900, -180.6], [-800, -204.6], [-752, -218.6], [-717, -231], [-691, -237.4], [-666, -245.2], ...along(R, 598, 176, -(F + 5.8)), ...along(R, 164, 150, (s) => -(F + 5.8) + (164 - s) * .5), ...along(R, 128, 118, (s) => (124 - s) * 1.7), ...along(R, 92, 40, F + 4.8), ...along(edges.find((e) => e.a === nodes[15] && e.b === nodes[51] || e.b === nodes[15] && e.a === nodes[51]).i, 178, 40, F + 4.8), [44, -570.4], [71, -571], [110, -571], [152, -571], [172, -573.5], [182, -583], [184.6, -598], [185, -612], [183, -627], [174, -636.5], [158, -638.4], [84, -638.4]], 7));
export const PORT_END = FREIGHT.length - 6;
// Half the ground a track needs: ballast, ditch and fence.
const HALF = 3.4; export const TRACKS = [COMMUTER, FREIGHT];
export const railNear = (x, z, r = 4) => TRACKS.some((L) => { if (x < -910 || z < -650 || z > -160) return false; for (const [a, b] of L.P) if (Math.abs(a - x) < r + 3 && Math.abs(b - z) < r + 3 && L.near(x, z).d < r) return true; return false; });
export function reserve(L, half, v = 3) { const q = {}; for (let s = 0; s < L.length; s += 1.4) { L.at(s, q); const c = Math.cos(q.ry), n = Math.sin(q.ry); for (let o = -half; o <= half; o += 1.4) { const k = cell(q.x + n * o, q.z + c * o); if (k >= 0 && (occ[k] === 0 || occ[k] === 4)) occ[k] = v; } } }
export const SHED = [COMMUTER.length - 82, COMMUTER.length - 2];                                                  // the covered platforms of Tanjung Priok station
const part = (L, a, b) => new Line(L.P.filter((p, i) => L.S[i] > a - 3 && L.S[i] < b + 3));
export function reserveRails() { for (const L of TRACKS) reserve(L, HALF); reserve(part(COMMUTER, ...SHED), 6.4); reserve(part(COMMUTER, JIS.s - 26, JIS.s + 26), 5.6); }

// ---- where the track crosses a street ---------------------------------------------------------------------
// s: distance along the street, r: half the closed stretch, at: distance along each track that crosses here
export const CROSSINGS = [];
for (const [ti, L] of TRACKS.entries()) { let was = null; for (let s = 0; s < L.length; s += 1) { const q = L.at(s), hit = edges.find((e) => !e.port && Math.abs(e.P[0][0] - q.x) < 800 && e.locate(q.x, q.z).d < 1.2 && e.locate(q.x, q.z).s > 4 && e.locate(q.x, q.z).s < e.L - 4); if (hit && hit !== was) { const l = hit.locate(q.x, q.z); let c = CROSSINGS.find((o) => o.e === hit && Math.abs(o.s - l.s) < 12); if (!c) { c = { e: hit, s: l.s, x: q.x, z: q.z, at: [], ss: [] }; CROSSINGS.push(c); } c.at.push([ti, s]); c.ss.push(l.s); } if (hit) was = hit; else if (was && edges.every((e) => e !== was || e.locate(q.x, q.z).d > e.full)) was = null; } }
// How much of the street the tracks take up, and which stretch of each track lies in the street. s and r come out of that; tracks cross at a slant.
for (const c of CROSSINGS) {
  const { e } = c; let lo = 1e9, hi = -1e9; const over = (L, s) => { if (s < 0 || s > L.length) return false; const p = L.at(s, {}), l = e.locate(p.x, p.z); if (l.d > e.W + 1.7 || l.s < 1 || l.s > e.L - 1) return false; lo = Math.min(lo, l.s); hi = Math.max(hi, l.s); return true; };
  c.at = c.at.map(([ti, s0]) => { const L = TRACKS[ti]; let a = s0, b = s0; over(L, s0); while (over(L, a - .5)) a -= .5; while (over(L, b + .5)) b += .5; return [ti, a, b]; }); c.s = (lo + hi) / 2; c.r = (hi - lo) / 2 + 1; const q = e.at(c.s), t = TRACKS[c.at[0][0]].at((c.at[0][1] + c.at[0][2]) / 2, {}); c.x = q.x; c.z = q.z; c.skew = Math.max(.3, Math.abs(q.dx * -Math.sin(t.ry) - q.dz * Math.cos(t.ry))); (e.xings ??= []).push(c);
}

// ---- light rail ---------------------------------------------------------------------------------------------
export const HIGH = 14.6;                                                   // top of the light-rail deck
const E = (i) => edges[i], rev = (i, o = 0) => along(i, E(i).L - 2, 2, o, 5), fwd = (i, o = 0) => along(i, 2, E(i).L - 2, o, 5);
export const LRT = new Line(smooth([[537.5, 532], [537.5, 510], [537.6, 480], [537.6, 462], [533, 447], [521, 441], ...along(63, 98, 12, 0, 5), ...rev(55), ...fwd(56), ...fwd(148), ...rev(84), ...rev(19), ...rev(17), [27, 1100], [23, 1150], [22, 1230]], 5));
const stopAt = (x, z) => LRT.near(x, z).s;
export const HALTS = [['Pegangsaan Dua', 537.6, 497], ['Boulevard Utara', 366, 524], ['Boulevard Selatan', 218, 762], ['Pulomas', 75.5, 936]].map(([name, x, z]) => { const s = stopAt(x, z), q = LRT.at(s); return { name, s, x: q.x, z: q.z, ry: q.ry }; });
export const lrtNear = (x, z, r = 6) => { if (x < 8 || x > 560 || z < 415) return false; for (const [a, b] of LRT.P) if (Math.abs(a - x) < r + 3 && Math.abs(b - z) < r + 3) return LRT.near(x, z).d < r; return false; };

// ---- timetables ---------------------------------------------------------------------------------------------
// A run is a list of [time, distance] with soft starts and stops; at(t) gives the distance and the speed.
export class Run {
  constructor(stops, v, a, wait) { this.K = [{ t: 0, s: stops[0] }]; let t = wait; stops.slice(1).forEach((s, i) => { const from = stops[i], d = Math.abs(s - from), vv = Math.min(v, Math.sqrt(d * a)), T = d / vv + vv / a; this.K.push({ t, s: from, to: s, T, v: vv, a }); t += T; this.K.push({ t, s }); t += Array.isArray(wait) ? wait[i] : wait; }); this.T = t; }
  at(t) { t = ((t % this.T) + this.T) % this.T; let k = this.K[0]; for (const q of this.K) if (q.t <= t) k = q; if (!k.T) return { s: k.s, v: 0 }; const u = Math.min(k.T, t - k.t), { v, a, T } = k, ta = v / a, D = Math.abs(k.to - k.s), dir = Math.sign(k.to - k.s), d = u < ta ? a * u * u / 2 : u < T - ta ? v * ta / 2 + v * (u - ta) : D - a * (T - u) ** 2 / 2; return { s: k.s + dir * d, v: dir * (u < ta ? a * u : u < T - ta ? v : a * (T - u)) }; }
}
// cars: length and gap; the front is at s, the rest follows. Freight pushes back out the way it came in.
const jis = COMMUTER.near(-634, -262).s, end = COMMUTER.length - 3; export const JIS = { s: jis, ...COMMUTER.at(jis) };
export const TRAINS = [
  { id: 'krl', line: COMMUTER, run: new Run([-10, jis + 40, end, jis + 40, -10], 19, 1.6, 11), car: 17, gap: .7, n: 5, t0: 8 },
  { id: 'box', line: FREIGHT, run: new Run([-10, PORT_END, -10], 11.5, .9, 30), car: 13.6, gap: .8, n: 7, t0: -58 },
];
export const LRTS = [0, 1].map((i) => ({ id: 'lrt' + i, line: LRT, run: new Run([...HALTS.map((h) => h.s + 17), LRT.length + 40, ...HALTS.slice().reverse().map((h) => h.s + 17)], 15, 1.3, 9), car: 16.4, gap: .5, n: 2, t0: 0, side: i ? 1 : -1 })); LRTS[1].t0 = LRTS[1].run.T / 2;
export const lengthOf = (T) => T.n * T.car + (T.n - 1) * T.gap;
// Where the middle of every car is, for drawing and for bumping into. t: seconds
export function carsOf(T, t, out = []) { const p = T.run.at(t + T.t0); out.length = 0; for (let i = 0; i < T.n; i++) { const s = p.s - T.car / 2 - i * (T.car + T.gap); if (s < -2 || s > T.line.length + 30) continue; const a = T.line.at(s + T.car * .36), ax = a.x, az = a.z, b = T.line.at(s - T.car * .36), x = (ax + b.x) / 2, z = (az + b.z) / 2; out.push({ i, x, z, ry: Math.atan2(-(az - b.z), ax - b.x), v: p.v, s }); } return out; }
// Barriers close nine seconds ahead of a train and open once its last car is clear.
export const LEAD = 9;
export function closed(c, t) { for (const [ti, from, to] of c.at) { const T = TRAINS.find((k) => k.line === TRACKS[ti]), L = lengthOf(T); for (const d of [0, 3, 6, LEAD]) { const p = T.run.at(t + T.t0 + d), a = p.s - L - 3, b = p.s + 3; if (b > from && a < to) return true; } } return false; }
