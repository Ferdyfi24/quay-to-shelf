// Streets from the real network: lanes, kerbs, pavements, medians, junctions, paint.
// Built as strips along the centre line, cut into pieces so only what is near gets drawn.
import * as THREE from '../vendor/three.js';
import { look } from '../gfx/solid.js';
import { KIND } from '../gfx/surface.js';
import { edges, nodes, outline } from './net.js';

export const KERB = .16; const hyp = Math.hypot;
const LANE = 'lane:#4a4b4d', PAVE = 'paving:#a39d92', KB = 'kerb:#fff', RAMP = 'concrete:#a8a399', GRASS = 'grass:#fff', HEDGE = 'hedge:#fff', WHITE = 'mark:#dedbd0', YELLOW = 'mark:#d9a21b';

// Frames along a street: position, right-hand direction, distance. Extra stops keep cuts and gaps sharp.
function frames(e, a, b, stops = []) { const n = Math.max(1, Math.ceil((b - a) / 5)), S = []; for (let i = 0; i <= n; i++) S.push(a + (b - a) * i / n); for (const s of stops) if (s > a + .05 && s < b - .05) S.push(s); S.sort((p, q) => p - q); const F = []; for (const s of S) { if (F.length && s - F.at(-1).s < .05) continue; const q = e.at(s); F.push({ s, x: q.x, z: q.z, rx: -q.dz, rz: q.dx }); } return F; }
const val = (v, f) => (typeof v === 'function' ? v(f) : v);
// A strip between two offsets. Its visible side is up, or towards the lower offset for a wall that rises.
export function ribbon(k, F, oa, ob, ya, yb, mat, u0 = 0, u1 = null, vs = null) {
  const L = look(mat), S = k.size(L[4]), turn = L[4] === KIND.kerb; let p = -1; for (const f of F) { const a = val(oa, f), b = val(ob, f), y0 = val(ya, f), y1 = val(yb, f), w = hyp(b - a, y1 - y0) || 1e-6, nr = -(y1 - y0) / w, nu = (b - a) / w, e = u1 ?? u0 + w / S[0], v = f.s / (vs || S[1]), i = k.vert(f.x + f.rx * a, y0, f.z + f.rz * a, f.rx * nr, nu, f.rz * nr, turn ? v : u0, turn ? u0 : v, L), j = k.vert(f.x + f.rx * b, y1, f.z + f.rz * b, f.rx * nr, nu, f.rz * nr, turn ? v : e, turn ? e : v, L); if (p >= 0) { k.tri(p, p + 1, j); k.tri(p, j, i); } p = i; }
}
// flat polygon at height y
export function patch(k, ring, y, mat) { const c = ring.map(([x, z]) => new THREE.Vector2(x, z)), L = look(mat), S = k.size(L[4]), id = ring.map(([x, z]) => k.vert(x, y, z, 0, 1, 0, x / S[0], -z / S[1], L)); for (const [a, b, d] of THREE.ShapeUtils.triangulateShape(c, [])) { const A = ring[a], B = ring[b], D = ring[d]; ((B[1] - A[1]) * (D[0] - A[0]) - (B[0] - A[0]) * (D[1] - A[1])) > 0 ? k.tri(id[a], id[b], id[d]) : k.tri(id[a], id[d], id[b]); } }
// painted bar: centre line from a to b, given width
export function bar(k, a, b, w, y, mat) { const dx = b[0] - a[0], dz = b[1] - a[1], l = hyp(dx, dz) || 1, rx = -dz / l * w / 2, rz = dx / l * w / 2, L = look(mat), S = k.size(L[4]), i = k.vert(a[0] - rx, y, a[1] - rz, 0, 1, 0, a[0] / S[0], a[1] / S[1], L), j = k.vert(a[0] + rx, y, a[1] + rz, 0, 1, 0, a[0] / S[0] + w / S[0], a[1] / S[1], L), m = k.vert(b[0] + rx, y, b[1] + rz, 0, 1, 0, a[0] / S[0] + w / S[0], a[1] / S[1] + l / S[1], L), n = k.vert(b[0] - rx, y, b[1] - rz, 0, 1, 0, a[0] / S[0], a[1] / S[1] + l / S[1], L); k.tri(i, j, m); k.tri(i, m, n); }
const minus = (a, b, cuts) => { let R = [[a, b]]; for (const [p, q] of cuts) R = R.flatMap(([x, y]) => (q <= x || p >= y ? [[x, y]] : [[x, p], [q, y]].filter(([u, v]) => v - u > .3))); return R; };

