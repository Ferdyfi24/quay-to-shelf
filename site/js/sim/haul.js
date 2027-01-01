// Container work for a truck driver, as plain rules: an import from the terminal to a warehouse and the empty back, an empty to a factory
// and the export back before the ship closes, or one box that does both. What the papers say, what can be wrong, and what each way of
// settling it costs. No drawing here, so tests can run it.
import { Rng, hash } from './rng.js';
import { containerNo } from './levels.js';
import { GOODS, PACK } from './goods.js';

const KINDS = ['imp', 'exp', 'tri', 'imp', 'exp', 'imp'], LINE = ['QTSU', 'SNDU', 'KRNU', 'MBRU'], PAINT = { QTSU: '#1d6f7c', SNDU: '#b0431f', KRNU: '#2a4f8a', MBRU: '#7a2f26' }, two = (n) => String(n).padStart(2, '0'), REEFER = '#e4e7e5';
// How long a trailer needs for so many metres, lights and traffic included, and what is allowed on top of that.
export const slow = (m) => 44 + m * .125;
export const CLOSED = .5;                                                                       // what a late one still brings in; a box that missed its ship waits a week

// What the trailer itself costs: a fixed part for the day and so much a kilometre. A customer pays for the way there and back, whoever
// finds a second load for the same box keeps the difference.
export const TRUCK = { fixed: 95, per: 31.2 };
const price = (m) => (TRUCK.fixed + 2 * m * .005 * TRUCK.per) * 1.2;
// far(a, b): metres by road between two places, 'port' or the id of a warehouse
export function makeHauls(seed, far, n = 6) {
  const r = new Rng(hash('haul' + seed)), all = Object.keys(GOODS), used = new Set(), take = (way) => { const k = r.pick(all.filter((k) => !used.has(k) && (GOODS[k].way === way || GOODS[k].way === 'both'))); used.add(k); return k; }, list = [];
  for (let i = 0; i < n; i++) {
    const kind = KINDS[i % KINDS.length], owner = r.pick(LINE), h = { i, kind, seed: `${seed}/${i}`, owner, box: containerNo(owner, r.int(100000, 999999)) }, load = (k) => { const g = GOODS[k]; return { good: k, kg: Math.round(r.range(...g.t) * 10) * 100, n: r.int(...g.q) }; }, stops = [];
    if (kind === 'imp') { const c = load(take('imp')); stops.push({ outlet: r.pick(GOODS[c.good].to), task: 'strip', ...c }, { outlet: 'port', task: 'empty', kg: 0 }); } else if (kind === 'exp') { const c = load(take('exp')); stops.push({ outlet: r.pick(GOODS[c.good].to), task: 'stuff', ...c }, { outlet: 'port', task: 'cy', ...c }); }
    else { let a, b; do a = load(take('imp')); while (GOODS[a.good].cold !== undefined || GOODS[a.good].dg); do b = load(take('exp')); while (GOODS[b.good].cold !== undefined || GOODS[b.good].slosh); const x = r.pick(GOODS[a.good].to), L = GOODS[b.good].to.filter((t) => t !== x), y = r.pick(L.length ? L : ['pulo', 'papanggo'].filter((t) => t !== x)); stops.push({ outlet: x, task: 'strip', ...a }, { outlet: y, task: 'stuff', ...b }, { outlet: 'port', task: 'cy', ...b }); } // a box that smells of fish or paint does not go on to the next customer
    let at = 'port', t = 0, m = 0, bare = 0, full = stops[0].task === 'strip'; for (const s of stops) { const d = far(at, s.outlet); m += d; if (!full) bare += d; t += slow(d) * (s.task === 'cy' ? 1.24 : 1.3) + r.range(4, 26); s.due = Math.round(t); s.inside = full ? s.kg : 0; if (s.task === 'strip') full = false; if (s.task === 'stuff') full = true; s.cartons = s.n || 0; s.m3 = 0; s.goods = s.good || 'empty'; at = s.outlet; }
    const G = [...new Set(stops.map((s) => s.good).filter(Boolean))].map((k) => GOODS[k]), km = m * .005, plus = (f, v) => (G.some(f) ? v : 0); h.cold = G.find((g) => g.cold !== undefined)?.cold; h.dg = G.find((g) => g.dg)?.dg || null; h.paint = h.cold !== undefined ? REEFER : PAINT[owner]; h.metres = m; h.bare = m ? bare / m : 0;
    h.km = km; h.cost = Math.round(TRUCK.fixed + km * TRUCK.per); h.pay = Math.round((stops.filter((s) => s.task === 'strip' || s.task === 'stuff').reduce((a, s) => a + price(far('port', s.outlet)), 0) * (kind === 'tri' ? .9 : 1) + plus((g) => g.dg, 90) + plus((g) => g.cold !== undefined, 70) + plus((g) => g.heavy, 35) + plus((g) => g.frail, 25)) / 5) * 5; stops.forEach((s, j) => { s.pay = Math.round(h.pay * { imp: [.72, .28], exp: [.3, .7], tri: [.3, .3, .4] }[kind][j]); s.id = s.outlet + j; }); h.stops = stops; list.push(h);
  } return list;
}
// the one that leaves the most for the time it takes
export const best = (L) => { const v = (h) => (h.pay - h.cost) / h.stops.at(-1).due; return L.reduce((a, h) => (v(h) > v(a) ? h : a)).i; };

