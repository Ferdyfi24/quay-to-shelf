// Outlets, fleet, orders and trip planning. Distances come from the street network, so the planner, the bots
// and the order board all judge a trip by the road you will really drive.
import { Rng } from '../sim/rng.js';
import { SITES, TREES, LAMPS, POLES, PARKED } from './plan.js';
import { edges, nodes, spread, cost, nearest, approach, lineFor } from './net.js';

export const OUTLETS = SITES.filter((o) => o.kind !== 'dc' && o.kind !== 'wh'), byId = Object.fromEntries(OUTLETS.map((o) => [o.id, o]));

// Trucks stand nose-out at the docks of the distribution centre.
const dc = SITES.find((o) => o.kind === 'dc'), at = (o, u, v) => ({ x: o.x + u * Math.cos(o.ry) + v * Math.sin(o.ry), z: o.z - u * Math.sin(o.ry) + v * Math.cos(o.ry), ry: o.ry - Math.PI / 2 });
export const DEPOT = Object.assign(dc, { id: 'dc', gate: { e: dc.e, s: dc.s }, docks: [-2, -1, 0, 1, 2].map((i) => at(dc, i * (dc.w - 6) / 11, dc.d / 2 - dc.yard + 8.6)) });
// The container terminal: trucks leave from the lane that runs to the gate.
const gate = edges.find((e) => e.name === 'Terminal Peti Kemas' && e.c === 4), back = gate.at(gate.L);
export const PORT = { id: 'port', kind: 'port', name: 'Terminal Tanjung', x: back.x, z: back.z, gate: { e: gate, s: gate.L - 14 }, docks: [0, 1, 2, 3].map((i) => { const q = gate.at(gate.L - 10 - (i >> 1) * 15, gate.lane(i % 2)); return { x: q.x, z: q.z, ry: Math.atan2(q.dz, -q.dx) }; }) };
// Other people's warehouses and factories: containers come from the port to them, or go from them to the port.
export const HUBS = SITES.filter((o) => o.kind === 'wh').map((o, i) => Object.assign(o, { id: ['cakung', 'cilincing', 'papanggo', 'pulo'][i], gate: { e: o.e, s: o.s }, docks: [-2, -1, 0, 1, 2].map((k) => at(o, k * (o.w - 6) / 9, o.d / 2 - o.yard + 8.6)) }));
// Where a trailer that brings a box back to the terminal is met: in the lane that leads in, its cab just past the booth under the canopy.
const inn = gate.L - 36.6, way = gate.at(inn, -gate.lane(0)); export const GATEIN = { id: 'gatein', kind: 'port', name: PORT.name, lane: true, e: gate, s: inn, gate: { e: gate, s: inn }, x: way.x + way.dz * 9, z: way.z - way.dx * 9, max: 5, bay: { x: way.x, z: way.z, ry: Math.atan2(-way.dz, way.dx), l: 20, w: 4.4 } };
export const spot = (id) => (id === 'port' ? GATEIN : byId[id]);                                                     // any place a job can name
byId.dc = DEPOT; for (const o of [...OUTLETS, ...HUBS]) byId[o.name] = byId[o.id] = o;                                                       // the story calls outlets by name

