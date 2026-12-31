// How far the game's places are from the real ones. Real positions: OpenStreetMap. One game metre is five real metres.
import { LANDMARKS, PLACES } from '../../site/js/city/places.js';
import { isWater } from '../../site/js/city/net.js';
import { tolls, MARKS, BUSWAY, BUMPS, B, TERMINAL } from '../../site/js/city/plan.js';
import { COMMUTER, FREIGHT, HALTS, CROSSINGS } from '../../site/js/city/rails.js';

export const REAL = 5, hyp = Math.hypot, close = (L, x, z) => Math.min(...L.map(([a, b]) => hyp(a - x, b - z)));
const shore = (x, z) => { for (let r = 0; r < 90; r += 2) for (let a = 0; a < 6.28; a += .25) if (isWater(x + Math.cos(a) * r, z + Math.sin(a) * r)) return r; return 99; };
const HOW = {
  water: shore, toll: (x, z) => close(tolls.flatMap((t) => t.F.map((f) => [f.x, f.z])), x, z), rail: (x, z) => Math.min(COMMUTER.near(x, z).d, FREIGHT.near(x, z).d), crossing: (x, z) => close(CROSSINGS.map((c) => [c.x, c.z]), x, z), lrt: (x, z) => close(HALTS.map((h) => [h.x, h.z]), x, z),
  power: (x, z) => close([[MARKS.power.x, MARKS.power.z]], x, z), stadium: (x, z) => close([[MARKS.stadium.x, MARKS.stadium.z]], x, z), port: (x, z) => hyp(Math.max(TERMINAL.x0 - x, 0, x - TERMINAL.x1), Math.max(TERMINAL.z0 - z, 0, z - TERMINAL.z1)),
};
// rows of [name, kind, real metres off]
export const landmarks = () => LANDMARKS.map(([name, x, z, kind]) => [name, kind, HOW[kind](x, z) * REAL]);
export const small = () => ({
  busway: BUSWAY.map((b) => { const p = PLACES.busway.find((q) => q[0] === b.name); return hyp(p[1] - b.x, p[2] - b.z) * REAL; }), fuel: B.filter((b) => b.k === 'fuel').map((b) => close(PLACES.fuel, b.x, b.z) * REAL), bumps: BUMPS.map((b) => close(PLACES.bump, b.x, b.z) * REAL),
});
if (import.meta.url === 'file://' + process.argv[1]) {
  const L = landmarks(), mean = (a) => Math.round(a.reduce((p, q) => p + q, 0) / a.length); for (const [n, k, d] of L.sort((a, b) => a[2] - b[2])) console.log(`${String(Math.round(d)).padStart(5)} m  ${k.padEnd(9)} ${n}`); console.log(`\n${L.length} landmarks, ${mean(L.map((l) => l[2]))} real metres off on average, ${Math.round(L.at(-1)[2])} at most`); for (const [k, a] of Object.entries(small())) console.log(`${a.length} ${k}: ${mean(a)} on average, ${Math.round(Math.max(...a))} at most`);
}
