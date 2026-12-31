import test from 'node:test'; import assert from 'node:assert/strict';
import { Solid } from '../site/js/gfx/solid.js';
import { near } from '../site/js/city/buildings.js';
import { Hard } from '../site/js/city/hard.js';
import { HARDMARKS } from '../site/js/city/marks.js';
import { B, SITES } from '../site/js/city/plan.js';
import { paved, edges } from '../site/js/city/net.js';
import { Ground } from '../site/js/city/physics.js';
import { gap } from './support/gap.js';

const ground = new Ground(), dull = new Hard(() => {}, () => {}); dull.alt = dull;
// Every surface that crosses knee to bonnet height, sampled along the ground.
function seen(draw) { const k = new Solid(4000); draw(k, dull); const P = k.P.a, I = k.I.a, out = []; for (let t = 0; t < k.I.n; t += 3) { const v = [0, 1, 2].map((q) => { const i = I[t + q] * 3; return [P[i], P[i + 1], P[i + 2]]; }), lo = Math.min(...v.map((p) => p[1])), hi = Math.max(...v.map((p) => p[1])); if (hi < .95 || lo > 1) continue; const cut = []; for (let q = 0; q < 3; q++) { const a = v[q], b = v[(q + 1) % 3]; if ((a[1] - 1) * (b[1] - 1) < 0) { const u = (1 - a[1]) / (b[1] - a[1]); cut.push([a[0] + (b[0] - a[0]) * u, a[2] + (b[2] - a[2]) * u]); } } if (cut.length < 2) continue; const l = Math.hypot(cut[1][0] - cut[0][0], cut[1][1] - cut[0][1]), n = Math.max(1, Math.ceil(l / .4)); for (let q = 0; q <= n; q++) out.push([cut[0][0] + (cut[1][0] - cut[0][0]) * q / n, cut[0][1] + (cut[1][1] - cut[0][1]) * q / n, l]); } return out; }

test('what you see is what you hit: walls, fences, gates, tables, pumps', () => {
  const by = {}; const look = (kind, draw) => { const s = by[kind] ??= { n: 0, open: 0 }; for (const [x, z, l] of seen(draw)) { s.n++; if (gap(ground, x, z) > .45 && l > .12) s.open++; } };
  B.forEach((b, i) => { if (i % 9 === 0 || !['house', 'kampung', 'ruko'].includes(b.k)) look(b.k, (k, g) => near(k, g, b)); }); for (const o of SITES) look(o.kind, (k, g) => near(k, g, o)); HARDMARKS.forEach((f, i) => look('place ' + i, f));
  const rows = Object.entries(by).map(([k, s]) => [k, s.n, +(100 * s.open / Math.max(1, s.n)).toFixed(1)]).sort((a, b) => b[2] - a[2]); if (process.env.SHOW) console.log(rows.map((r) => r.join(' ')).join('\n')); for (const [k, n, p] of rows) assert.ok(p < 4 || n < 12, `${k}: ${p}% of ${n} points can be driven through`);
});
test('nothing solid stands in a lane', () => {
  let bad = 0; for (const e of edges) if (!e.port) for (let s = e.ta + 2; s < e.L - e.tb - 2; s += 1.5) for (let l = 0; l < e.n; l++) for (const d of [1, -1]) { const q = e.at(s, -d * e.lane(l)); if (gap(ground, q.x, q.z) < .9) bad++; } assert.equal(bad, 0, `${bad} spots`); void paved;
});
