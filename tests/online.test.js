import test from 'node:test'; import assert from 'node:assert/strict';
import { serve } from './support/realtime.js';
import { join, shape } from '../site/js/net/room.js';
import { channel } from '../site/js/net/realtime.js';
import { clean, nick, tag, newCode, readCode } from '../site/js/net/names.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
test('rooms: people see each other, only the host starts, latecomers get the next room', async () => {
  const net = await serve(), url = `http://127.0.0.1:${net.port}`, all = [], enter = (id) => { const got = { s: [], ev: [] }, r = join('race', { id, name: id }, { full: 4, state: (f, d) => got.s.push([f, d]), event: (k, d, f) => got.ev.push([k, f, d]), leave: (f) => got.ev.push(['left', f]) }, { url, key: 'pk' }); all.push(r); return Object.assign(r, { got }); };
  try {
    const A = enter('ayu1'); await wait(200); const B = enter('budi'), C = enter('citra'); await wait(700); assert.deepEqual(B.people().map((p) => p.id), A.people().map((p) => p.id)); assert.equal(A.people().length, 3); assert.ok(A.host() && !B.host());
    B.event('start', { seed: 1, who: [] }); A.event('start', { seed: 7, who: A.people() }); await wait(120); assert.deepEqual(A.got.ev, []); assert.deepEqual(C.got.ev.map((e) => [e[0], e[1], e[2].seed]), [['start', 'ayu1', 7]]);
    for (const r of [A, B, C]) r.set({ busy: true }); A.send({ x: 1, z: 2 }); B.send({ x: 'far away', z: 1 }); await wait(120); assert.deepEqual(C.got.s, [['ayu1', { x: 1, z: 2 }]]);
    const D = enter('dodi'); await wait(2300); assert.deepEqual(D.people().map((p) => p.id), ['dodi']);
    net.cut(); await wait(1400); A.send({ x: 5 }); await wait(150); assert.equal(C.got.s.at(-1)[1].x, 5, 'back on the line after a cut'); B.close(); await wait(200); assert.deepEqual(A.got.ev.at(-1), ['left', 'budi']);
    assert.equal(A.pace(), 200); await assert.rejects(channel(url, 'wrong', 'x', () => {}), /Unauthorized/);
  } finally { for (const r of all) r.close(); await wait(100); net.close(); }
});
test('messages from strangers are taken apart before they are believed', () => {
  const ok = { f: 'ayu1', k: 's', d: { x: 1 } }; assert.deepEqual(shape(ok), ok);
  for (const m of [null, 'x', { ...ok, f: '<b>' }, { ...ok, k: 'constructor' }, { ...ok, d: { x: NaN } }, { ...ok, d: { x: 1e99 } }, { f: 'ayu1', k: 'fin', d: { time: 1 } }, { f: 'ayu1', k: 'start', d: { seed: 1, who: Array(9).fill({ id: 'aaa' }) } }]) assert.equal(shape(m), null);
  assert.equal(shape({ f: 'ayu1', k: 'hi', d: { since: 1, name: '<img src=x>' } }).d.name, 'img srcx');
});
test('names are short, plain and polite', () => { assert.equal(clean('  Ferdy   F. '), 'Ferdy F.'); assert.equal(clean('Dewi 🙂'), 'Dewi'); assert.equal(clean('K0nt0l'), ''); assert.equal(clean('Asus Niger'), 'Asus Niger'); assert.equal(nick('', 'ab12'), 'Player AB'); });
test('codes and tags can be read out loud and typed back', () => {
  const seen = new Set(); for (let i = 0; i < 400; i++) { const k = i % 2 ? 'port' : 'race', c = newCode(k); seen.add(c); assert.match(c, /^[RP][A-HJKMNP-Z2-9]{4}$/); assert.equal(c[0], k === 'port' ? 'P' : 'R'); assert.equal(readCode(` ${c.slice(0, 2).toLowerCase()} ${c.slice(2)}`), c); } assert.ok(seen.size > 390);
  for (const x of ['', null, 'R7K2', 'X7K2M', 'R7K2M9', 'ROOOO', 'R1111']) assert.equal(readCode(x), ''); assert.match(tag('ayu1'), /^[A-HJKMNP-Z2-9]{4}$/); assert.equal(tag('ayu1'), tag('ayu1')); assert.notEqual(tag('ayu1'), tag('ayu2'));
});
test('a room with a code: strangers stay out, a full room says so, latecomers wait for the next round', async () => {
  const net = await serve(), url = `http://127.0.0.1:${net.port}`, all = [], enter = (id, code) => { const got = [], r = join('race', { id, name: id }, { full: 2, code, event: (k, d, f) => got.push([k, f]), crowded: () => got.push(['crowded']) }, { url, key: 'pk' }); all.push(r); return Object.assign(r, { got }); };
  try {
    const A = enter('ayu1', 'R7K2M'); await wait(200); const B = enter('budi', 'R7K2M'), Z = enter('zaki'); await wait(400); assert.deepEqual(A.people().map((p) => p.id), ['ayu1', 'budi']); assert.deepEqual(Z.people().map((p) => p.id), ['zaki'], 'the open room does not see them');
    const C = enter('citra', 'R7K2M'); await wait(1800); assert.deepEqual(C.got, [['crowded']]); C.close(); await wait(200);
    for (const r of [A, B]) r.set({ busy: true }); await wait(150); const D = enter('dodi', 'R7K2M'); await wait(1800); assert.ok(D.people().some((p) => p.id === 'ayu1' && p.busy), 'stays and sees who is playing'); assert.ok(D.host(), 'the one who is not playing may start the next round');
  } finally { for (const r of all) r.close(); await wait(100); net.close(); }
});