// Trees, lamps, poles and parked cars give way to every turn at a junction and every path in or out of a bay.
export const cleared = (() => {
  const C = 4, h = new Map(), key = (x, z) => Math.floor(x / C) * 8192 + Math.floor(z / C), add = (P) => { for (let i = 0; i < P.length - 1; i++) { const [a, b] = P[i], [c, d] = P[i + 1], n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / 1.2)); for (let k = 0; k <= n; k++) { const x = a + (c - a) * k / n, z = b + (d - b) * k / n, q = key(x, z); let l = h.get(q); if (!l) h.set(q, l = []); l.push([x, z]); } } };
  for (const o of SITES) for (const dir of [1, -1]) { add(approach(o, dir).pts); const q = o.e.at(o.s), to = Math.max(o.e.ta, Math.min(o.e.L - o.e.tb, o.s + dir * 60)), ry = Math.atan2(-q.dz * dir, q.dx * dir); if ((to - o.s) * dir > 14) for (const p of o.docks ? [{ ...o.bay, ry }, ...o.docks] : [{ ...o.bay, ry }]) add(lineFor([{ e: o.e, from: o.s, to }], p).P); }
  for (const n of nodes) for (const a of n.A) for (const b of n.A) if (a !== b && a.e !== b.e) { const out = (e, far) => (e.a === n ? (far ? Math.min(e.L, e.ta + 34) : 0) : far ? Math.max(0, e.L - e.tb - 34) : e.L); add(lineFor([{ e: a.e, from: out(a.e, 1), to: out(a.e, 0) }, { e: b.e, from: out(b.e, 0), to: out(b.e, 1) }]).P); }
  const hit = (x, z, r) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const p of h.get(key(x + i * C, z + j * C)) || []) if (Math.hypot(p[0] - x, p[1] - z) < r) return true; return false; }, sweep = (list, f) => { let k = 0; for (const o of list) if (f(o)) list[k++] = o; const n = list.length - k; list.length = k; return n; };
  const out = [sweep(TREES, (t) => t.t === 'semak' || !hit(t.x, t.z, 2.05 + .24 * t.s)), sweep(LAMPS, (l) => l.arms === 4 || !hit(l.x, l.z, 1.95)), sweep(PARKED, (p) => !hit(p.x, p.z, 1.5 + p.l / 2))]; let poles = 0; for (const r of POLES) poles += sweep(r, (p) => !hit(p[0], p[1], 2)); sweep(POLES, (r) => r.length > 1); return [...out, poles];
})();

// ---- fleet: real dimensions in metres; payload and volume follow common Indonesian rate cards (see README) ----
export const FLEET = {
  mpv:     { cls: 1, kg: 700,   m3: 3.2, top: 27, acc: 5.6, base: 2.7, len: 4.45, wide: 1.72, cost: 2.2, fixed: 18, grip: 6.4 },
  cde:     { cls: 2, kg: 2200,  m3: 9,   top: 24.5, acc: 4.5, base: 3.85, len: 6, wide: 1.95, cost: 3.1, fixed: 28, grip: 5.4 },
  cdd:     { cls: 3, kg: 4500,  m3: 16,  top: 23, acc: 3.9, base: 4.7, len: 7.4, wide: 2.2, cost: 4.2, fixed: 42, grip: 5 },
  wingbox: { cls: 4, kg: 15000, m3: 45,  top: 21, acc: 2.9, base: 7.6, len: 11.9, wide: 2.5, cost: 6.6, fixed: 80, grip: 4.4 },
  trailer: { cls: 5, kg: 28000, m3: 33,  top: 19.5, acc: 2.4, base: 3.3, len: 5.9, wide: 2.5, cost: 7.8, fixed: 95, grip: 4 },
};
export const VEHICLES = Object.keys(FLEET);

// ---- distances --------------------------------------------------------------------------------------------
const memo = new Map(); const from = (o) => { let s = memo.get(o.id); if (!s) memo.set(o.id, s = spread(o.gate || { e: o.e, s: o.s })); return s; };
export const metres = (a, b) => cost(from(a), b.bay ? b : { ...b.gate });                                           // driving distance in game metres
export const KM = .005;                                                                                             // the map is 1:5, so one metre here stands for five
export const spotOf = (x, z) => { const n = nearest(x, z); return { e: n.e, s: n.s }; };

