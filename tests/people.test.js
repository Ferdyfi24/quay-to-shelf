import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import * as THREE from '../site/js/vendor/three.js';
import { CLIPS, KITS, Frame, look } from '../site/js/city/folk.js';
import { Fall, boxes } from '../site/js/city/fall.js';
import { People } from '../site/js/city/people.js';
import { Rng } from '../site/js/sim/rng.js';

const bin = readFileSync(new URL('../site/assets/people.bin', import.meta.url)), info = JSON.parse(bin.subarray(4, 4 + bin.readUInt32LE(0))), frames = info.cast.map((c) => new Frame(c.joints, info.parent)), up = (q) => new THREE.Vector3(0, 1, 0).applyQuaternion(q);
test('eight figures, each with a face, clothes and shoes, near and far', () => {
  assert.deepEqual(info.cast.map((c) => c.name), KITS); for (const c of info.cast) for (const [i, l] of c.lods.entries()) { const at = 4 + bin.readUInt32LE(0) + l.v, parts = new Set(); for (let v = 0; v < l.n; v++) parts.add(bin.readUInt8(at + v * 24 + 6)); assert.ok(parts.has(0) && parts.has(2) && parts.has(4), `${c.name} ${i}: ${[...parts]}`); assert.ok(l.k / 3 < (i ? 640 : 2900), `${c.name} is too heavy: ${l.k / 3}`); }
  for (let n = 0; n < 200; n++) { const w = look(n); assert.ok(KITS[w.kit] && w.size > .9 && w.size < 1.1); assert.deepEqual(look(n), w); }
});
test('feet stay on the ground they step on', () => {
  const src = readFileSync(new URL('../site/js/city/people.js', import.meta.url), 'utf8'), WALK = JSON.parse(src.match(/WALK = (\[[^\]]+\])/)[1].replace(/(?<=\[|, )\./g, '0.')); frames.forEach((f, k) => { const [n, go] = CLIPS.walk, P = []; for (let i = 0; i < n; i++) { f.solve(go(i / n)); P.push([f.P[13].x, f.P[13].y, f.P[16].y]); assert.ok(Math.min(f.P[13].y, f.P[16].y) > .03 && Math.min(f.P[13].y, f.P[16].y) < .14); } let d = 0, m = 0; for (let i = 1; i < n; i++) if (P[i][1] < P[i][2] && P[i - 1][1] < P[i - 1][2]) { d += (P[i - 1][0] - P[i][0]) * n; m++; } assert.ok(Math.abs(d / m - WALK[k]) < .04, `${KITS[k]}: a stride of ${(d / m).toFixed(2)} m drawn as ${WALK[k]}`); });
});
test('whoever is hit falls like a body with bones, and comes to rest', () => {
  const r = new Rng(5); let odd = 0; for (let i = 0; i < 96; i++) {
    const f = frames[i % 8]; f.solve(CLIPS[r.chance(.7) ? 'walk' : 'idle'][1](r.next())); const v = r.range(2, 15), off = r.range(-1.25, 1.25), k = { x: -3.9, z: 0, fx: 1, fz: 0, v, f: { len: 7.3, wide: 2.2 } }, F = new Fall(f, 0, 0, off, r.range(0, 6.28), 1).free(boxes(k)); F.max = v * 1.25 + 2.5; F.push(v * .7, .2 + Math.min(.9, v * .06), 0, Math.max(-1.8, Math.min(1.8, -off * .6)));
    let t = 0; while (!F.rest && t < 9) { k.v = Math.max(0, k.v - .1); F.step(.016, boxes(k), () => 0); k.x += k.v * .016; t += .016; for (let q = 0; q < 15; q++) assert.ok(F.X[q * 3 + 1] > 0 && F.X[q * 3 + 1] < 3, 'through the ground or into the sky'); }
    assert.ok(F.rest && t < 8, `still moving after ${t.toFixed(1)} s`); const front = k.x + 3.65; assert.ok(F.X[0] > front - .1 || Math.abs(F.X[2]) > 1.1, 'under the truck'); assert.ok(F.X[0] < v * v / 9 + 4, `thrown ${F.X[0].toFixed(1)} m at ${v.toFixed(1)} m/s`); for (const [a, b, d] of F.sticks) { const l = Math.hypot(F.X[a * 3] - F.X[b * 3], F.X[a * 3 + 1] - F.X[b * 3 + 1], F.X[a * 3 + 2] - F.X[b * 3 + 2]); assert.ok(Math.abs(l - d) < .03, 'a bone changed its length'); }
    F.frame(F.X[0], 0, F.X[2]); if (up(F.R[0]).angleTo(up(F.R[2])) > 1.35 || (F.X[1] + F.X[4]) / 2 > .4) odd++; } assert.ok(odd < 5, `${odd} strange poses`);
});
test('the horn saves the one who is looking at a phone, and people come to help the one it does not', () => {
  const run = (horn) => { let fell = 0, helped = 0, sat = 0; for (let s = 0; s < 8; s++) { const X = s % 2 ? -20 : 150, Z = (s % 2 ? 60 : 330) + s * 40, P = new People({ hi: true, mat: null, folk: { frame: (k) => frames[k], hold: () => 1, release() {}, write() {} } }, 90, X, Z, s + 2); P.step(.05, 0, X, Z, [], [], false, 0); const p = P.P.find((q) => q.on && q.text && q.mode === 'walk'); if (!p) continue; const k = { x: p.x - Math.cos(p.ry) * -26, z: p.z + Math.sin(p.ry) * -26, ry: p.ry + Math.PI, v: 13, lat: 0, f: { len: 7.3, wide: 2.2 }, get fx() { return Math.cos(this.ry); }, get fz() { return -Math.sin(this.ry); } }; for (let t = 0; t < 14; t += .05) { if (fell && P.down[0]) k.v = Math.max(0, k.v - .35); k.x += k.fx * k.v * .05; k.z += k.fz * k.v * .05; P.step(.05, t, X, Z, [k], [], horn && t < 1, 0); if (P.falls.some((F) => F.p === p)) fell++; if (P.P.some((q) => q.aid?.do === 'help')) helped = 1; if (P.down.some((F) => F.state === 'lie')) sat = 1; } } return { fell, helped, sat }; };
  const a = run(false), b = run(true); assert.ok(a.fell >= 2, `only ${a.fell} hit`); assert.ok(a.helped && a.sat); assert.equal(b.fell, 0);
});
