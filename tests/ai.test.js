import test from 'node:test'; import assert from 'node:assert/strict';
import { evaluate } from '../training/evaluate.mjs';
import { models } from './support/shift.js';
import M from '../site/js/ai/metrics.js';

const row = (e, T = 80) => { const q = e.at(T); return [T, +(q.recall * 100).toFixed(1), +(q.falseAlarm * 100).toFixed(1), Math.round(q.touchless * 100)]; };

test('the numbers in the game and the README can be reproduced', () => { assert.deepEqual(row(evaluate(models.v1, { n: 3000 })), M.v1.known[3]); assert.deepEqual(row(evaluate(models.v2, { n: 3000, fresh: true, seed: 990002 })), M.v2.fresh[3]); });
test('new goods confuse version 1, and version 2 was trained on them', () => { const a = evaluate(models.v1, { n: 800, fresh: true, seed: 5 }).at(80), b = evaluate(models.v2, { n: 800, fresh: true, seed: 5 }).at(80); assert.ok(a.falseAlarm > .08, String(a.falseAlarm)); assert.ok(b.falseAlarm < .02, String(b.falseAlarm)); assert.ok(b.recall > .95, String(b.recall)); });
test('raising the release line never catches less and never stops fewer good boxes', () => { const e = evaluate(models.v1, { n: 800, seed: 6 }); let r = 0, f = 0; for (const T of [30, 50, 70, 80, 90, 98]) { const q = e.at(T); assert.ok(q.recall >= r && q.falseAlarm >= f); r = q.recall; f = q.falseAlarm; } });
