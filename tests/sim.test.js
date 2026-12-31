import test from 'node:test'; import assert from 'node:assert/strict';
import { Sim, replay } from '../site/js/sim/engine.js';
import { LEVELS, containerNo, dailyLevel } from '../site/js/sim/levels.js';
import { autoplay } from '../site/js/sim/planner.js';
import { report, whatIf } from '../site/js/sim/report.js';
import { shift } from './support/shift.js';

const print = (s) => JSON.stringify([s.t, s.crew, s.trips, s.vans, s.checks, s.boxes.map((b) => [b.out, b.done, b.stamps])]);

test('container numbers carry the ISO 6346 check digit', () => {
  assert.equal(containerNo('CSQU', 305438), 'CSQU 305438 3');                                                   // the example in the standard
  assert.equal(containerNo('QTSU', 270101), 'QTSU 270101 9');                                                     // the one painted on the menu
});
test('a shift is its list of actions: the same list gives the same shift, tick for tick', () => {
  for (const { id } of LEVELS) { const { scn } = shift(id), a = autoplay(new Sim(scn)), b = replay(scn, a.log); assert.equal(print(b), print(a), id); assert.deepEqual(report(b).kpi, report(a).kpi); }
});
test('no box is lost: every one ends on a shelf, seized, late, spoiled, missed or still in the port', () => {
  for (const { id } of LEVELS) { const c = report(autoplay(new Sim(shift(id).scn))).count; assert.equal(c.ontime + c.late + c.spoiled + c.left + c.missed + c.seized, c.boxes, id); }
});
test('levels are fair: a tidy planner reaches the goal, doing nothing does not', () => {
  for (const { id } of LEVELS) {
    const { level, scn } = shift(id), good = report(autoplay(new Sim(scn))).kpi, idle = report(autoplay(new Sim(scn), { think: false, desk: 60 })).kpi;
    assert.ok(good.otif >= level.goal.otif, `${id}: planner ${good.otif}%`); assert.ok(idle.otif < good.otif, `${id}: idle ${idle.otif}%`); assert.ok(good.margin > idle.margin, id);
  }
});
test('the daily ship is the same for everybody and different every day', () => {
  assert.deepEqual(dailyLevel('2027-03-05'), dailyLevel('2027-03-05')); assert.notEqual(dailyLevel('2027-03-05').seed, dailyLevel('2027-03-06').seed);
  for (const d of ['2027-01-01', '2027-06-15', '2027-12-31']) { const { level, scn } = shift(d); assert.ok(report(autoplay(new Sim(scn))).kpi.otif >= level.goal.otif, d); }
});
test('an improvement card replays your own shift and changes one thing', () => {
  const { level, scn } = shift('sat'), mine = autoplay(new Sim(scn), { every: 60 }); for (const u of level.offer) { const w = whatIf(scn, mine.log, u); assert.equal(w.count.boxes, scn.boxes.length); } assert.deepEqual(whatIf(scn, mine.log, level.offer[0]).kpi, whatIf(scn, mine.log, level.offer[0]).kpi);
});
