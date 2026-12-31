import test from 'node:test'; import assert from 'node:assert/strict';
import { sun, riseSet, dayOf, moonAge, hhmm } from '../site/js/gfx/sun.js';
import { shower } from '../site/js/gfx/sky.js';
import { busy } from '../site/js/city/physics.js';

const min = (s) => { const [h, m] = s.split(':').map(Number); return h * 60 + m; }, day = (y, m, d) => dayOf(new Date(y, m - 1, d));
test('the sun rises and sets over Tanjung Priok when it really does', () => { // right-hand times from PyEphem 4, for 6.135 S 106.89 E
  for (const [d, up, down] of [[day(2026, 12, 31), '05:41', '18:10'], [day(2027, 3, 21), '05:56', '18:03'], [day(2027, 6, 21), '06:01', '17:47'], [day(2027, 9, 23), '05:42', '17:48'], [day(2027, 11, 1), '05:26', '17:46']]) { const [a, b] = riseSet(d); assert.ok(Math.abs(a * 60 - min(up)) < 3, `${hhmm(a)}, not ${up}`); assert.ok(Math.abs(b * 60 - min(down)) < 3, `${hhmm(b)}, not ${down}`); }
});
test('the sun climbs until noon, stands nearly overhead twice a year, and is gone at night', () => {
  for (let d = 1; d < 366; d += 9) { let was = -99, top = -99; for (let h = 5; h < 11.4; h += .2) { const e = sun(d, h).el; assert.ok(e > was); was = e; } for (let h = 11; h < 13; h += .05) top = Math.max(top, sun(d, h).el); assert.ok(top > 60 && top <= 90); assert.ok(sun(d, 0).el < -50); } assert.ok(Math.max(...[60, 63, 66, 69].map((d) => sun(d, 12.05).el)) > 86);
});
test('morning light comes from the sea side of the east, evening light from the west', () => { for (const d of [10, 100, 172, 250, 355]) { const am = sun(d, 7).az, pm = sun(d, 17).az; assert.ok(Math.min(am, 360 - am) < 27); assert.ok(Math.abs(pm - 180) < 27); } });
test('showers: the same for everybody, more in January than in July, mostly in the afternoon', () => {
  const hours = (d0, d1) => { let n = 0; for (let s = 1; s < 60; s++) for (let d = d0; d < d1; d++) for (let h = 0; h < 24; h += .5) n += shower(s, d, h); return n; }; assert.equal(shower(7, 20, 15), shower(7, 20, 15)); assert.ok(hours(10, 30) > 3 * hours(190, 210)); let am = 0, pm = 0; for (let s = 1; s < 200; s++) for (let h = 0; h < 12; h += .5) { am += shower(s, 20, h); pm += shower(s, 20, h + 12); } assert.ok(pm > am);
});
test('streets empty at three at night and fill up when offices open and close', () => { assert.ok(busy(3) < .25 && busy(7.5) > .95 && busy(17.5) > .95 && busy(12) < busy(8)); for (let h = 0; h < 24; h += .1) assert.ok(Math.abs(busy(h) - busy(h + .1)) < .05); });
test('the moon comes back after twenty-nine and a half days', () => { const a = moonAge(new Date(Date.UTC(2027, 0, 1))), b = moonAge(new Date(Date.UTC(2027, 0, 1) + 29.530588853 * 864e5)); assert.ok(Math.abs(a - b) < 1e-6); });
