import test from 'node:test';
import assert from 'node:assert/strict';
import { GOODS, PACK, advice, drives, tender, minutes, manifest, hoist, hookLine, PALLET, forkLine } from '../site/js/sim/goods.js';
import { Rng } from '../site/js/sim/rng.js';
import { CARGO } from '../site/js/ai/cargo.js';
import { makeHauls, paperFor, rowsFor, snag, settleHaul, ways, wrong, sumUp, best, slow, TRUCK } from '../site/js/sim/haul.js';
import { HAUL } from '../site/js/modes/haultalk.js';
import { containerNo } from '../site/js/sim/levels.js';
import { HUBS, DEPOT, PORT, GATEIN, FLEET, byId, spot, metres, trip } from '../site/js/city/map.js';
import { nearest, route, lineFor } from '../site/js/city/net.js';
import { Ground, Truck, autopilot } from '../site/js/city/physics.js';

const far = (a, b) => metres(a === 'port' ? PORT : byId[a], spot(b)), DAY = new Date(2027, 0, 1), each = (n, f) => { for (let seed = 1; seed <= n; seed++) for (const h of makeHauls(seed, far)) f(h, seed); };
test('the catalogue is complete: names, customs heading, packaging, weight, a place that handles it, and advice', () => {
  assert.ok(Object.keys(GOODS).length >= 24); for (const [k, g] of Object.entries(GOODS)) { assert.equal(g.n.length, 2, k); assert.match(g.hs, /^\d{4}$/, k); assert.ok(PACK[g.pack], k); assert.ok(g.t[0] <= g.t[1] && g.t[1] * 1000 <= FLEET.trailer.kg, k); assert.ok(g.to.length && g.to.every((id) => byId[id]?.docks), k); assert.ok(advice(g, 0).length > 12 && !/[{}]/.test(advice(g, 0) + advice(g, 1)), k); assert.ok(minutes(k, g.q[1]) > 15 && minutes(k, g.q[1]) < 100, k); }
});
test('contracts are the same for everybody with the same seed, and every box number has a valid check digit', () => {
  assert.deepEqual(makeHauls(5, far), makeHauls(5, far)); assert.notDeepEqual(makeHauls(5, far).map((h) => h.box), makeHauls(6, far).map((h) => h.box)); each(40, (h) => { const [o, n] = h.box.split(' '); assert.equal(h.box, containerNo(o, +n)); });
});
test('a contract starts and ends at the terminal, full and empty in the right order, and leaves something over', () => {
  each(120, (h, seed) => {
    const T = h.stops.map((s) => s.task).join(); assert.equal(T, { imp: 'strip,empty', exp: 'stuff,cy', tri: 'strip,stuff,cy' }[h.kind]); assert.equal(h.stops.at(-1).outlet, 'port'); h.stops.forEach((s, i) => { assert.ok(s.due > (h.stops[i - 1]?.due || 0)); assert.equal(s.inside > 0, s.task === 'strip' || s.task === 'cy'); if (i) assert.notEqual(s.outlet, h.stops[i - 1].outlet); });
    assert.ok(h.pay > h.cost * 1.1, `seed ${seed} ${h.kind} pays ${h.pay}, costs ${h.cost}`); assert.equal(h.cost, Math.round(TRUCK.fixed + trip('trailer', h.stops, PORT).metres * .005 * TRUCK.per)); if (h.kind === 'tri') { const [a, b] = h.stops.map((s) => GOODS[s.good]); assert.ok(!a.dg && a.cold === undefined && b.cold === undefined && !b.slosh); }
  });
});
test('a box that works both ways runs empty less, and earns more for each kilometre', () => {
  const S = { imp: [0, 0, 0], exp: [0, 0, 0], tri: [0, 0, 0] }; each(200, (h) => { const s = S[h.kind]; s[0] += h.bare; s[1] += (h.pay - h.cost) / h.km; s[2]++; }); const bare = (k) => S[k][0] / S[k][2], win = (k) => S[k][1] / S[k][2]; assert.ok(bare('tri') < .42 && bare('imp') > .46 && bare('exp') > .46, [bare('tri'), bare('imp')].join()); assert.ok(win('tri') > 0); const L = makeHauls(3, far); assert.ok(L[best(L)]);
});
test('papers name one wrong line when something is the matter, and none when nothing is', () => {
  const seen = {}; let n = 0, bad = 0; each(300, (h) => h.stops.forEach((s, i) => { const p = paperFor(h, s, i, DAY), q = snag(h, s, i); n++; if (!q) { for (const [k, a, b] of rowsFor(p, null)) if (!['out', 'shut', 'dg'].includes(k)) assert.deepEqual(a, b); return; } bad++; seen[q.k] = (seen[q.k] || 0) + 1; if (q.k === 'hole') return; const rows = rowsFor(p, q), row = rows.find((r) => r[0] === wrong[q.k]); assert.ok(row, q.k); assert.notDeepEqual(row[1], row[2], q.k); }));
  assert.ok(bad / n > .2 && bad / n < .4, `${bad} of ${n}`); for (const k of ['seal', 'wet', 'warm', 'vgm', 'hole', 'placard', 'dirty']) assert.ok(seen[k] > 5, k);
});
test('your own driving shows: crushed goods, new dents, a thawed reefer, a missed ship', () => {
  each(30, (h) => h.stops.forEach((s, i) => { const o = { care: 70, calm: true }, k = snag(h, s, i, o)?.k; assert.equal(k, { strip: 'crush', empty: 'eir' }[s.task]); assert.equal(snag(h, s, i, { care: 100, calm: true }), null); const l = snag(h, s, i, { late: 60, calm: true })?.k; assert.equal(l, s.task === 'cy' ? 'close' : s.task === 'strip' && GOODS[s.good].cold !== undefined ? 'warm' : undefined); }));
});
test('there are words for every kind of trouble, for every way out of it', () => {
  for (const k of Object.keys(wrong).concat('hole')) { assert.equal(HAUL.say[k]?.length, 2, k); assert.equal(HAUL.ways[k].length, ways({ k, n: 1 }).length, k); for (const o of ['tower', 'note', 'note2']) assert.equal(HAUL[o][k]?.length, 2, `${o} ${k}`); }
});
test('hiding it costs more than saying it', () => {
  for (const k of ['seal', 'wet', 'crush', 'warm', 'hole', 'eir', 'dirty']) { const q = { k, n: 12 }, w = settleHaul(q, 'write'), c = settleHaul(q, 'tower'), s = settleHaul(q, 'sign'); assert.ok(s.claim > w.cut, k); assert.ok(c.cut <= w.cut && c.sec > 0, k); }
  for (const [k, at, line] of [['vgm', 'weigh', 'over'], ['placard', 'noplac', null]]) { const q = { k, n: 1.6 }, w = settleHaul(q, 'write'), s = settleHaul(q, 'sign'); assert.equal(s.lied, k); const h = { seed: 'x', lied: k, over: q.n }, g = snag(h, { task: 'cy', good: 'paint', kg: 20000 }, 1, { calm: true }); assert.equal(g.k, at); if (line) assert.equal(g.n, q.n); assert.ok(settleHaul(g, 'write').cut > w.cut + 20 && settleHaul(g, 'tower').cut > w.cut); }
});
test('late costs half, a claim comes off, and only a clean stop counts as on time in full', () => {
  const S = (o = {}) => [{ task: 'strip', pay: 200, done: 'ok', care: 100, ...o }, { task: 'empty', pay: 100, done: 'ok', care: 100 }], a = sumUp(S()), b = sumUp(S({ done: 'late' })), c = sumUp(S({ q: { k: 'wet', n: 9 }, how: 'sign', claim: 57 })), d = sumUp(S({ care: 60, q: { k: 'crush', n: 18, mine: 1 }, how: 'write', cut: 36 }), { fines: 10, km: 10 }); assert.deepEqual([a.pay, a.otif, a.ontime], [300, 2, 2]); assert.deepEqual([b.pay, b.otif, b.ontime], [200, 1, 1]); assert.deepEqual([c.pay, c.otif, c.ontime], [243, 1, 2]); assert.equal(d.pay, 200 * .8 + 100 - 46); assert.equal(d.cost, 407);
});
test('a full box pulls slower and needs more road to stop, glass forgives less than steel', () => {
  const G = { grip: () => 1, near: () => [], stop: () => false, wet: 0 }, stop = (kg, slosh = false) => { const t = new Truck('trailer', 0, 0, 0); Object.assign(t, drives(kg), { load: kg, slosh }); let T = 0; while (t.v < 14 && T < 60) { t.step(.02, { gas: 1, brake: 0, steer: 0 }, G); T += .02; } const x = t.x; while (t.v > .3) t.step(.02, { gas: 0, brake: 1, steer: 0 }, G); return [T, t.x - x]; }, [t0, d0] = stop(0), [t1, d1] = stop(25000), [, d2] = stop(25000, true); assert.ok(t1 > t0 * 1.5, `${t0} ${t1}`); assert.ok(d1 > d0 * 1.3, `${d0} ${d1}`); assert.ok(d2 > d1 * 1.02, `${d1} ${d2}`); assert.ok(tender(GOODS.tv) > tender(GOODS.steel));
});
const ground = new Ground();
test('a trailer finds every warehouse from the terminal and comes back into the lane that leads in, well within the time', () => {
  for (const H of [...HUBS, DEPOT]) { const t = new Truck('trailer', PORT.docks[1].x, PORT.docks[1].z, PORT.docks[1].ry); Object.assign(t, drives(25000)); let hits = 0; for (const g of [H, GATEIN]) { const n = nearest(t.x, t.z), q = n.e.at(n.s), c = q.dx * t.fx + q.dz * t.fz, r = route({ e: n.e, s: n.s }, g.lane ? g.gate : g, Math.abs(c) < .25 ? 0 : Math.sign(c)), line = lineFor(r.legs, t, g.lane ? null : g), st = { s: 0 }; let T = 0; for (;;) { const io = autopilot(t, line, st, .025); t.step(.025, io, ground); if (t.crash) { hits++; t.crash = 0; } T += .025; const p = t.parked(g.bay); if (p.in && p.straight && p.still) break; assert.ok(T < 300, `${g.name} never reached`); } const limit = slow(metres(g === H ? PORT : H, g)) * 1.06; assert.ok(T < limit, `${g.name}: ${T.toFixed(0)} s of ${limit.toFixed(0)}`); if (g.lane) { assert.equal(r.legs.at(-1).e, g.e); assert.ok(r.legs.at(-1).to > r.legs.at(-1).from); } } assert.ok(hits <= 2, `${H.name}: ${hits} bumps`); }
});
test('a crane gets six kinds of goods: one fragile, one heavy, one cold, one dangerous, all of them imports with a weight to match', () => {
  for (let seed = 1; seed < 200; seed++) { const L = manifest(new Rng(seed), 6), G = L.map((o) => GOODS[o.g]); assert.equal(L.length, 6); assert.equal(new Set(L.map((o) => o.g)).size, 6); assert.ok(G.some((g) => g.frail && !g.dg) && G.some((g) => g.heavy) && G.some((g) => g.cold !== undefined) && G.some((g) => g.dg)); L.forEach((o, i) => { assert.notEqual(G[i].way, 'exp'); assert.ok(o.kg >= G[i].t[0] * 1000 - 100 && o.kg <= G[i].t[1] * 1000 + 100); }); } assert.equal(manifest(new Rng(3), 2).length, 2); assert.equal(manifest(new Rng(3), 40).length, 40); assert.deepEqual(manifest(new Rng(9), 6), manifest(new Rng(9), 6));
});
test('steel goes up slower than lamps, and every load has its word of advice in both languages', () => {
  assert.ok(hoist(26000).up < .8 && hoist(5000).up > 1 && hoist(26000).go < hoist(5000).go && hoist(40000).up > .7); for (const k in GOODS) for (const l of [0, 1]) { const s = hookLine(k, l); assert.ok(s.length > 12 && !/[{}—]|undefined/.test(s), s); }
});
test('every kind of cargo the scanner knows stands on a pallet somewhere, with a weight and advice', () => { assert.equal(PALLET.length, CARGO.length); PALLET.forEach((p, i) => { if (!i) return; assert.ok(p.n[0] && p.n[1] && p.kg > 100 && p.kg < 1100); for (const l of [0, 1]) assert.ok(!/[{}—]|undefined/.test(forkLine(i, l))); }); });
