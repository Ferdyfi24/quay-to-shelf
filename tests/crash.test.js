import test from 'node:test';
import assert from 'node:assert/strict';
import { Ground, Truck, Traffic, touch } from '../site/js/city/physics.js';
import { TONS, tons, loosen, shove, slide, turned } from '../site/js/city/shove.js';
import { crumple, iron } from '../site/js/fx/crumple.js';
import { Rng } from '../site/js/sim/rng.js';
import { edges } from '../site/js/city/net.js';
import { DEPOT } from '../site/js/city/map.js';
import { PARKED } from '../site/js/city/plan.js';

const LEN = [4.45, 3.85, 4.6, 1.95, 3.9, 6, 11.7, 11.9], WID = [1.75, 1.7, 1.88, .72, 1.62, 1.95, 2.5, 2.5], street = edges.find((e) => !e.port && e.L - e.ta - e.tb > 150 && e.c < 4);
// a truck that comes up behind a car standing in its lane
function scene(type, v, kind, { turn = 0 } = {}) {
  const ground = new Ground(), T = new Traffic(new Rng(5), 6, { x: DEPOT.docks[2].x, z: DEPOT.docks[2].z, radius: 170 }); T.ground = ground; ground.unpark = (o) => T.unpark(o); T.want = 0; for (const c of T.cars) { c.off = true; c.x = c.z = 1e6; }
  const e = street, c = T.cars[0]; Object.assign(c, { off: false, kind, e, dir: 1, lane: 0, s: e.ta + 70, path: null, v: 0, wait: 99, jit: 0, free: null, len: LEN[kind], wid: WID[kind], r: WID[kind] / 2 + .02, soft: TONS[kind] }); c.next = T.choose(c); T.pose(c); if (turn) { c.ry += turn; turned(c); }
  const q = e.at(c.s - 16, -e.lane(0)), t = new Truck(type, q.x, q.z, Math.atan2(-q.dz, q.dx)); t.v = v; if (t.tow) t.tow.ry = t.ry; let knock = null;
  const run = (sec, io = { gas: 0, brake: 0, steer: 0 }) => { for (let i = 0; i < sec / .05; i++) { t.step(.025, io, ground, T.cars); t.step(.025, io, ground, T.cars); if (t.knock && !knock) { knock = t.knock; c.wait = 0; } t.knock = null; T.step(.05, [t], t.x, t.z); } }; return { ground, T, c, t, run, get knock() { return knock; } };
}

test('a car that is hit from behind flies forward, and the heavier the truck, the less it notices', () => {
  const left = {}; for (const type of ['mpv', 'cdd', 'trailer']) { const s = scene(type, 12, 0), x = s.c.x, z = s.c.z; let before = 0; for (let i = 0; i < 80 && !s.knock; i++) { before = s.t.v; s.run(.05); } assert.ok(s.knock, type); assert.equal(s.knock.what, 'car'); assert.ok(s.c.free.top > 4, type); left[type] = s.t.v / before; s.run(3); assert.ok(Math.hypot(s.c.x - x, s.c.z - z) > 1.5, type + ' moved it'); }
  assert.ok(left.mpv < left.cdd && left.cdd < left.trailer, JSON.stringify(left)); assert.ok(left.trailer > .9); assert.ok(tons({ type: 'trailer' }) > tons({ type: 'cdd' }));
});

test('momentum is not made out of nothing', () => {
  const s = scene('cdd', 11, 2); for (let i = 0; i < 80 && !s.knock; i++) s.run(.05); const M = tons(s.t), m = TONS[2], v0 = s.knock.v, car = Math.hypot(s.c.free.vx, s.c.free.vz); assert.ok(m * car < (M * 11) * 1.02); assert.ok(car < v0 * 1.25, `${car} after ${v0}`);
});

test('whatever slides comes to rest, and never inside a wall', () => {
  const s = scene('wingbox', 14, 1, { turn: 1.1 }); for (let i = 0; i < 80 && !s.knock; i++) s.run(.05); s.run(8, { gas: 0, brake: 1, steer: 0, hold: true }); assert.equal(s.c.free?.state, 'stand'); for (const [a, b] of s.c.pts) for (const o of s.ground.near(s.c.x + a, s.c.z + b)) assert.ok(!touch(o, s.c.x + a, s.c.z + b, s.c.r - .12), 'stands in a ' + o.n);
});

