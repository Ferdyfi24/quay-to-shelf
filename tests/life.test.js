import test from 'node:test'; import assert from 'node:assert/strict';
import { PROPS, WAITING, THINGS, People } from '../site/js/city/life.js';
import { BUMPS } from '../site/js/city/plan.js';
import { Ground, Truck, Traffic, autopilot, light } from '../site/js/city/physics.js';
import { CROSSINGS, TRAINS, carsOf, closed } from '../site/js/city/rails.js';
import { OUTLETS, DEPOT } from '../site/js/city/map.js';
import { nearest, route, lineFor, paved } from '../site/js/city/net.js';
import { gap } from './support/gap.js';
import { Rng } from '../site/js/sim/rng.js';

const ground = new Ground(), hyp = Math.hypot;
test('loose things and waiting people keep off the road and out of the walls', () => {
  for (const p of PROPS) assert.ok(!paved(p.x, p.z), `${p.k} on the road at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`); const wall = (L) => L.filter((p) => gap(ground, p.x, p.z) < .02).length; assert.ok(wall(PROPS) / PROPS.length < .005, `${wall(PROPS)} things inside a wall`); assert.equal(wall(WAITING.filter((w) => w.y < .5)), 0); assert.ok(Object.keys(THINGS).every((k) => PROPS.some((p) => p.k === k)));
});
test('speed bumps lie across a street, clear of its driveways', () => { assert.ok(BUMPS.length >= 12); for (const b of BUMPS) { assert.ok(nearest(b.x, b.z).d < .5); assert.ok(!b.e.cuts.some(([p, q]) => b.s > p && b.s < q)); } });

test('the self-driving truck never touches a person, and people cross only when their light is red', () => {
  let near = 0, crossed = 0, touched = 0, wrong = 0, falls = 0; for (const [i, id] of ['s5', 'r2', 'm2'].entries()) {
    const o = OUTLETS.find((q) => q.id === id) || OUTLETS[i * 5], d = DEPOT.docks[1], t = new Truck('cde', d.x, d.z, d.ry), n = nearest(t.x, t.z), line = lineFor(route({ e: n.e, s: n.s }, o, 0).legs, t, o), st = { s: 0 }, flow = new Traffic(new Rng(i + 1), 30, { x: t.x, z: t.z, radius: 150 }), P = new People({ hi: true, mat: null }, 90, t.x, t.z, i + 3), was = new Map();
    for (let T = 0; T < 150 && line.length - st.s > 1; T += .05) {
      t.step(.05, autopilot(t, line, st, .05, { cars: flow.cars, people: P.A }), ground, flow.cars); flow.walk = P.W; flow.step(.05, [t], t.x, t.z); P.step(.05, flow.t, t.x, t.z, [t], flow.cars, false, 0); falls += P.falls.length;
      for (const p of [...P.P, ...P.near]) { if (!p.on) continue; const a = (p.x - t.x) * t.fx + (p.z - t.z) * t.fz, b = -(p.x - t.x) * t.fz + (p.z - t.z) * t.fx; if (Math.abs(a) < 9 && Math.abs(b) < 5) near++; if (Math.abs(a) < t.len / 2 && Math.abs(b) < t.wid / 2) touched++; if (p.mode === 'cross' && was.get(p) !== 'cross') { crossed++; if (p.n.signal && light(p.n, p.arm, flow.t) !== 'r') wrong++; } was.set(p, p.mode); }
    } } assert.ok(near > 200 && crossed > 10, `too quiet to tell: ${near} near, ${crossed} crossed`); assert.equal(touched, 0); assert.equal(falls, 0); assert.equal(wrong, 0);
});

test('barriers close well before a train and stay closed until it is gone', () => {
  for (const [i, c] of CROSSINGS.entries()) { let last = -99, seen = 0; for (let t = 0; t < 1500; t += .1) { if (!closed(c, t)) { last = t; } let on = false; for (const [ti, a, b] of c.at) for (const k of carsOf(TRAINS[ti], t)) if (k.s + TRAINS[ti].car / 2 > a && k.s - TRAINS[ti].car / 2 < b) on = true; if (on) { seen++; assert.ok(t - last > 4, `crossing ${i}: ${(t - last).toFixed(1)} s of warning at ${t.toFixed(0)}`); } } assert.ok(seen, `no train ever at crossing ${i}`); }
});
test('everyday traffic waits for the train', () => {
  let hits = 0, trains = 0, passed = 0; for (const [i, c] of CROSSINGS.entries()) {
    const f = new Traffic(new Rng(40 + i), 46, { x: c.x, z: c.z, radius: 130 }), side = new Map(); for (let t = 0; t < 420; t += .05) {
      f.step(.05, [], c.x, c.z); const q = c.e.at(c.s); for (const v of f.cars) if (!v.off && !v.path && v.e === c.e) { const a = (v.x - c.x) * q.dx + (v.z - c.z) * q.dz, k = Math.sign(a); if (side.has(v) && side.get(v) !== k && Math.abs(a) < 3) passed++; side.set(v, k); }
      for (const [ti] of c.at) for (const k of carsOf(TRAINS[ti], f.t)) { if (hyp(k.x - c.x, k.z - c.z) > 26) continue; trains++; const fx = Math.cos(k.ry), fz = -Math.sin(k.ry); for (const v of f.cars) { if (v.off) continue; for (const [x, z] of v.pts) { const dx = v.x + x - k.x, dz = v.z + z - k.z; if (Math.abs(dx * fx + dz * fz) < 7.9 && Math.abs(-dx * fz + dz * fx) < 1.35 + v.r) hits++; } } }
    } } assert.ok(trains > 100 && passed > 40, `too quiet to tell: ${trains}, ${passed}`); assert.equal(hits, 0);
});
