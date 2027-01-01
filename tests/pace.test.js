// The size of the picture follows what the graphics chip can do, and then holds still.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace, shared } from '../site/js/gfx/pace.js';

// a chip that needs a ms whatever the size and b ms for every megapixel of the page
const play = (p, a, b, sec, clock = true) => { let t = 0, turns = 0, last = 0; p.clock = clock; while (t < sec * 1000) { const cost = a + b * p.k * p.k, gap = Math.max(16.7, Math.ceil(cost / 16.7) * 16.7); t += gap; const k = p.step(clock ? cost : 0, gap); if (k) { turns++; last = t; } } return { turns, last: last / 1000, cost: a + b * p.k * p.k }; };

test('a slow chip gets a smaller picture within a few seconds, and keeps it', () => {
  const p = new Pace({ goal: 28, low: .6, top: 1.5 }), r = play(p, 12, 32, 30); assert.ok(r.cost < 31 && r.cost > 22, `${r.cost} ms`); assert.ok(r.last < 12, `still changing after ${r.last} s`); assert.ok(r.turns <= 7, r.turns + ' changes'); const k = p.k; play(p, 12, 32, 60); assert.equal(p.k, k);
});
test('a fast chip stays at the top, and one that cannot do it stops at the floor', () => {
  const a = new Pace({ goal: 14, low: .7, top: 2 }); assert.equal(play(a, 1, 1.5, 30).turns, 0); assert.equal(a.k, 2); const b = new Pace({ goal: 14, low: .7, top: 1.5 }); play(b, 40, 60, 30); assert.equal(b.k, .7);
});
test('when the scene gets lighter the picture grows back, a little at a time', () => {
  const p = new Pace({ goal: 14, low: .7, top: 1.5 }); play(p, 6, 30, 20); const k = p.k; play(p, 2, 6, 40); assert.ok(p.k > k * 1.3, `${k} to ${p.k}`);
});
test('without a clock it still settles and does not swing to and fro', () => {
  const p = new Pace({ goal: 16.7, low: .6, top: 1.5 }), r = play(p, 4, 26, 90, false); assert.ok(r.cost < 24, `${r.cost} ms`); const s = play(p, 4, 26, 90, false); assert.ok(s.turns <= 2, s.turns + ' changes later on');
});
test('a pause is not a slow picture', () => { const p = new Pace({ goal: 14, low: .7, top: 1.5 }); p.clock = true; for (let i = 0; i < 20; i++) assert.equal(p.step(9, 4000), 0); assert.equal(p.k, 1.5); });
test('built-in graphics are told from cards of their own', () => {
  for (const n of ['Intel, Intel(R) UHD Graphics', 'Intel(R) Iris(R) Xe Graphics', 'AMD, AMD Radeon(TM) Graphics', 'AMD Radeon Vega 8 Graphics', 'Mali-G78', 'Adreno (TM) 660']) assert.ok(shared(n), n); for (const n of ['NVIDIA, NVIDIA GeForce RTX 4060 Laptop GPU', 'AMD, AMD Radeon RX 7800 XT', 'Intel, Intel(R) Arc(TM) A770 Graphics', 'Apple, Apple M3']) assert.ok(!shared(n), n);
});
