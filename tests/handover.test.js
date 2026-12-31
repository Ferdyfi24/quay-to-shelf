import test from 'node:test';
import assert from 'node:assert/strict';
import { noteFor, trouble, settle, worth, LINES } from '../site/js/sim/handover.js';
import { makeOrders, RETAIL } from '../site/js/city/map.js';

const DAY = new Date(2027, 0, 1);
test('a delivery note adds up to the order, line by line', () => {
  for (let seed = 1; seed < 60; seed++) for (const [i, o] of makeOrders(seed).entries()) { const n = noteFor(o, seed, i, DAY); assert.equal(n.rows.reduce((a, r) => a + r.order, 0), o.cartons); assert.ok(n.rows.every((r) => r.order > 0 && r.order === r.note && r.name.length === 2)); assert.equal(new Set(n.rows.map((r) => r.name[0])).size, n.rows.length); assert.match(n.rwb, /^RWB 270101-\d{4}$/); }
});
test('every kind of goods a shop can order has lines of its own', () => { for (const k in RETAIL) for (const g of RETAIL[k].goods) assert.ok(LINES[g]?.length >= 3, g); });
test('trouble shows up in the count, and only when there is trouble', () => {
  const seen = {}; let bad = 0, all = 0; for (let seed = 1; seed < 400; seed++) for (const [i, o] of makeOrders(seed).entries()) { const n = noteFor(o, seed, i, DAY), q = trouble(n, o, { seed, i, next: 'coffee' }), got = n.rows.reduce((a, r) => a + r.got, 0); all++; if (!q) { assert.equal(got, o.cartons); continue; } bad++; seen[q.k] = (seen[q.k] || 0) + 1; assert.ok(q.n >= 1 && q.row.got >= 1); assert.equal(got, o.cartons + (q.k === 'over' ? q.n : -q.n)); }
  assert.ok(bad / all > .3 && bad / all < .5, `${bad} of ${all}`); for (const k of ['short', 'over', 'swap', 'date']) assert.ok(seen[k] > 20, k);
});
test('a rough ride always leaves dents, a careful one never does', () => {
  const o = makeOrders(3)[0]; for (const care of [95, 100]) assert.notEqual(trouble(noteFor(o, 3, 0, DAY), o, { care, seed: 3, calm: true })?.k, 'dent'); let last = 0; for (const care of [88, 70, 40]) { const q = trouble(noteFor(o, 3, 0, DAY), o, { care, seed: 3 }); assert.equal(q.k, 'dent'); assert.ok(q.n >= last); last = q.n; }
});
test('writing it down is cheaper than hiding it, and calling the tower costs time instead of money', () => {
  const o = makeOrders(5)[1], u = worth(o); for (const k of ['short', 'swap', 'date', 'dent']) { const q = { k, n: 4 }, w = settle(q, 'write', u), c = settle(q, 'tower', u), s = settle(q, 'sign', u); assert.ok(s.claim > w.cut && w.cut > c.cut && c.sec > w.sec, k); }
});
test('a container comes with a seal number, not with cartons', () => { const o = { outlet: 'dc', goods: 'electronics', cartons: 640, kg: 9200, pay: 320 }, n = noteFor(o, 9, 0, DAY); assert.match(n.seal, /^QTS\d{6}$/); assert.equal(n.rows.length, 0); let odd = 0; for (let s = 0; s < 200; s++) if (trouble(noteFor(o, s, 0, DAY), o, { seed: s })?.k === 'seal') odd++; assert.ok(odd > 35 && odd < 90, String(odd)); });