// ---- the papers ---------------------------------------------------------------------------------
export function paperFor(h, s, i, day) {
  const r = new Rng(hash(`${h.seed}/p${i}`)), d = `${two(day.getFullYear() % 100)}${two(day.getMonth() + 1)}${two(day.getDate())}`, no = `${{ strip: 'RWB', stuff: 'PL', empty: 'EIR', cy: 'EIR' }[s.task]} ${d}-${1000 + Math.floor(r.next() * 9000)}`, n = { kind: s.task, box: h.box, no, rwb: no, kg: s.kg, good: s.good || null, n: s.n, rows: [] }, seal = 'QTS' + r.int(100000, 999999); if (s.task === 'stuff') h.seal = seal; n.seal = s.task === 'cy' && h.seal || seal; return n;
}
// Line by line: [what, on the paper, at the door]. Texts come as [English, Indonesian].
export function rowsFor(n, q) {
  const g = GOODS[n.good], T = (v) => `${(+v).toFixed(1)} t`, kg = T(n.kg / 1000), u = g && PACK[g.pack], all = u && (g.pack === 'flexi' ? u : u.map((w) => `${n.n} ${w}`)), k = q?.k, box = ['box', n.box, n.box], seal = ['seal', n.seal, k === 'seal' ? q.b : n.seal], good = { wet: ['{n} wet', '{n} basah'], crush: ['{n} crushed', '{n} penyok'] }[k]?.map((w) => w.replace('{n}', q.n)), plate = g?.dg ? [['dg', [`class ${g.dg.cls}, UN ${g.dg.un}`, `kelas ${g.dg.cls}, UN ${g.dg.un}`], k === 'placard' || k === 'noplac' ? ['none', 'nggak ada'] : ['4 sides', '4 sisi']]] : [], C = (v) => `${String(v).replace('-', '−')}°C`;
  if (n.kind === 'strip') return [box, seal, ...(g.cold !== undefined ? [['temp', C(g.cold), C(k === 'warm' ? q.b : g.cold)]] : []), ['count', all, all], ['cond', ['fine, floor dry', 'mulus, lantai kering'], good || ['fine, floor dry', 'mulus, lantai kering']]];
  if (n.kind === 'stuff') return [box, ['count', all, all], ['vgm', kg, k === 'vgm' ? T(q.b) : kg], ...plate, seal]; if (n.kind === 'empty') return [box, ['in', ['empty, clean', 'kosong, bersih'], k === 'dirty' ? ['rubbish', 'ada sampah'] : ['empty, clean', 'kosong, bersih']], ['out', ['no new dents', 'nggak ada penyok baru'], k === 'eir' ? ['new dents', 'penyok baru'] : ['none', 'nggak ada']]];
  return [box, seal, ['vgm', kg, k === 'weigh' ? T(q.b) : kg], ...plate, ['shut', ['before closing', 'sebelum closing'], k === 'close' ? ['too late', 'telat'] : ['in time', 'masih sempat']]];
}
// which lines agree: a row is wrong when its two sides say different things and something is the matter with it
export const wrong = { seal: 'seal', warm: 'temp', wet: 'cond', crush: 'cond', vgm: 'vgm', placard: 'dg', dirty: 'in', eir: 'out', weigh: 'vgm', noplac: 'dg', close: 'shut' };

