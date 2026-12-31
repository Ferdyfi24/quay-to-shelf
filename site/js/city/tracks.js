// The race tracks: a start on a main road, checkpoints on the way, and a finish across the road just before a shop.
// Points are world metres; the road network turns them into a route.
import { nearest, chain, lineFor } from './net.js';
import { byId } from './map.js';

export const TRACKS = [
  { at: [70, -520], cp: [[82, -230], [60, 20], [33, 110]], end: 'm2' },
  { at: [330, -588], cp: [[72, -470], [30, 110], [190, 265]], end: 'm1' },
  { at: [82, -200], cp: [[40, 80], [-200, 90], [-420, 50]], end: 's7' },
  { at: [590, -592], cp: [[330, -588], [60, -545]], end: 's5' },
  { at: [185, 272], cp: [[-18, 328], [-157, 555], [-336, 600]], end: 'h3' },
];
const spot = ([x, z]) => { const n = nearest(x, z); return { e: n.e, s: Math.max(n.e.ta + 4, Math.min(n.e.L - n.e.tb - 4, n.s)) }; };

// Everything a race needs to know about its road: the legs, the gates, the grid and the line to follow.
export function lay(track) {
  const start = spot(track.at), end = byId[track.end], gates = track.cp.map(spot), legs = chain(start, gates, end), last = legs.at(-1), first = legs[0];
  const k = last.to >= last.from ? 1 : -1, e = last.e, from = (s) => (k > 0 ? s : e.L - s), low = Math.max(from(last.from), k > 0 ? e.ta : e.tb) + 3, at = Math.max(low, from(end.s) - 27), s = from(at), q = e.at(s), fin = { e, s, fin: true, x: q.x, z: q.z, dx: q.dx * k, dz: q.dz * k };
  const dir = first.to >= first.from ? 1 : -1, grid = (i) => { const p = start.e.at(start.s - dir * (i >> 1) * 12, -dir * start.e.lane(i % 2)); return { x: p.x, z: p.z, ry: Math.atan2(-p.dz * dir, p.dx * dir) }; };
  const line = lineFor(legs, grid(0), end), total = line.near(fin.x, fin.z, line.length * .6).s; return { end, legs, gates: [...gates, fin], fin, grid, line, total };
}
