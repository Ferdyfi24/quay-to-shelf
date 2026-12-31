// Plays every shift with three kinds of player, to see that the levels are fair.
import v1 from '../site/js/ai/model-v1.js';
import { loadModel, scan } from '../site/js/ai/model.js';
import { LEVELS, dailyLevel, makeScenario, attachScans } from '../site/js/sim/levels.js';
import { Sim } from '../site/js/sim/engine.js';
import { report } from '../site/js/sim/report.js';
import { autoplay } from '../site/js/sim/planner.js';
import fs from 'node:fs';
const v2 = fs.existsSync(new URL('../site/js/ai/model-v2.js', import.meta.url)) ? (await import('../site/js/ai/model-v2.js')).default : v1;
const M = { v1: loadModel(v1), v2: loadModel(v2) };
const path = []; // upgrades picked so far, first offer each time
const row = (r) => `${String(r.kpi.otif).padStart(3)}%  late ${String(r.count.late).padStart(2)} left ${r.count.left} spoil ${r.count.spoiled} miss ${r.count.missed}/${r.count.bad}  dwell ${r.kpi.dwell.toFixed(1)}  lead ${r.kpi.lead.toFixed(1)}  yor ${r.kpi.yorPeak}%  flow ${r.kpi.flow}%  crew ${r.kpi.crewUse}%  $${r.kpi.margin}  cost/box ${r.kpi.costPerBox}  desk ${r.ai.hit}+${r.ai.alarm}  jam ${r.jam}  ${r.stars.map((x) => (x ? '*' : '.')).join('')}`;
for (const L of [...LEVELS, dailyLevel('2027-01-01'), dailyLevel('2027-01-02')]) {
  const scn = attachScans(makeScenario(L, L.upgrades || path.slice()), M, scan);
  console.log(`\n${L.id}  boxes ${L.boxes}  crew ${L.crew.reduce((a, b) => a + b)}  upgrades [${scn.upgrades}]`);
  console.log('  asleep ', row(report(autoplay(new Sim(scn), { think: false, desk: 60 }))));
  console.log('  slow   ', row(report(autoplay(new Sim(scn), { every: 80, desk: 50 }))));
  console.log('  planner', row(report(autoplay(new Sim(scn), {}))));
  if (L.offer.length) path.push(L.offer[0]);
}