// ---- what is not in order ------------------------------------------------------------------------
// care: how the load came through the ride, in percent. late: seconds too late, or 0. calm: nothing but what the driver did himself.
export function snag(h, s, i, { care = 100, calm = false, late = 0 } = {}) {
  const r = new Rng(hash(`${h.seed}/x${i}`)), g = GOODS[s.good], u = r.next();
  if (s.task === 'strip') { if (care < 90) return { k: 'crush', n: Math.max(2, Math.round((90 - care) * .6)), mine: 1 }; if (g.cold !== undefined && late > 12) return { k: 'warm', a: g.cold, b: g.cold + Math.min(9, 3 + Math.round(late / 14)), n: Math.min(60, 12 + Math.round(late * .4)), mine: 1 }; if (calm) return null; if (u < .26) return { k: 'seal', b: 'BC' + r.int(100000, 999999), n: 0 }; if (u < .44 && g.dry) return { k: 'wet', n: Math.min(s.n, r.int(6, 28)) }; if (u < .6 && g.cold !== undefined) return { k: 'warm', a: g.cold, b: g.cold + r.int(5, 8), n: r.int(10, 30) }; return null; }
  if (s.task === 'stuff') { if (calm) return null; if (u < .3) { const over = r.int(14, 26) / 10; return { k: 'vgm', a: (s.kg / 1000).toFixed(1), b: (s.kg / 1000 + over).toFixed(1), n: over }; } if (u < .48) return { k: 'hole', n: 0 }; return u < .85 && g.dg ? { k: 'placard', n: 0 } : null; }
  if (s.task === 'empty') { if (care < 88) return { k: 'eir', n: Math.round((88 - care) * 2.2) + 12, mine: 1 }; return !calm && u < .24 ? { k: 'dirty', n: 18 } : null; }
  if (h.lied === 'vgm') return { k: 'weigh', a: (s.kg / 1000).toFixed(1), b: (s.kg / 1000 + h.over).toFixed(1), n: h.over }; if (h.lied === 'placard') return { k: 'noplac', n: 0 }; return late ? { k: 'close', n: Math.max(5, Math.round(late)) } : null;
}
// The ways out: 'write' (do it properly, here and now), 'tower' (let the control tower arrange it), 'sign' (carry on as if nothing was wrong).
// [off the bill now, comes back as a claim, seconds lost]
const PRICE = {
  seal: () => [[0, 0, 30], [0, 0, 12], [0, 90, 0]], wet: (n) => [[0, 0, 8], [0, 0, 14], [0, 30 + n * 3, 0]], crush: (n) => [[n * 2, 0, 6], [n, 0, 14], [0, 24 + n * 5, 0]], warm: (n) => [[n, 0, 8], [Math.round(n * .5), 0, 16], [0, 40 + n * 4, 0]], vgm: () => [[14, 0, 40], [0, 0, 18], [0, 0, 0]], hole: () => [[0, 0, 36], [0, 0, 18], [0, 130, 0]], placard: () => [[6, 0, 20], [0, 0, 16], [0, 0, 0]],
  eir: (n) => [[n, 0, 0], [Math.round(n * .5), 0, 16], [0, n * 2 + 20, 0]], dirty: (n) => [[n, 0, 0], [0, 0, 14], [0, n * 2 + 8, 0]], weigh: () => [[85, 0, 60], [60, 0, 45]], noplac: () => [[70, 0, 50], [45, 0, 40]], close: () => [[0, 0, 0], [0, 0, 0]],
};
export const ways = (q) => (PRICE[q.k](q.n || 0).length > 2 ? ['write', 'tower', 'sign'] : ['write', 'tower']);
export function settleHaul(q, how) { const L = PRICE[q.k](q.n || 0), [cut, claim, sec] = L[['write', 'tower', 'sign'].indexOf(how)] || L[0]; return { cut, claim, sec, lied: how === 'sign' && (q.k === 'vgm' || q.k === 'placard') ? q.k : null }; }

// What a finished contract is worth. S: its stops as they went, { task, pay, done: 'ok' or 'late', care, cut, claim, q, how }
export function sumUp(S, { fines = 0, km = 0 } = {}) {
  const held = S.filter((s) => s.task === 'strip' || s.task === 'cy'), care = held.length ? held.reduce((a, s) => a + (s.care ?? 100), 0) / held.length : 100, late = (s) => s.done !== 'ok', gross = S.reduce((a, s) => a + s.pay * (late(s) ? CLOSED : 1) * (s.task === 'strip' || s.task === 'cy' ? .5 + (s.care ?? 100) / 200 : 1), 0), cut = S.reduce((a, s) => a + (s.cut || 0), 0), claim = S.reduce((a, s) => a + (s.claim || 0), 0);
  return { care: Math.round(care), ontime: S.filter((s) => !late(s)).length, otif: S.filter((s) => !late(s) && !(s.q && (s.q.mine || ['weigh', 'noplac', 'close'].includes(s.q.k) || s.how === 'sign' && s.claim))).length, cost: Math.round(TRUCK.fixed + km * TRUCK.per), pay: Math.round(gross) - cut - claim - fines };
}
