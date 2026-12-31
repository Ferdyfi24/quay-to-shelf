// A plain rule-based labour planner. It is the yardstick on the report ("the planner got 17 of 19"),
// the hint in the first shifts, and the player that balances every level in the tests.
import { STATIONS, ST } from './config.js';

const ROUTE = { ship: 0, lift: 0, drive: .5, yard: 1, haul: 1, lane: 1.6, scan: 1.8, hold: 2, load: 2.2, wagon: 2.5, unload: 3, dry: 3.4, check: 3.6, truck: 4, dock: 4, strip: 4, rack: 5, pick: 5, stage: 6, van: 6 };
const STEP = [0, 1, 3, 3.5, 4, 5, 6]; // where each station sits along that route

// Work heading for each station, counting what is close more than what is far.
export function demand(sim) {
  const c = sim.cfg, time = [c.time.quay, c.time.yard, c.time.dry, c.time.check, c.time.inbound, c.time.pick, 130 / c.vanLoad], w = STATIONS.map(() => 0);
  for (const b of sim.boxes) {
    if (b.out || (b.st === 'ship' && b.ship !== sim.berth)) continue;
    const p = ROUTE[b.st];
    for (let s = 0; s < STATIONS.length; s++) {
      if (s === ST.check) { if (b.lane === 2 && p < 3.6) w[s] += time[s] * (b.st === 'dry' ? 1 : .6); continue; }
      const d = STEP[s] - p; if (d < 0 || (d === 0 && ['lift', 'haul', 'strip', 'pick', 'van'].includes(b.st))) continue;
      w[s] += time[s] * (d < .5 ? 1 : d < 1.2 ? .5 : d < 2.2 ? .22 : .05);
    }
  }
  return w;
}

// The best single crew move right now, or null if the line is balanced.
export function suggest(sim) {
  const w = demand(sim), cap = sim.cfg.max, have = STATIONS.map((_, s) => sim.planned(s));
  let to = -1, best = 0;
  for (let s = 0; s < STATIONS.length; s++) { if (have[s] >= cap[s]) continue; const v = w[s] / (have[s] + .35); if (v > best) { best = v; to = s; } }
  if (to < 0 || best < 25) return null;
  if (sim.standby) return { a: 'crew', from: -1, to };
  const from = donor(sim, to, w); if (from == null) return null;
  const pain = w[from] / Math.max(.3, have[from] - .65);
  return best > pain * 1.35 + 15 ? { a: 'crew', from, to } : null;
}

// Who can spare a crew: idle hands first, then the station with the least work per head.
export function donor(sim, to, w = demand(sim)) {
  if (sim.standby) return -1;
  let from = null, low = Infinity;
  for (let s = 0; s < STATIONS.length; s++) { if (s === to || sim.staying(s) <= 0) continue; const v = w[s] / Math.max(.3, sim.planned(s) - .65) - (sim.idle(s) ? 60 : 0); if (v < low) { low = v; from = s; } }
  return from;
}

// How a careful clerk reads a flagged box: weight first, then what the picture says.
export function clerk(b) {
  if (Math.abs(b.kg / b.declaredKg - 1) > .045) return 2;
  const odd = b.ai[b.model].odd.reduce((a, o) => a + (o.c1 - o.c0), 0);
  return odd >= 2 && b.main !== undefined && b.match < 45 && odd < 9 ? 2 : 1;
}

export function autoplay(sim, { every = 10, desk = 25, think = true, thr } = {}) {
  if (thr) sim.act({ a: 'thr', v: thr });
  while (!sim.over) {
    if (think && sim.t % every === 0) { const m = suggest(sim); if (m) sim.act(m); }
    for (const b of sim.boxes) if (b.st === 'hold' && !b.decided && sim.t - b.t0 >= desk) sim.act({ a: 'desk', id: b.id, v: clerk(b) });
    if (think) for (const b of sim.boxes) if (b.cold && !b.prio && b.st === 'yard') sim.act({ a: 'prio', id: b.id });
    if (sim.scn.retrain) sim.act({ a: 'retrain' });
    sim.step();
  }
  return sim;
}