export function streets(chunk) { // chunk(x, z) gives { road, mark } to build into
  for (const e of edges) {
    const A = e.ta, B = e.L - e.tb; if (B - A < 1) continue; const n = Math.max(1, Math.round((B - A) / 130));
    for (let i = 0; i < n; i++) {
      const a = A + (B - A) * i / n, b = A + (B - A) * (i + 1) / n, mid = e.at((a + b) / 2), { road: k, mark: d } = chunk(mid.x, mid.z), stops = [A + 5, B - 5, ...e.gaps.flat(), ...e.cuts.flatMap(([p, q]) => [p - .9, p, q, q + .9])], F = frames(e, a, b, stops), part = (p, q) => F.filter((f) => f.s >= p - .02 && f.s <= q + .02);
      if (e.m) for (const s of [-1, 1]) for (let l = 0; l < e.n; l++) { const o = e.m + e.cw * l / e.n, w = e.cw / e.n; s > 0 ? ribbon(k, F, o, o + w, 0, 0, LANE, 0, 1) : ribbon(k, F, -o - w, -o, 0, 0, LANE, 0, 1); } else { ribbon(k, F, -e.W, 0, 0, 0, LANE, 0, 1); ribbon(k, F, 0, e.W, 0, 0, LANE, 0, 1); }
      for (const s of [-1, 1]) { // pavements, lowered where a site has its driveway
        const cuts = e.cuts.filter((c) => c[2] === s), h = (f) => { let y = KERB; for (const [p, q] of cuts) { const t = f.s >= p && f.s <= q ? 1 : f.s < p ? 1 - (p - f.s) / .9 : 1 - (f.s - q) / .9; y = Math.min(y, KERB + (.025 - KERB) * Math.max(0, Math.min(1, t))); } return y; }, W = e.W, full = e.full;
        s > 0 ? ribbon(k, F, W, W, 0, h, KB, 0, .1) : ribbon(k, F, -W, -W, h, 0, KB, 0, .1); s > 0 ? ribbon(k, F, W, W + .28, h, h, 'concrete:#b5b1a8') : ribbon(k, F, -W - .28, -W, h, h, 'concrete:#b5b1a8');
        for (const [p, q] of minus(a, b, cuts)) { const G = part(p, q); if (G.length < 2) continue; if (s > 0) { ribbon(k, G, W + .28, full, h, h, PAVE); ribbon(k, G, full, full, h, -.1, 'concrete:#8d897f'); if (e.c < 5) ribbon(k, G, W + 1.1, W + 1.5, (f) => h(f) + .006, (f) => h(f) + .006, 'tactile:#fff', 0, 1); } else { ribbon(k, G, -full, -W - .28, h, h, PAVE); ribbon(k, G, -full, -full, -.1, h, 'concrete:#8d897f'); if (e.c < 5) ribbon(k, G, -W - 1.5, -W - 1.1, (f) => h(f) + .006, (f) => h(f) + .006, 'tactile:#fff', 0, 1); } }
        for (const [p, q] of cuts) { const G = part(Math.max(a, p), Math.min(b, q)); if (G.length < 2) continue; s > 0 ? ribbon(k, G, W + .28, full + .6, h, .02, RAMP) : ribbon(k, G, -full - .6, -W - .28, .02, h, RAMP); }
      }
      if (e.m) { // median: kerb, planting (none where people cross), and tarmac where vehicles may cross
        const m = e.m, H = KERB + .06; for (const [p, q] of minus(a, b, e.gaps)) { const G = part(p, q); if (G.length < 2) continue; ribbon(k, G, -m, -m, 0, H, KB, 0, .11); ribbon(k, G, m, m, H, 0, KB, 0, .11); ribbon(k, G, -m, -m + .2, H, H, 'concrete:#c0bcb2'); ribbon(k, G, m - .2, m, H, H, 'concrete:#c0bcb2'); ribbon(k, G, -m + .2, m - .2, H - .02, H - .02, e.c === 2 ? 'grass:#fff' : 'ground:#e9dcc8'); const w = e.c === 2 ? .55 : .42, y = e.c === 2 ? .62 : .7, o = e.c === 2 ? m - .95 : 0, U = part(Math.max(p, A + 5), Math.min(q, B - 5)); if (U.length > 1) for (const c of e.c === 2 ? [-o, o] : [0]) { ribbon(k, U, c - w, c - w * .8, H, y, HEDGE); ribbon(k, U, c - w * .8, c + w * .8, y, y, HEDGE); ribbon(k, U, c + w * .8, c + w, y, H, HEDGE); } for (const [f, s] of [[G[0], -1], [G.at(-1), 1]]) if (s < 0 ? p > a : q < b) cap(k, f, m, H, s); }
        for (const [p, q] of e.gaps) { const G = part(Math.max(a, p), Math.min(b, q)); if (G.length > 1) ribbon(k, G, -m, m, 0, 0, 'asphalt:#4a4b4d'); }
      }
      for (const o of e.bumps || []) if (o.s >= a && o.s < b) { const G = [-.62, -.24, .24, .62].map((u) => { const q = e.at(o.s + u); return { x: q.x, z: q.z, s: u, rx: -q.dz, rz: q.dx }; }), h = (f) => (Math.abs(f.s) < .3 ? .085 : .004); for (let u = -e.W, i = 0; u < e.W - .01; u += .5, i++) if (Math.abs(u + .25) > e.m) ribbon(k, G, u, Math.min(e.W, u + .5), h, h, i % 2 ? 'paint:#d9a91c' : 'paint:#1d1f21'); }
      // paint
      const line = (o, p, q, w, c = WHITE) => { const u = e.at(p, o), v = e.at(q, o); bar(d, [u.x, u.z], [v.x, v.z], w, .004, c); };
      if (e.m) { for (let s = Math.ceil(a / 8) * 8; s + 3 < b; s += 8) for (const sd of [-1, 1]) for (let l = 1; l < e.n; l++) line(sd * (e.m + e.cw * l / e.n), s, s + 3, .13); for (const sd of [-1, 1]) { const o = sd * (e.W - .3), w = sd * (e.m + .28); ribbon(d, F, o - .06, o + .06, .004, .004, WHITE); for (const [p, q] of minus(a, b, e.gaps)) { const G = part(p, q); if (G.length > 1) ribbon(d, G, w - .07, w + .07, .004, .004, e.c === 2 ? YELLOW : WHITE); } } }
      else if (!e.port) for (let s = Math.ceil(a / 6) * 6; s + 2 < b; s += 6) line(0, s, s + 2, .11);
    }
  }
  for (const n of nodes) if (!n.end) {
    const { ring, corners } = outline(n), { road: k, mark: d } = chunk(n.x, n.z); patch(k, ring, 0, 'asphalt:#4a4b4d');
    for (const c of corners) { let s = 0; const F = c.pts.slice().reverse().map(([x, z, ox, oz, w], i, P) => { if (i) s += hyp(x - P[i - 1][0], z - P[i - 1][1]); return { x, z, rx: ox, rz: oz, s, w }; }); ribbon(k, F, 0, 0, 0, KERB, KB, 0, .1); ribbon(k, F, 0, .28, KERB, KERB, 'concrete:#b5b1a8'); ribbon(k, F, .28, (f) => f.w, KERB, KERB, PAVE); ribbon(k, F, (f) => f.w, (f) => f.w, KERB, -.1, 'concrete:#8d897f'); }
    if (n.signal) for (const a of n.A) crossing(d, a, n); if (n.signal && n.A.filter((a) => a.e.c === 2).length > 2) yellow(d, ring, n);
    for (const a of n.A) if (a.e.m) { const s = a.fw ? a.e.ta : a.e.L - a.e.tb, q = a.e.at(s); cap(k, { x: q.x, z: q.z, rx: -q.dz, rz: q.dx }, a.e.m, KERB + .06, a.fw ? -1 : 1); }
  }
}
// rounded nose at the end of a median. dir -1: the median starts here, +1: it ends here
function cap(k, f, m, H, dir) { const tx = f.rz * dir, tz = -f.rx * dir, n = 7, L = look(KB), T = look('concrete:#c0bcb2'), P = []; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI * i / n, c = Math.cos(a) * m * .9, s = Math.sin(a) * m; P.push([f.x + f.rx * s + tx * c, f.z + f.rz * s + tz * c, f.rx * Math.sin(a) + tx * Math.cos(a), f.rz * Math.sin(a) + tz * Math.cos(a)]); } const c = k.vert(f.x, H, f.z, 0, 1, 0, 0, 0, T); for (let i = 0; i < n; i++) { let [p, q] = [P[i], P[i + 1]]; if (dir > 0) [p, q] = [q, p]; const a = k.vert(p[0], 0, p[1], p[2], 0, p[3], i * .3, 0, L), b = k.vert(q[0], 0, q[1], q[2], 0, q[3], i * .3 + .3, 0, L), u = k.vert(p[0], H, p[1], p[2], 0, p[3], i * .3, .1, L), v = k.vert(q[0], H, q[1], q[2], 0, q[3], i * .3 + .3, .1, L); k.tri(a, u, b); k.tri(b, u, v); const x = k.vert(p[0], H, p[1], 0, 1, 0, .2, .2, T), y = k.vert(q[0], H, q[1], 0, 1, 0, .4, .2, T); k.tri(c, y, x); } }
function crossing(d, a, n) { // zebra, stop line and arrows on one arm; approaching traffic is on the right of the way out
  const { e, fw } = a, s0 = fw ? e.ta : e.L - e.tb, g = fw ? 1 : -1, P = (t, o) => { const q = e.at(s0 + g * t, o * g); return [q.x, q.z]; }, room = e.L - e.ta - e.tb; if (room < 14) return;
  for (let o = -e.W + .5; o < e.W - .3; o += .82) if (Math.abs(o + .2) > e.m + .15) bar(d, P(.9, o + .2), P(3.9, o + .2), .42, .004, WHITE); bar(d, P(5, e.m + .15), P(5, e.W - .2), .34, .004, WHITE); if (room < 40) return;
  for (let l = 0; l < e.n; l++) { const o = e.m + e.cw * (l + .5) / e.n; bar(d, P(12.6, o), P(9.8, o), .16, .004, WHITE); const T = [[8, 0], [9.9, .42], [9.9, -.42]].map(([t, w]) => P(t, o + w)); tri(d, T); if (e.n > 1 && (l === 0 || l === e.n - 1)) { const w = l ? -1 : 1; bar(d, P(11.4, o), P(10.6, o - w * -.75), .15, .004, WHITE); } }
}
function tri(d, T) { const L = look(WHITE), [a, b, c] = T, up = ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) > 0, I = T.map(([x, z]) => d.vert(x, .004, z, 0, 1, 0, x / 2, z / 2, L)); up ? d.tri(I[0], I[1], I[2]) : d.tri(I[0], I[2], I[1]); }
function yellow(d, ring, n) { // the box you may not stop in
  const R = Math.min(9.5, Math.min(...n.A.map((a) => a.t)) * .62), t = n.A[0].ang, c = Math.cos(t), s = Math.sin(t), P = (u, v) => [n.x + u * c - v * s, n.z + u * s + v * c], Q = [P(-R, -R), P(R, -R), P(R, R), P(-R, R)]; Q.forEach((q, i) => bar(d, q, Q[(i + 1) % 4], .2, .004, YELLOW));
  for (let i = -3; i <= 3; i++) { const o = i * R / 2, lo = Math.max(-R, -R - o), hi = Math.min(R, R - o); if (hi - lo > .6) { bar(d, P(lo, lo + o), P(hi, hi + o), .15, .004, YELLOW); bar(d, P(lo, -lo - o), P(hi, -hi - o), .15, .004, YELLOW); } }
}