test('after a light knock the driver goes on, after a hard one the car stays', () => {
  const a = scene('cdd', 6, 0); for (let i = 0; i < 80 && !a.knock; i++) a.run(.05); a.run(16, { gas: 0, brake: 1, steer: 0, hold: true }); assert.equal(a.c.free, null, 'on its way again'); assert.ok(Math.hypot(a.c.x - a.t.x, a.c.z - a.t.z) > 12);
  const b = scene('cdd', 15, 0); for (let i = 0; i < 80 && !b.knock; i++) b.run(.05); b.run(16, { gas: 0, brake: 1, steer: 0, hold: true }); assert.equal(b.c.free?.sev, 2);
});

test('walking pace pushes nobody', () => { const s = scene('cdd', 0, 0); s.run(14, { gas: .2, brake: s.t.v > 1.2 ? 1 : 0, steer: 0 }); const t = scene('cdd', 1.3, 0); t.run(4); assert.equal(t.c.free, null); });

test('a parked car can be hit as well, and stands at its place again later', () => {
  const ground = new Ground(), T = new Traffic(new Rng(3), 0, { x: 0, z: 0 }); T.ground = ground; const p = PARKED.find((p) => p.kind < 3), o = ground.near(p.x, p.z).find((o) => o.park === p); assert.ok(o); const c = T.unpark(o); assert.ok(p.off && o.off); assert.ok(!touch(o, p.x, p.z, 1), 'the old place is empty'); assert.equal(T.cars.length, 1);
  shove(c, c.x - c.fx * 2, c.z - c.fz * 2, c.fx * 6, c.fz * 6); for (let i = 0; i < 80; i++) T.step(.05, [], p.x, p.z); assert.ok(Math.hypot(c.x - p.x, c.z - p.z) > .3); T.step(.05, [], p.x + 900, p.z); assert.ok(!p.off && !o.off); assert.equal(T.cars.length, 0);
});

test('a pile-up: the one in front gets its share', () => {
  const mk = (x) => turned({ x, z: 5000, ry: 0, len: 4.4, wid: 1.75, r: .9, kind: 0, soft: 1.35, v: 0 }), a = mk(0), b = mk(5.2), L = [a, b]; loosen(a).vx = 11; for (let i = 0; i < 60; i++) for (const c of L) if (c.free) slide(c, .05, null, L); assert.ok(b.free, 'the second one was hit'); assert.ok(b.x > 6.4, 'and moved'); assert.ok(b.x - a.x > 4.2, 'they do not stand inside each other');
});

test('drivers brake for a truck that turns into their lane, but not for one behind them', () => {
  const s = scene('cdd', 0, 0), { c, t, T } = s, at = (a, b, ry, v) => { t.x = c.x + c.fx * a - c.fz * b; t.z = c.z + c.fz * a + c.fx * b; t.ry = c.ry + ry; t.v = v; }; c.wait = 0; c.v = 9; at(14, 9, 1.57, 6); assert.ok(T.meet(c, t) < 1.8, 'crossing in front'); at(-9, 0, 0, 12); assert.equal(T.meet(c, t), 99, 'behind'); at(14, 12, 0, 6); assert.equal(T.meet(c, t), 99, 'two lanes away');
});

test('sheet metal: a dent goes in, corners that share a place stay together, and it can be undone', () => {
  const P = [], N = [], I = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) { P.push(2, i * .2, j * .2 - .8); N.push(127, 0, 0, 0); } for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const a = i * 9 + j; I.push(a, a + 9, a + 1, a + 1, a + 9, a + 10); } P.push(2, .8, 0); N.push(127, 0, 0, 0);
  const g = { userData: {}, attributes: { position: { array: new Float32Array(P) }, normal: { array: new Int8Array(N) } }, index: { array: I } }, at = (k) => g.attributes.position.array[k * 3]; assert.ok(crumple(g, [2, .8, 0], [-1, 0, 0], .3)); const mid = 4 * 9 + 4; assert.ok(at(mid) < 1.9, 'pushed in'); assert.equal(at(0) > 1.95, true); assert.equal(at(mid), at(81)); assert.ok(g.attributes.normal.array.some((v) => !Number.isNaN(v) && v !== 127 && v !== 0)); iron(g); assert.equal(at(mid), 2);
});
