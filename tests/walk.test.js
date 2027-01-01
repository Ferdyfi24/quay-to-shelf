// On foot: the people and the signs stand where you can get to, and everybody has real work to give away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOLK, SIGNS, STOPS, PARKED, START, BANG } from '../site/js/modes/places.js';
import { FLEET } from '../site/js/city/map.js';
import { theGround, touch } from '../site/js/city/physics.js';
import { paved, isWater } from '../site/js/city/net.js';
import { CAST } from '../site/js/story.js';

const ground = theGround(), box = (x, z, ry, l, w, o = 0) => ({ x: x + Math.cos(ry) * o, z: z - Math.sin(ry) * o, c: Math.cos(ry), s: Math.sin(ry), a: l / 2, b: w / 2 });
const solids = PARKED.flatMap((p) => { const f = FLEET[p.type], L = [box(p.x, p.z, p.ry, f.len, f.wide)]; if (p.type === 'trailer') L.push(box(p.x, p.z, p.ry, 11.6, 2.5, -6.1)); return L; });
const free = (x, z, r) => !ground.stop(x, z) && !ground.near(x, z).some((o) => touch(o, x, z, r)) && !solids.some((o) => touch(o, x, z, r));

test('nobody stands in a wall, in the water or on the road', () => {
  for (const f of FOLK) { assert.ok(free(f.x, f.z, .35), f.id); assert.ok(!paved(f.x, f.z) && !isWater(f.x, f.z), f.id + ' is on the road'); }
  for (const s of SIGNS) { assert.ok(free(s.x, s.z, .2), s.k); assert.ok(!paved(s.x, s.z), s.k + ' is on the road'); }
  for (const k in STOPS) { const s = STOPS[k]; assert.ok(free(s.x, s.z, .35), k); if (s.bike) assert.ok(free(s.bike.x, s.bike.z, .8) && !paved(s.bike.x, s.bike.z), k + ', the ojek'); } for (const k in START) assert.ok(free(START[k].x, START[k].z, .4), k);
});

test('every person and every sign is a short run from where you arrive', () => {
  const S = .5, key = (i, j) => i * 1e5 + j; for (const at of ['port', 'dc', 'cakung', 'm1']) {
    const from = START[at] || Object.values(STOPS).find((s) => s.at === at), seen = new Map(), i0 = Math.round(from.x / S), j0 = Math.round(from.z / S); let q = [[i0, j0]], d = 0; seen.set(key(i0, j0), 0); while (q.length && d < 460) { const n = []; for (const [i, j] of q) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (seen.has(k) || !free((i + a) * S, (j + b) * S, .32)) continue; seen.set(k, d + 1); n.push([i + a, j + b]); } q = n; d++; }
    const way = (o, r) => { let best = 1e9; const c = Math.ceil(r / S); for (let a = -c; a <= c; a++) for (let b = -c; b <= c; b++) if (Math.hypot(a, b) * S <= r) best = Math.min(best, seen.get(key(Math.round(o.x / S) + a, Math.round(o.z / S) + b)) ?? 1e9); return best * S; };
    for (const [n, o, r] of [...FOLK.filter((f) => f.at === at).map((f) => [f.id, f, 2]), ...SIGNS.filter((s) => s.at === at).map((s) => [s.k, s, 1.5]), ...Object.entries(STOPS).filter(([, s]) => s.at === at).map(([k, s]) => ['stop ' + k, s, 1])]) assert.ok(way(o, r) < 215, `${at}: ${n} is ${way(o, r)} m away`);
  }
});

test('everybody has work, and says so in both languages', () => {
  const jobs = new Set(['crane', 'tower', 'control', 'drive', 'fork']); for (const f of FOLK) { assert.ok(jobs.has(f.job[0]), f.id); assert.ok(CAST[f.k] || f.k === 'nia', f.id); } assert.equal(new Set(FOLK.map((f) => f.job[0])).size, jobs.size);
  const texts = [...FOLK.flatMap((f) => [f.say, f.yes, f.tag]), ...SIGNS.flatMap((s) => [s.n, s.t]), ...Object.values(STOPS).map((s) => s.name), BANG.role]; for (const p of texts) { assert.equal(p.length, 2); for (const s of p) { assert.ok(s.length > 1); assert.ok(!/[—–]/.test(s), s); } } for (const s of SIGNS) { const n = s.t[1].length; assert.ok(n > 90 && n < 260, `${s.k} ${n}`); } assert.equal(new Set(SIGNS.map((s) => s.k)).size, SIGNS.length);
});