// ---- orders -----------------------------------------------------------------------------------------------
export const RETAIL = {
  mini:  { goods: ['drinks', 'snacks', 'household', 'noodles'], cartons: [40, 130], kg: 9.5, m3: .034, pay: .9 },
  resto: { goods: ['frozen', 'vegetables', 'coffee'], cartons: [14, 46], kg: 11, m3: .036, pay: 2.4, cold: .6 },
  super: { goods: ['drinks', 'household', 'frozen', 'snacks'], cartons: [120, 280], kg: 9, m3: .036, pay: .72 },
  hyper: { goods: ['drinks', 'household', 'noodles', 'snacks'], cartons: [480, 900], kg: 9, m3: .036, pay: .5 },
  mall:  { goods: ['apparel', 'shoes', 'toys', 'electronics'], cartons: [110, 300], kg: 6.4, m3: .046, pay: .95 },
};
export function makeOrders(seed, n = 6) {
  const r = new Rng(seed), near = OUTLETS.filter((o) => metres(DEPOT, o) < 1500), pick = r.shuffle(near), list = [], mall = r.pick(near.filter((o) => o.kind === 'mall'));
  if (mall && !pick.slice(0, n).includes(mall) && r.chance(.7)) pick.unshift(mall);
  for (const o of pick.slice(0, n)) {
    const R = RETAIL[o.kind], goods = r.pick(R.goods), cartons = r.int(R.cartons[0], R.cartons[1]), far = metres(DEPOT, o);
    list.push({ id: o.id, outlet: o.id, goods, cold: goods === 'frozen' || goods === 'vegetables', cartons, kg: Math.round(cartons * R.kg * r.range(.9, 1.1)), m3: Math.round(cartons * R.m3 * r.range(.92, 1.08) * 10) / 10, stock: r.int(4, 38), due: Math.round(50 + far * .15 + r.range(0, 80)), pay: Math.round(cartons * R.pay + 40 + far * .16) });
  }
  return list;
}

// Can this truck do these drops? Says why not, because "no" without a reason teaches nothing.
export function check(vehicle, orders) {
  const v = FLEET[vehicle], kg = orders.reduce((a, o) => a + o.kg, 0), m3 = orders.reduce((a, o) => a + o.m3, 0), bad = orders.filter((o) => byId[o.outlet].max < v.cls).map((o) => o.id);
  return { kg, m3: Math.round(m3 * 10) / 10, fill: Math.max(kg / v.kg, m3 / v.m3), byWeight: kg / v.kg > m3 / v.m3, tooBig: bad, ok: orders.length > 0 && !bad.length && kg <= v.kg && m3 <= v.m3 };
}
export function trip(vehicle, orders, start = DEPOT) {              // length in game metres and running cost, in the given order
  let at = start, d = 0; const legs = []; for (const o of orders) { const u = spot(o.outlet), h = metres(at, u); legs.push(h); d += h; at = u; }
  const v = FLEET[vehicle], km = Math.round(d * KM * 10) / 10; return { metres: d, km, legs, cost: Math.round(v.fixed + km * v.cost * 4) };
}
const orderings = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => orderings([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));

// The planner tries every vehicle, every set of up to three drops and every sequence, and keeps the plan
// that earns the most per kilometre without breaking a site rule or a deadline. Small enough to brute-force honestly.
export const eta = (metres) => 14 + metres * .108;                                                                  // measured: bends, lights and traffic included
export function planTrip(orders, max = 3) {
  let best = null; const n = orders.length, sets = [];                       // two drops or more whenever one truck can take them
  for (let i = 0; i < n; i++) { sets.push([i]); for (let j = i + 1; j < n; j++) { sets.push([i, j]); for (let k = j + 1; k < n && max > 2; k++) sets.push([i, j, k]); } }
  for (const s of sets) {
    const group = s.map((i) => orders[i]), v = VEHICLES.find((x) => x !== 'trailer' && check(x, group).ok); if (!v) continue;   // smallest truck that fits
    for (const seq of orderings(group)) {
      const t = trip(v, seq); let clock = 0, late = 0; seq.forEach((o, i) => { clock += eta(t.legs[i]); if (clock > o.due - 6) late++; });
      const pay = seq.reduce((a, o) => a + o.pay, 0), home = metres(byId[seq.at(-1).outlet], DEPOT), score = (pay * (1 - late * .5) - t.cost) / ((t.metres + home) / 40 + 4);   // the empty way back counts too
      const keep = score + (seq.length > 1 ? 30 : 0) - late * 20; if (!best || keep > best.keep) best = { vehicle: v, orders: seq, score, keep, late, ...t, fill: check(v, seq).fill, pay };
    }
  }
  return best;
}
