import test from 'node:test';
import assert from 'node:assert/strict';
import { KIT, PLACES } from '../site/js/ui/music.js';
import { raw, RATE } from '../site/js/ui/hear.js';

test('every place in the game has its own arrangement, and every bar is sixteen steps long', () => {
  for (const k of ['menu', 'way', 'crane', 'fork', 'drive', 'race', 'control', 'tower']) {
    const P = PLACES[k]; assert.ok(P, k); assert.ok(P.bpm > 60 && P.bpm < 140, k + ' tempo');
    for (const part of ['box', 'lock', 'tick', 'air', 'roll', 'bass', 'beep', 'stab']) if (P[part]) { assert.equal(P[part].length, 16, k + ' ' + part); assert.match(P[part], /^[x.]+$/, k + ' ' + part); }
    assert.equal(P.prog.length, 4, k); for (const [root, kind] of P.prog) { assert.ok(root >= 0 && root < 12); assert.equal(kind[2], 7); }
  }
});

test('the drum kit of steel, air and relays is clean: no silence, nothing above full scale, no click at the end', () => {
  for (const [k, f] of Object.entries(KIT)) {
    const d = f(); let peak = 0; for (const x of d) { assert.ok(Number.isFinite(x), k); peak = Math.max(peak, Math.abs(x)); }
    assert.ok(peak > .5 && peak <= 1, `${k} peaks at ${peak}`); assert.ok(Math.abs(d.at(-1)) < .02, k + ' ends with a click'); assert.ok(Math.abs(d[0]) < .7, k + ' starts with a jump');
  }
});

test('the two engines that play notes loop without a seam', () => {
  for (const k of ['diesel', 'elec']) { const d = raw(k), jump = Math.abs(d[0] - d.at(-1)); let step = 0; for (let i = 1; i < d.length; i++) step = Math.max(step, Math.abs(d[i] - d[i - 1])); assert.ok(d.length > RATE / 2, k); assert.ok(jump <= step * 1.5 + 1e-6, `${k}: ${jump} at the seam, ${step} elsewhere`); }
});
