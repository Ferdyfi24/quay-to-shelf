import test from 'node:test'; import assert from 'node:assert/strict';
import { landmarks, small } from './support/places.js';
import { edges, nearest, isWater } from '../site/js/city/net.js';
import { HALTS, LRT, COMMUTER } from '../site/js/city/rails.js';

const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length;
test('lakes, toll gates, stations, crossings and the stadium stand where OpenStreetMap has them', () => {
  const L = landmarks(); assert.ok(L.length >= 27); for (const [name, , d] of L) assert.ok(d <= 250, `${name} is ${Math.round(d)} real metres off`); assert.ok(mean(L.map((l) => l[2])) < 60, `${Math.round(mean(L.map((l) => l[2])))} m on average`); for (const [name, kind, d] of L) if (kind === 'water') assert.ok(d <= 20, `${name} is dry`);
});
test('busway stops, petrol stations and speed bumps too', () => { const S = small(); assert.ok(S.busway.length >= 10 && S.fuel.length >= 12 && S.bumps.length >= 12); assert.ok(mean(S.busway) < 80 && Math.max(...S.busway) < 200); assert.ok(mean(S.fuel) < 160 && Math.max(...S.fuel) < 300); assert.ok(mean(S.bumps) < 30 && Math.max(...S.bumps) < 70); });
test('streets carry their own names in the right part of town', () => {
  for (const [x, z, name] of [[70, -200, /Yos Sudarso/], [-300, -540, /Martadinata/], [-515, 262, /Sunter/], [218, 762, /Boulevard/], [75, 936, /Kayu Putih/], [71, -560, /Jampea/]]) assert.match(String(nearest(x, z).e.name), name); assert.ok(edges.every((e) => e.L > 8));
});
test('the light rail calls at its four stations in order, and the railway ends at Tanjung Priok', () => { assert.deepEqual(HALTS.map((h) => h.name), ['Pegangsaan Dua', 'Boulevard Utara', 'Boulevard Selatan', 'Pulomas']); assert.ok(HALTS.every((h, i) => !i || h.s > HALTS[i - 1].s) && HALTS.at(-1).s < LRT.length); const e = COMMUTER.at(COMMUTER.length, {}); assert.ok(Math.hypot(e.x + 188, e.z + 538) < 60 && !isWater(e.x, e.z)); });
