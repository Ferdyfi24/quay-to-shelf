import test from 'node:test'; import assert from 'node:assert/strict';
import { OUTLETS, DEPOT, PORT, FLEET, metres, makeOrders, planTrip, check, eta } from '../site/js/city/map.js';
import { nearest, route, lineFor, nodes, edges } from '../site/js/city/net.js';
import { TREES, LAMPS, POLES } from '../site/js/city/plan.js';
import { TRACKS, lay } from '../site/js/city/tracks.js';
import { Ground, Truck, Traffic, autopilot, light } from '../site/js/city/physics.js';
import { Rng } from '../site/js/sim/rng.js';

const ground = new Ground();
function drive(type, dock, goals) { // the self-driving truck alone on the road, for real
  const t = new Truck(type, dock.x, dock.z, dock.ry); let T = 0, hits = 0; const seen = [];
  for (const o of goals) {
    const n = nearest(t.x, t.z), q = n.e.at(n.s), c = q.dx * t.fx + q.dz * t.fz, r = route({ e: n.e, s: n.s }, o, Math.abs(c) < .25 ? 0 : Math.sign(c)), line = lineFor(r.legs, t, o), st = { s: 0 }, T0 = T;
    for (;;) { const io = autopilot(t, line, st, .025); t.step(.025, io, ground); if (t.crash) { hits++; t.crash = 0; } T += .025; const p = t.parked(o.bay); if (p.in && p.straight && p.still) break; assert.ok(T - T0 < 300, `${type} never reached ${o.name}`); } seen.push(T - T0); T += 2.2;
  } return { seen, hits, care: t.care };
}
test('every shop can be reached from the distribution centre and from the port, by the biggest vehicle it accepts', () => {
  for (const o of OUTLETS) { const type = Object.keys(FLEET)[o.max - 1]; for (const from of [DEPOT, PORT]) { const r = drive(type, from.docks[1], [o]); assert.ok(r.hits <= 3, `${o.name}: ${r.hits} bumps`); assert.ok(r.care > 60, `${o.name}: cargo ${r.care}`); } }
});
test('trips can be chained: out of one bay, into the next', () => {
  for (let i = 0; i < 30; i++) { const a = OUTLETS[(i * 7) % OUTLETS.length], b = OUTLETS[(i * 13 + 5) % OUTLETS.length]; if (a !== b) drive(['mpv', 'cde', 'cdd', 'wingbox'][Math.min(a.max, b.max) - 1], DEPOT.docks[2], [a, b]); }
});
test('a container goes from the port to the distribution centre on a trailer', () => { const r = drive('trailer', PORT.docks[1], [DEPOT]); assert.ok(r.care > 60); });
test('nothing stands in the way in or out of a bay', () => {
  const posts = [...TREES.filter((t) => t.t !== 'semak').map((t) => [t.x, t.z]), ...LAMPS.map((l) => [l.x, l.z]), ...POLES.flat().map((p) => [p[0], p[1]])];
  for (const o of OUTLETS) for (const [x, z] of posts) assert.ok(Math.hypot(x - o.bay.x, z - o.bay.z) > 1.9, `${o.name} has a post in its bay`);
});
test('the planner keeps to site rules, payload and volume, and to its own clock', () => {
  let late = 0, stops = 0; for (let s = 1; s < 60; s++) { const orders = makeOrders(s * 97), b = planTrip(orders), c = check(b.vehicle, b.orders); assert.ok(c.ok, `seed ${s}`); assert.ok(c.fill <= 1); let clock = 0, at = DEPOT; for (const o of b.orders) { const u = OUTLETS.find((x) => x.id === o.outlet); clock += eta(metres(at, u)); at = u; stops++; if (clock > o.due) late++; } } assert.ok(late / stops < .05, `${late} of ${stops} late`);
});
test('race tracks run one way, take a minute or two, and end at a gate', () => {
  for (const T of TRACKS) { const k = lay(T); k.legs.forEach((l, i) => { const p = k.legs[i - 1]; assert.ok(!(p && p.e === l.e && (l.to - l.from) * (p.to - p.from) < 0), `U-turn on the way to ${T.end}`); }); assert.ok(k.total > 600 && k.total < 1600, `${T.end}: ${k.total}`); assert.equal(k.gates.length, T.cp.length + 1); }
});
test('everyday traffic keeps junctions clear', () => {
  for (const [x, z] of [[30, 190], [-233, 85], [86, -596]]) { const T = new Traffic(new Rng(5), 64, { x, z, radius: 240 }); let worst = 0, sum = 0, n = 0; for (let t = 0; t < 120; t += 1 / 30) { T.step(1 / 30, [], x, z); if (t > 40) for (const c of T.cars) if (Math.hypot(c.x - x, c.z - z) < 200) { worst = Math.max(worst, c.stuck); sum += c.v; n++; } } assert.ok(worst < 22, `a car stood for ${worst.toFixed(0)} s`); assert.ok(sum / n * 3.6 > 15, `average ${(sum / n * 3.6).toFixed(0)} km/h`); }
});
test('crossing streets never have green together', () => {
  for (const n of nodes) if (n.signal) for (let t = 0; t < 24; t += .5) { const g = new Set(n.A.filter((a) => light(n, a, t) === 'g').map((a) => a.ph)); assert.ok(g.size < 2); } assert.ok(edges.length > 150);
});
