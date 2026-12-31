// Turns a finished shift into the numbers an operations review would ask for.
import { STATIONS, MONEY, MIN_PER_TICK } from './config.js';
import { Sim, replay } from './engine.js';
import { clerk } from './planner.js';

// Each step of the chain: which states are waiting for it, which are work, which station owns it.
export const FLOW = [
  { id: 'unload',  wait: ['ship'], work: ['lift', 'drive'], st: 0 },
  { id: 'yard',    wait: ['yard'], work: ['haul'], st: 1 },
  { id: 'scan',    wait: ['lane', 'hold'], work: ['scan'], st: -1 },
  { id: 'rail',    wait: ['decided', 'wagon'], work: ['load', 'ride'], st: -1 },
  { id: 'dry',     wait: ['railhead'], work: ['unload'], st: 2 },
  { id: 'check',   wait: ['queue2'], work: ['check'], st: 3 },
  { id: 'inbound', wait: ['dry', 'dock'], work: ['truck', 'strip'], st: 4 },
  { id: 'pick',    wait: ['rack'], work: ['pick'], st: 5 },
  { id: 'van',     wait: ['stage'], work: ['van'], st: 6 },
];

export function report(sim) {
  const S = sim, B = S.boxes, c = S.cfg, m = S.meter, hours = (t) => t * MIN_PER_TICK / 60;
  const good = B.filter((b) => !b.bad), n = (o) => B.filter((b) => b.out === o).length;
  const count = { ontime: n('ontime'), late: n('late'), spoiled: n('spoiled'), left: B.filter((b) => b.out === 'left' && !b.bad).length, missed: n('missed'), seized: n('seized'), good: good.length, bad: B.length - good.length, boxes: B.length };
  const scanned = B.filter((b) => b.match !== undefined), flagged = scanned.filter((b) => !b.auto);
  const ai = { scanned: scanned.length, auto: scanned.filter((b) => b.auto).length, right: scanned.filter((b) => b.auto && !b.bad).length, slipped: scanned.filter((b) => b.auto && b.bad).length, hit: flagged.filter((b) => b.bad).length, alarm: flagged.filter((b) => !b.bad).length };
  ai.touchless = ai.scanned ? ai.auto / ai.scanned : 0;

  // time per step, waiting against working
  const steps = FLOW.map((f) => ({ id: f.id, st: f.st, wait: 0, work: 0, n: 0 })), by = Object.fromEntries(steps.map((s) => [s.id, s]));
  const add = (id, kind, d) => { by[id][kind] += d; };
  for (const b of B) {
    const z = b.stamps.concat([['end', b.done || S.t]]); let gone = false;
    for (let i = 0; i < z.length - 1; i++) {
      const [st, t0] = z[i], d = z[i + 1][1] - t0;
      if (st === 'ship') add('unload', 'wait', Math.max(0, d - S.scn.ships[b.ship].eta)); else if (st === 'lift' || st === 'drive') add('unload', 'work', d);
      else if (st === 'yard') add('yard', 'wait', d); else if (st === 'haul') add('yard', 'work', d);
      else if (st === 'lane' || st === 'hold') add('scan', 'wait', d); else if (st === 'scan') add('scan', 'work', d);
      else if (st === 'decided' || st === 'wagon') add('rail', 'wait', d); else if (st === 'load') add('rail', 'work', d);
      else if (st === 'ride') { add('rail', 'work', Math.min(d, c.ride)); add('dry', 'wait', Math.max(0, d - c.ride)); gone = true; }
      else if (st === 'unload') add('dry', 'work', d);
      else if (st === 'dry') add(z[i + 1][0] === 'check' || (b.lane === 2 && !b.out) ? 'check' : 'inbound', 'wait', d);
      else if (st === 'check') add('check', 'work', d); else if (st === 'truck' || st === 'strip') add('inbound', 'work', d); else if (st === 'dock') add('inbound', 'wait', d);
      else if (st === 'rack') add('pick', 'wait', d); else if (st === 'pick') add('pick', 'work', d); else if (st === 'stage') add('van', 'wait', d); else if (st === 'van') add('van', 'work', d);
    }
  }
  const N = B.length; for (const s of steps) { s.wait = hours(s.wait / N); s.work = hours(s.work / N); }
  const work = steps.reduce((a, s) => a + s.work, 0), wait = steps.reduce((a, s) => a + s.wait, 0);
  // waiting for a train to fill is partly by design, so rail only counts as the jam when it is far ahead
  const jam = steps.slice(1).reduce((a, s) => (s.wait * (s.id === 'rail' ? .5 : 1) > a.wait * (a.id === 'rail' ? .5 : 1) ? s : a));

  const time = (b, name) => { const s = b.stamps.find((x) => x[0] === name); return s && s[1]; };
  const port = B.filter((b) => b.left), shelf = B.filter((b) => b.done);
  const dwell = port.length ? hours(port.reduce((a, b) => a + b.left - time(b, 'drive'), 0) / port.length) : 0;
  const lead = shelf.length ? hours(shelf.reduce((a, b) => a + b.done - time(b, 'lift'), 0) / shelf.length) : 0;

  const M = MONEY, crewN = S.scn.crew.reduce((a, b) => a + b, 0), len = (S.scn.length || 1600);
  const cost = { crew: Math.round(crewN * hours(len) * M.crewHour), moves: S.trips * M.train + S.vans * M.van, checks: S.checks * M.check, reshuffle: S.reshuffles * M.reshuffle, overstay: Math.round(S.overstay * M.overstay / 10), fines: count.missed * M.fine - count.spoiled * M.spoiled };
  const revenue = count.ontime * M.onTime + count.late * M.late + count.seized * M.seized, total = Object.values(cost).reduce((a, b) => a + b, 0);
  const out = Math.max(1, count.ontime + count.late + count.missed);
  const kpi = {
    otif: Math.round(count.ontime / Math.max(1, good.length) * 100), dwell: Math.round(dwell * 10) / 10, lead: Math.round(lead * 10) / 10, yorPeak: Math.round(m.peak * 100), yorAvg: Math.round(m.yor / S.t * 100),
    flow: Math.round(work / (work + wait) * 100), crewUse: Math.round(m.busy.reduce((a, b) => a + b, 0) / Math.max(1, m.paid.reduce((a, b) => a + b, 0)) * 100), costPerBox: Math.round((total - cost.fines) / out), margin: revenue - total, revenue, cost: total,
  };
  const g = S.scn.goal, stars = [kpi.otif >= g.otif, count.missed === 0 && count.spoiled === 0, kpi.dwell <= g.dwell && port.length > 0];
  return { count, ai, steps, jam: jam.id, kpi, cost, stars, track: m.track, use: m.busy.map((b, s) => (m.paid[s] ? b / m.paid[s] : 0)) };
}

// Digital twin: play the same shift again with one thing changed. Crew moves stay as the player made them.
// Desk calls are matched by box, because a box may reach the desk earlier or later than it did the first time.
export function whatIf(scn, log, upgrade) {
  const calls = new Map(), first = replay(scn, log);
  for (const a of log) if (a.a === 'desk') { const b = first.boxes[a.id], h = b.stamps.find((x) => x[0] === 'hold'); calls.set(a.id, { v: a.v, wait: Math.max(5, a.t - (h ? h[1] : a.t)) }); }
  const desk = (sim) => { for (const b of sim.boxes) if (b.st === 'hold' && !b.decided) { const k = calls.get(b.id); if (sim.t - b.t0 >= (k ? k.wait : 30)) sim.apply({ a: 'desk', id: b.id, v: k ? k.v : clerk(b) }); } };
  const twin = { ...scn, upgrades: [...scn.upgrades, upgrade] };
  return report(replay(twin, log.filter((a) => a.a !== 'desk'), { desk }));
}
export { Sim, replay };
