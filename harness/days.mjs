// What the control tower is worth: the same sixty mornings, answered in different ways. Prints the table that stands in the README.
//   node harness/days.mjs   or a day number behind it
import { Tower } from '../site/js/sim/tower.js';

const day = +process.argv[2] || 5, N = 60, WAIT = 3, low = (C, f) => C.opt.reduce((m, o, i) => (f(o) < f(C.opt[m]) ? i : m), 0);
// what a planner does without being asked: another truck, a word to the customer, a truck from outside
const ahead = (T) => { for (const j of T.jobs) { if (j.done != null) continue; const s = T.slack(j); if (s >= 3) continue; const o = T.other(j); if (o && o.win > 8) T.swap(j); else if (j.kind !== 'exp' && !j.told) T.tell(j); else if (s < -4 && T.ready(j) - T.now > 18 && !j.truck.hired) T.hire(j); } };
const run = (seed, answer, more, fix) => { const T = new Tower({ day, seed, fix }); while (!T.over) { T.tick(); if (answer) for (const C of T.open) if (T.now - C.t0 > WAIT) T.decide(C, answer(T, C)); if (more && Math.round(T.now * 10) % 20 === 0) more(T); } return T.summary(); };
const best = (T, C) => T.best(C), rows = [['Nobody answers', null], ['Any answer, picked by chance', (T, C) => Math.floor(C.odd * 97) % C.opt.length], ['Always the fastest way out', (T, C) => low(C, (o) => o.m)], ['Always the cheapest way out', (T, C) => low(C, (o) => o.c)], ['The way out that costs least in the end', best], ['The same, and planning ahead', best, ahead], ['The same, with four improvements in place', best, ahead, ['pre', 'p2h', 'geo', 'tri']]];
console.log(`Day ${day}, average of ${N} mornings\n`); console.log('| | On time in full | Extra cost | Rules broken | Calls |\n|---|---|---|---|---|');
for (const [name, a, m, fix] of rows) { let o = 0, c = 0, f = 0, k = 0; for (let s = 1; s <= N; s++) { const r = run(s, a, m, fix); o += r.otif; c += r.cost; f += r.fouls; k += r.calls; } console.log(`| ${name} | ${Math.round(o / N)}% | $${Math.round(c / N)} | ${(f / N).toFixed(1)} | ${(k / N).toFixed(1)} |`); }
