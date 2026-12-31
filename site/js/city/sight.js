// Which way to look at a place so that no roof stands in front of it. Works on the plan of the city, so it knows every building.
import { B, SITES } from './plan.js';

const cos = Math.cos, sin = Math.sin, SITE = { mini: 6, resto: 7, super: 10, hyper: 12, mall: 24, dc: 14, wh: 15 };
const tall = (b) => (b.h ? b.h + 1.2 : b.k === 'mosque' ? 17 : b.k === 'fuel' ? 7 : (b.n || 1) * (b.k === 'office' || b.k === 'flats' ? 3.7 : 3.4) + 2.6);
// of a delivery site only the building counts, not the yard in front of it
let all = null; const blocks = () => (all ??= [...B.map((b) => ({ x: b.x, z: b.z, ry: b.ry, w: b.w / 2, d: b.d / 2, h: tall(b) })), ...SITES.map((o) => ({ x: o.x - sin(o.ry) * o.yard / 2, z: o.z - cos(o.ry) * o.yard / 2, ry: o.ry, w: o.w / 2, d: (o.d - o.yard) / 2, h: SITE[o.kind] || 8 }))]);
const inside = (b, x, z, m) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * cos(b.ry) - dz * sin(b.ry)) < b.w + m && Math.abs(dx * sin(b.ry) + dz * cos(b.ry)) < b.d + m; };
const TURNS = [0, .3, -.3, .6, -.6, .95, -.95, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4, 3.1];
// x, y, z: what to look at. d: from how far. el: how steeply. want: the direction that would look best. from: metres that are known to be free
export function openAz(x, y, z, d, el, want, from = 3) {
  const near = blocks().filter((b) => Math.hypot(b.x - x, b.z - z) < d + b.w + b.d), up = sin(el), out = cos(el); let best = want, low = 1e9; for (const q of TURNS) {
    const a = want + q, sx = sin(a) * out, sz = cos(a) * out; let n = 0; for (let t = from; t <= d + 3; t += 2.2) { const py = y + up * t; if (near.some((b) => py < b.h && inside(b, x + sx * t, z + sz * t, .8))) n++; } const cost = n * 3 + Math.abs(q); if (cost < low) { low = cost; best = a; } if (!n) break;
  } return best;
}
