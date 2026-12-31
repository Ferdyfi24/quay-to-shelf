import test from 'node:test';
import assert from 'node:assert/strict';
import { Tower, dayPlan, newOn, worthDoing, FREIGHT, DOTS, legOf } from '../site/js/sim/tower.js';
import { CASES, KINDS, FIXES, CALLERS, DRIVERS } from '../site/js/sim/cases.js';
import { road, spotsAt } from '../site/js/city/convoy.js';
import { HUBS, OUTLETS, byId, metres, PORT } from '../site/js/city/map.js';
import { papersOf, PAPERS } from '../site/js/ui/forms.js';

const best = (T, C) => T.best(C), play = (o, how, wait = 3, each) => { const T = new Tower(o); while (!T.over) { T.tick(); if (how) for (const C of T.open) if (T.now - C.t0 > wait) T.decide(C, how(T, C)); each?.(T); } return T; };
const mean = (f, n = 24) => { let a = 0; for (let s = 1; s <= n; s++) a += f(s); return a / n; };

test('every call says who, what, where, what can be done, and what happens when nobody answers, in both languages', () => {
  const pair = (p, w) => { assert.ok(Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'string' && x.length), w); assert.ok(!/[—–]/.test(p.join('')), `${w}: long dash`); }; const left = new Set('{road} {truck} {box} {h1} {h2} {n1} {n2}'.match(/\{\w+\}/g));
  for (const k of KINDS) { const C = CASES[k]; pair(C.head, k); pair(C.say, k); pair(C.tip, k); assert.ok(C.ttl >= 8 && C.sev >= 1 && C.sev <= 4 && C.w > 0, k); assert.ok(['drv', 'shop', ...Object.keys(CALLERS)].includes(C.who), k); for (const s of [...C.say, ...C.opt.flatMap((o) => [...o.t, ...o.ok, ...(o.bad || [])])]) for (const m of s.match(/\{\w+\}/g) || []) assert.ok(left.has(m), `${k}: ${m}`);
    if (k === 'doc') continue; assert.equal(C.opt.length, 3, k); assert.ok(C.idle >= 0 && C.idle < 3, k); for (const o of C.opt) { pair(o.t, k); pair(o.ok, k); assert.ok(o.m >= 0 && o.c >= 0, k); if (o.p) { pair(o.bad, k); assert.ok(o.p < 1 && o.bm >= 0 && o.bc >= 0, k); } } }
  assert.ok(KINDS.length >= 30); assert.equal(new Set(DRIVERS).size, 10); for (const f in FIXES) for (const k in FIXES[f].cut) assert.ok(CASES[k], `${f} ${k}`);
});
test('breaking a rule is never the best way out, and leaving somebody hurt least of all', () => {
  let n = 0; for (let day = 1; day <= 6; day++) for (let seed = 1; seed < 30; seed++) play({ day, seed }, (T, C) => { const i = T.best(C); assert.ok(!C.opt[i].foul, C.k); if (C.k === 'hurt') { n++; assert.ok(C.opt[i].calm); } if (C.docs) assert.equal(i, C.docs.wrong); return i; }); assert.ok(n > 5);
});
test('the same day comes back the same, and a day ends', () => {
  const a = play({ day: 3, seed: 8 }, best), b = play({ day: 3, seed: 8 }, best); assert.deepEqual(a.summary(), b.summary()); assert.notDeepEqual(a.summary(), play({ day: 3, seed: 9 }, best).summary());
  const c = new Tower({ day: 3, seed: 8 }); for (let i = 0; !c.over; i++) { c.step(.013 * (1 + i % 9)); for (const C of c.open) if (c.now - C.t0 > 3) c.decide(C, best(c, C)); } assert.equal(c.summary().n, a.summary().n);
  for (let day = 1; day <= 9; day++) { const T = play({ day, seed: day * 7 }, null); assert.ok(T.now <= dayPlan(day).end + 1); }
});
test('promises can be kept: a day without calls is a perfect day', () => {
  for (let day = 1; day <= 7; day++) for (let seed = 1; seed < 12; seed++) { const T = new Tower({ day, seed }); for (const j of T.jobs) for (const s of j.st) s.q = []; while (!T.over) T.tick(); const s = T.summary(); assert.equal(s.otif, 100, `day ${day} seed ${seed}`); assert.equal(s.calls, 0); assert.equal(s.stars, 3); assert.ok(T.jobs.every((j) => j.log.length === j.st.length)); }
});
test('good decisions win, bad ones and silence lose', () => {
  for (const day of [1, 3, 5]) { const good = mean((seed) => play({ day, seed }, best).summary().otif), wild = mean((seed) => play({ day, seed }, (T, C) => Math.floor(C.odd * 97) % 3).summary().otif), mute = mean((seed) => play({ day, seed }, null).summary().otif); assert.ok(good > wild + 5 && wild > mute + 8, `day ${day}: ${good.toFixed()} ${wild.toFixed()} ${mute.toFixed()}`); assert.ok(good > 70 && mute < 60, `day ${day}`); }
});
test('days bring new kinds of calls, and enough of them', () => {
  for (let day = 2; day <= 4; day++) { const seen = new Set(); for (let seed = 1; seed < 10; seed++) for (const C of play({ day, seed }, best).calls) seen.add(C.k); for (const k of newOn(day)) assert.ok(seen.has(k), `day ${day}: ${k}`); } for (let seed = 1; seed < 20; seed++) for (const C of play({ day: 1, seed }, best).calls) assert.ok(!newOn(2).includes(C.k) && !newOn(3).includes(C.k), C.k);
  assert.ok(mean((seed) => play({ day: 5, seed }, best).calls.length) > mean((seed) => play({ day: 1, seed }, best).calls.length) * 2);
});
test('an improvement makes its own calls rarer', () => {
  const of = (fix, ks) => mean((seed) => play({ day: 5, seed, fix }, best).calls.filter((c) => ks.includes(c.k)).length); for (const f of ['p2h', 'pre', 'geo']) { const ks = Object.keys(FIXES[f].cut); assert.ok(of([f], ks) < of([], ks) * .75, f); }
  assert.ok(mean((seed) => play({ day: 5, seed, fix: Object.keys(FIXES) }, best).summary().otif) > mean((seed) => play({ day: 5, seed }, best).summary().otif) + 5); const s = play({ day: 4, seed: 3 }, best).summary(), W = worthDoing(s, ['pre']); assert.equal(W.length, 3); assert.ok(W.every((x) => x.f !== 'pre') && W[0].m >= W[2].m);
});
test('the copilot learns from you, guesses at what it has never seen, and leaves the serious calls alone', () => {
  let odd = 0, n = 0; for (let seed = 1; seed < 40; seed++) { const T = play({ day: 4, seed, auto: .62, seen: { jam: 4, fuel: 4, where: 4, sj: 4 } }, best, 6); for (const C of T.calls) { if (C.done.by === 'ai') { assert.ok(CASES[C.k].sev <= 2, C.k); assert.ok(['jam', 'where', 'sj'].includes(C.k) || T.seen[C.k], C.k); n++; } const a = T.advise(C); if (!(T.seen[C.k] > 0)) assert.ok(a.conf < .55); } }
  assert.ok(n > 25, String(n)); const T = new Tower({ day: 1, seed: 1 }); while (!T.open.length) T.tick(); const C = T.open[0], a = T.advise(C).conf; T.decide(C, 0); assert.ok(T.advise(C).conf > a + .1);
  // what looks fastest is often against the law: that is where it has to look further
  for (let day = 2; day <= 5; day++) for (let seed = 1; seed < 30; seed++) { const Q = new Tower({ day, seed }); while (!Q.over) { Q.tick(); for (const C of Q.open) { if (C.opt.some((o) => o.foul)) { const f = C.opt.reduce((m, o, k) => (o.m < C.opt[m].m ? k : m), 0); if (C.opt[f].foul) odd++; assert.ok(!C.opt[Q.advise(C).i].foul, C.k); } Q.decide(C, 0); } } } assert.ok(odd > 20, String(odd));
});
test('telling a customer early, another truck, a hired truck: each does what it says', () => {
  let told = 0, moved = 0, swapped = 0, hired = 0; for (let seed = 1; seed < 60; seed++) play({ day: 4, seed }, null, 3, (T) => { if (Math.round(T.now * 10) % 50) return; for (const j of T.jobs) { if (j.done != null || T.slack(j) > -2) continue; const o = T.other(j); if (o) { const e = T.eta(j); T.swap(j); swapped++; assert.equal(j.truck, o.t); assert.ok(T.eta(j) < e); assert.equal(T.trucks.filter((t) => t.queue.includes(j) || t.job === j).length, 1); } else if (j.kind !== 'exp' && !j.told) { const d = j.due, r = T.tell(j); told++; if (r) { moved++; assert.ok(j.due > d); } else assert.equal(j.due, d); } else if (!j.truck.hired && j.truck.job !== j) { const c = T.cost; assert.ok(T.hire(j) > 0); hired++; assert.ok(T.cost > c); assert.equal(T.trucks.filter((t) => t.queue.includes(j) || t.job === j).length, 1); } } }); assert.ok(told > 30 && moved > 10 && swapped > 10 && hired > 10, [told, moved, swapped, hired].join());
});
test('one box, two trips: the empty from an import goes straight to the exporter', () => { let n = 0; for (let seed = 1; seed < 20; seed++) { const T = play({ day: 4, seed, fix: ['tri'] }, best); for (const j of T.jobs) if (j.reuse) { n++; assert.equal(j.st[0].k, 'stuff'); assert.equal(j.st.length, 4); } } assert.ok(n > 10); });
test('papers turn up in the order of the trade', () => {
  const T = new Tower({ day: 2, seed: 4 }), had = new Map(); const look = () => { for (const j of T.jobs) { const on = papersOf(j).filter((p) => p.on).map((p) => p.k), was = had.get(j) || []; for (const k of was) assert.ok(on.includes(k)); had.set(j, on); if (on.includes('sppb')) assert.ok(on.includes('pib')); if (on.includes('do')) assert.ok(on.includes('sppb')); if (on.includes('eir') && j.kind === 'imp') assert.ok(on.includes('do') && on.includes('rwb')); if (j.kind === 'exp' && on.includes('npe')) assert.ok(on.includes('peb') && on.includes('vgm')); } }; while (!T.over) { T.tick(); look(); for (const C of T.open) if (T.now - C.t0 > 2) T.decide(C, T.best(C)); } for (const j of T.jobs) if (j.done != null) assert.ok(papersOf(j).every((p) => p.on), j.id); for (const k in PAPERS) for (const f of ['n', 't', 'by', 'w']) assert.equal(PAPERS[k][f].length, 2);
  for (const L of Object.values(FREIGHT)) for (const f of L) { assert.match(f.hs, /^\d{4}\.\d{2}$/); if (f.alt) { assert.match(f.alt[0], /^\d{4}\.\d{2}$/); assert.notEqual(f.alt[0], f.hs); } } assert.deepEqual(Object.keys(DOTS), ['imp', 'exp', 'sto']);
});
test('every truck finds a road: from the dock, on real streets, to the right door', () => {
  const P = (id) => byId[id] || PORT, ids = ['port', 'dc', ...HUBS.map((h) => h.id)], go = (a, b, i) => { const s = spotsAt(a)[i % spotsAt(a).length], l = road(s, b, a), e = l.at(l.length), g = P(b).bay || PORT, far = Math.hypot(e.x - g.x, e.z - g.z); assert.ok(far < (b === 'port' ? 24 : 4), `${a} to ${b}: ends ${far.toFixed()} m away`); assert.ok(l.length < metres(P(a), P(b)) * 1.6 + 60, `${a} to ${b}: ${l.length.toFixed()} m`); }; assert.equal(HUBS.length, 4);
  for (const a of ids) for (const b of ids) if (a !== b) for (let i = 0; i < 4; i++) go(a, b, i); for (const o of OUTLETS) { go('dc', o.id, 1); go(o.id, 'dc', 0); } let n = 0; play({ day: 2, seed: 3 }, best, 3, (T) => { for (const t of T.trucks) { const L = legOf(t, .05); if (L) { n++; assert.ok(L.f >= 0 && L.f <= 1 && L.a !== L.b); } } }); assert.ok(n > 1000);
});
