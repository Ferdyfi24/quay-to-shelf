// A day in the control tower: containers coming in, containers going out, shops waiting. Worked out minute by minute from a seed, with
// no drawing in it, so the same day can be played by a person, by a test, or twice. What can go wrong is written down in cases.js.
import { Rng, hash } from './rng.js';
import { CASES, KINDS, FIXES, DRIVERS } from './cases.js';
import { OUTLETS, HUBS, DEPOT, PORT, byId, metres, RETAIL } from '../city/map.js';

export const START = 420, TICK = .1;                                                                                  // 07:00, and a tenth of a minute
// trailers and the number of shipments, how many calls to expect, the least time between two of them, and how tight the promises are
const DAYS = [
  { end: 840, trailers: 2, imp: 2, exp: 1, sto: 4, calls: 8, gap: 15, slack: [38, 62] }, { end: 870, trailers: 3, imp: 3, exp: 2, sto: 6, calls: 12, gap: 11, slack: [34, 58] },
  { end: 900, trailers: 4, imp: 3, exp: 3, sto: 7, calls: 15, gap: 9, slack: [31, 55], rain: 1 }, { end: 900, trailers: 4, imp: 4, exp: 3, sto: 8, calls: 18, gap: 7.5, slack: [29, 52] }, { end: 960, trailers: 5, imp: 5, exp: 4, sto: 9, calls: 22, gap: 6, slack: [27, 50] },
];
export const dayPlan = (n) => { const d = { n, rain: 0, ...DAYS[Math.min(5, n) - 1] }; if (n > 5) { d.calls = Math.min(28, 21 + n - 5); d.rain = n % 3 === 0 ? 1 : 0; d.slack = [25, 47]; } d.budget = Math.round(d.calls * 21 / 10) * 10; return d; };
// Game metres a minute. The map is one to five, so a trailer at 46 does 14 km/h: an ordinary morning in North Jakarta.
export const PACE = { trailer: 46, wingbox: 50, cdd: 56, cde: 60, mpv: 68 };

// What is in the boxes: customs number, a look-alike that is easy to mix up, weight of a full container in tonnes, whose it is. Companies are made up.
export const FREIGHT = {
  imp: [{ g: 'electronics', name: ['rice cookers', 'rice cooker'], hs: '8516.60', alt: ['8516.71', ['coffee makers', 'mesin kopi']], t: 9.4, ctn: 1840, cust: 'Nusa Elektronik' }, { g: 'tyres', name: ['truck tyres', 'ban truk'], hs: '4011.20', alt: ['4011.10', ['car tyres', 'ban mobil']], t: 17.2, ctn: 260, cust: 'Karya Roda Mandiri' }, { g: 'toys', name: ['toy trucks', 'truk mainan'], hs: '9503.00', alt: ['9504.50', ['game consoles', 'konsol game']], t: 7.8, ctn: 1420, cust: 'Dunia Bermain' }, { g: 'machines', name: ['sewing machines', 'mesin jahit'], hs: '8452.10', alt: ['8452.29', ['factory sewing machines', 'mesin jahit pabrik']], t: 14.6, ctn: 780, cust: 'Jahit Makmur' }, { g: 'frozen', name: ['frozen mackerel', 'makarel beku'], hs: '0303.54', alt: ['0304.89', ['fish fillets', 'fillet ikan']], t: 24.1, ctn: 1200, cold: 1, cust: 'Cipta Boga Dingin' }],
  exp: [{ g: 'shoes', name: ['running shoes', 'sepatu lari'], hs: '6404.11', t: 8.3, ctn: 980, cust: 'Lintang Alas Kaki' }, { g: 'furniture', name: ['rattan chairs', 'kursi rotan'], hs: '9401.53', t: 6.9, ctn: 410, cust: 'Rotan Kencana' }, { g: 'coffee', name: ['green coffee beans', 'biji kopi hijau'], hs: '0901.11', t: 19.2, ctn: 320, cust: 'Kopi Dataran Tinggi' }, { g: 'apparel', name: ['cotton T-shirts', 'kaus katun'], hs: '6109.10', t: 10.6, ctn: 1150, cust: 'Garmen Sekar' }, { g: 'parts', name: ['motorbike parts', 'suku cadang motor'], hs: '8714.10', t: 18.8, ctn: 640, cust: 'Papanggo Presisi' }],
};
const SHIPS = { imp: ['Nusa Kartika', 'Selat Perdana', 'Laut Arafura'], exp: ['Bintang Samudera', 'Teluk Mandiri', 'Arus Timur'] }, two = (n) => String(n).padStart(2, '0');
// The road of every kind of shipment. t: a truck is needed. run: the truck is moving, from a to b
const way = { imp: (j) => [['sea', j.sea], ['cus', 28], ['do', 11], ['gate', 14, 1], ['road', 0, 1, 'port', j.b], ['dc', 22, 1]], exp: (j) => [['empty', 12, 1], ['out', 0, 1, 'port', j.a], ['stuff', 32, 1], ['cus', 14, 1], ['road', 0, 1, j.a, 'port'], ['gate', 10, 1]], sto: (j) => [['pick', 16, 1], ['road', 0, 1, 'dc', j.b], ['door', 12, 1]] };
export const DOTS = { imp: ['sea', 'cus', 'do', 'gate', 'road', 'dc'], exp: ['empty', 'out', 'stuff', 'cus', 'road', 'gate'], sto: ['pick', 'road', 'door'] };
const dist = new Map(); const far = (a, b) => { const k = a + '>' + b; let d = dist.get(k); if (d === undefined) dist.set(k, d = a === b ? 0 : metres(byId[a] || PORT, byId[b] || PORT)); return d; };
const mins = (type, a, b) => far(a, b) / PACE[type] + (a === b ? 0 : 1.5), FREE = new Set(['where', 'gps', 'rush', 'ship', 'free', 'roll']), ROAD = new Set(['road', 'out']);
const SINCE = { hs: 2, doc: 2, free: 2, miss: 2, closed: 2, npe: 2, vgm: 2, rush: 2, bump: 2, heat: 2, empty: 3, cold: 3, flood: 3, tired: 3, odol: 3, ship: 3, gps: 3, hurt: 4, theft: 4, roll: 4 };           // calls you have not met before arrive day by day
export const newOn = (n) => KINDS.filter((k) => (SINCE[k] || 1) === n);

export class Tower {
  // day: 1 and up. fix: names of the improvements in place. seen: how often the copilot has watched you settle each kind of call
  constructor({ day = 1, seed = 1, fix = [], seen = {}, auto = 0, dry = false } = {}) {
    this.D = dayPlan(day); this.day = day; this.seed = seed; this.fix = new Set(fix); this.seen = { ...seen }; this.auto = auto; this.now = START; this.acc = 0; this.cost = this.gain = this.fouls = this.calm = 0; this.trust = 100; this.calls = []; this.ev = []; this.dry = dry; this.r = new Rng(hash(`tower/${seed}/${day}`)); this.last = -99; this.over = false; this.make(); if (dry) return;
    // the same day without a single problem says what may be promised
    const calm = new Tower({ day, seed, dry: true }); while (!calm.over && calm.now < START + 1200) calm.tick(); const q = new Rng(hash(`due/${seed}/${day}`)); for (const [i, j] of this.jobs.entries()) { const f = calm.jobs[i].done ?? START + 480; j.plan = f; j.due = Math.min(this.D.end, Math.ceil((f + q.range(...this.D.slack)) / 5) * 5); } this.trouble();
  }
  // ---- the day's work --------------------------------------------------------------------------
  make() {
    const { r, D } = this, J = this.jobs = [], T = this.trucks = [], drivers = r.shuffle(DRIVERS), mk = (kind, n, o) => { const j = { id: `${{ imp: 'IMP', exp: 'EXP', sto: 'DO' }[kind]}-${two(n + 1)}`, kind, i: 0, t: 0, hold: 0, cost: 0, lost: {}, case: null, done: null, from: START, ...o }; J.push(j); return j; }, truck = (type, at) => { const t = { id: 'T' + (T.length + 1), type, at, queue: [], job: null, lead: null, driver: drivers[T.length % drivers.length], plate: `B 9${two(r.int(10, 99))}${r.int(0, 9)} QTS` }; T.push(t); return t; };
    const trailers = Array.from({ length: D.trailers }, () => truck('trailer', 'port')), imp = r.shuffle(FREIGHT.imp.filter((f) => !f.cold)), exp = r.shuffle(FREIGHT.exp), into = r.shuffle(['dc', 'cakung', 'cilincing', 'papanggo']), out = r.shuffle(['pulo', 'papanggo', 'cakung', 'cilincing']), ship = r.pick(SHIPS.imp), dest = r.pick(SHIPS.exp), box = () => `QTSU ${r.int(100000, 999999)}`;
    if (D.n > 2) imp[0] = FREIGHT.imp.find((f) => f.cold); const I = [], X = [];
    for (let n = 0; n < D.imp; n++) I.push(mk('imp', n, { a: 'port', b: into[n % 4], f: imp[n % imp.length], box: box(), seal: 'QTS' + r.int(100000, 999999), ship: `MV ${ship} ${100 + D.n * 7}W`, sea: 0, pick: 'port' }));
    for (let n = 0; n < D.exp; n++) X.push(mk('exp', n, { a: out[n % 4], b: 'port', f: exp[n % 5], box: box(), seal: 'QTS' + r.int(100000, 999999), ship: `MV ${dest} ${100 + D.n * 7}E`, pick: 'port' }));
    // every other trailer takes an export first, so the boxes from the ship meet empty hands later in the morning
    trailers.forEach((t, k) => { const a = I[k], b = X[k]; if (a && b && k % 2 === 0) { t.queue.push(b, a); a.late1 = 1; } else for (const j of [a, b]) if (j) t.queue.push(j); }); [...I.slice(trailers.length), ...X.slice(trailers.length)].forEach((j, k) => trailers[k % trailers.length].queue.push(j));
    for (const j of I) j.sea = Math.round(j.late1 ? r.range(62, 88) : r.range(10, 34)); const want = ['mini', 'resto', 'super', 'mini', 'mall', 'resto', 'hyper', 'mini', 'super', 'resto'], used = new Set(), near = r.shuffle(OUTLETS.filter((o) => far('dc', o.id) < 1450)), S = [];
    for (let n = 0; n < D.sto; n++) { const o = near.find((q) => q.kind === want[n % 10] && !used.has(q.id)) || near.find((q) => !used.has(q.id)); used.add(o.id); const R = RETAIL[o.kind], goods = r.pick(R.goods), ctn = r.int(...R.cartons); S.push(mk('sto', n, { a: 'dc', b: o.id, f: { g: goods, t: Math.round(ctn * R.kg / 100) / 10, ctn, cold: goods === 'frozen' ? 1 : 0, cust: o.name }, pick: 'dc', type: { mini: 'cde', resto: 'mpv', super: 'cdd', mall: 'cdd', hyper: 'wingbox' }[o.kind] })); }
    for (const type of ['cde', 'mpv', 'cdd', 'wingbox']) { const L = S.filter((j) => j.type === type), m = Math.ceil(L.length / 2), T2 = Array.from({ length: m }, () => truck(type, 'dc')); L.forEach((j, k) => { T2[k % m].queue.push(j); j.from = START + (k < m ? r.int(0, 26) : r.int(95, 170)); }); }
    for (const t of T) for (const j of t.queue) { j.truck = t; j.st = way[j.kind](j).map(([k, m, tr, a, b]) => ({ k, m: ROAD.has(k) ? mins(t.type, a, b) : m * (this.dry ? 1 : 1), t: !!tr, a, b, q: [] })); }
  }
  // Which calls the day will bring, and when. Improvements make some of them rarer, and with them the whole day calmer.
  trouble() {
    const { D } = this, r = new Rng(hash(`calls/${this.seed}/${this.day}`)), cut = (k) => { let c = 1; for (const f of this.fix) c *= FIXES[f]?.cut[k] ?? 1; return c; }, L = []; let all = 0, left = 0;
    for (const j of this.jobs) for (const s of j.st) { const at = s.k === 'out' ? 'road' : s.k; for (const k of KINDS) { const C = CASES[k]; if (!C.at.includes(at) || !C.of.includes(j.kind) || (SINCE[k] || 1) > D.n || C.rare && !D.rain || C.chilled && !j.f.cold || k === 'hs' && !j.f.alt) continue; const share = at === 'road' ? Math.min(1.4, s.m / 18) : 1, w = C.w * share; all += w; left += w * cut(k); L.push({ j, s, k, w: w * cut(k) }); } }
    const n = Math.max(3, Math.round(D.calls * (.1 + .9 * left / all))), many = {}, per = new Map(), fresh = new Set(D.n > 1 ? newOn(D.n) : []), take = (x, at) => { x.s.q.push({ k: x.k, at }); many[x.k] = (many[x.k] || 0) + 1; per.set(x.j, (per.get(x.j) || 0) + 1); fresh.delete(x.k); }; let got = 0;
    if (D.n === 1) { const x = L.filter((q) => q.k === 'jam' && q.j.kind === 'sto').sort((a, b) => a.j.from - b.j.from)[0]; if (x) { take(x, .3); got++; } }
    for (let guard = 0; got < n && guard < 900; guard++) { const pool = L.filter((x) => (fresh.size && guard < 200 ? fresh.has(x.k) : 1) && (many[x.k] || 0) < 1 + Math.floor((D.n + 2) / 3) && (per.get(x.j) || 0) < (x.j.kind === 'sto' ? 2 : 3) && x.s.q.length < (ROAD.has(x.s.k) && x.s.m > 22 ? 2 : 1) && !x.s.q.some((q) => q.k === x.k)); if (!pool.length) { if (fresh.size) { fresh.clear(); continue; } break; } let w = r.next() * pool.reduce((a, x) => a + x.w, 0); const x = pool.find((q) => (w -= q.w) <= 0) || pool[0]; take(x, x.s.q.length ? r.range(.6, .82) : ROAD.has(x.s.k) ? r.range(.16, .55) : r.range(.1, .5)); got++; }
    this.expect = got;
  }
  // ---- time ------------------------------------------------------------------------------------
  step(min) { this.acc += min; while (this.acc >= TICK && !this.over) { this.acc -= TICK; this.tick(); } }
  tick() {
    this.now += TICK; const now = this.now; for (const t of this.trucks) this.wheel(t);
    for (const j of this.jobs) { if (j.done != null) continue; const s = j.st[j.i]; if (s.t && !(j.truck.job === j && !j.truck.lead && (j.i > 0 && j.st[j.i - 1].t || j.truck.at === j.pick)) || now < j.from) continue; const C = j.case, K = C && CASES[C.k]; let go = !C || FREE.has(C.k) ? 1 : K.slow ? .1 : 0; if (go < 1) C.stood = (C.stood || 0) + TICK * (1 - go); if (go === 1 && j.hold > 0) { if (j.turn && ROAD.has(s.k)) { go = .45; j.hold -= TICK * .55; } else { go = 0; j.hold -= TICK; } if (j.hold <= 0) { j.hold = 0; j.turn = false; } } j.go = go; j.t += TICK * go;
      if (!C) { const q = s.q.find((x) => !x.up && j.t / s.m >= x.at); if (q && now - this.last >= this.D.gap && j.hold <= 0) this.ring(j, s, q); } if (j.t >= s.m && !(j.case && !FREE.has(j.case.k))) this.next(j, s); }
    for (const C of this.calls) if (!C.done) { const age = now - C.t0; if (this.auto && age > 2 && CASES[C.k].sev <= 2) { const a = this.advise(C); if (a.conf >= this.auto) { this.decide(C, a.i, 'ai'); continue; } } if (age >= C.ttl) this.decide(C, -1, 'none'); }
    for (const j of this.jobs) if (j.done == null && !j.missed && now > j.due) { j.missed = true; this.trust -= j.told ? 3 : 8; this.ev.push({ e: 'late', j }); }
    if (this.jobs.every((j) => j.done != null) || now >= this.D.end) this.close();
  }
  // a truck takes the next job on its list, and drives to where it starts
  wheel(t) {
    if (!t.job && t.queue.length) { const j = t.job = t.queue.shift(); if (this.fix.has('tri') && j.kind === 'exp' && t.at !== 'port') { j.st = j.st.slice(2); j.pick = j.a; j.reuse = true; } if (t.at !== j.pick) t.lead = { a: t.at, b: j.pick, m: mins(t.type, t.at, j.pick), t: 0 }; }
    if (t.lead) { t.lead.t += TICK; if (t.lead.t >= t.lead.m) { t.at = t.lead.b; t.lead = null; } }
  }
  next(j, s) {
    const last = j.i === j.st.length - 1, C = j.case; if (C && (C.k === 'rush' || C.k === 'ship' || last && C.k === 'roll')) this.decide(C, -1, 'none'); else if (C && last) this.moot(C); if (ROAD.has(s.k)) j.truck.at = s.b; j.i++; j.t = 0; (j.log ??= []).push([s.k, this.now]); this.ev.push({ e: 'stage', j, k: s.k }); if (j.i < j.st.length) return; j.i = j.st.length - 1; j.done = this.now; j.t = j.st[j.i].m; j.late = this.now > j.due || !!j.fail; if (j.kind === 'exp' && this.now > j.due) j.rolled = true; if (!j.late && !j.short) this.trust = Math.min(100, this.trust + 1); j.truck.job = null; this.ev.push({ e: 'done', j });
  }
  close() { this.over = true; for (const j of this.jobs) if (j.done == null) { j.late = true; j.open = true; } this.ev.push({ e: 'over' }); }
  // ---- calls -----------------------------------------------------------------------------------
  ring(j, s, q) {
    q.up = true; this.last = this.now; const K = CASES[q.k], r = new Rng(hash(`${this.seed}/${this.day}/${j.id}/${q.k}/${s.k}`)), C = { id: this.calls.length, k: q.k, j, st: s.k, t0: this.now, ttl: K.ttl, luck: K.opt.map(() => r.next()), opt: K.opt, odd: r.next(), done: null }; if (q.k === 'doc') this.papers(C, r); j.case = C; this.calls.push(C); this.ev.push({ e: 'ring', C }); return C;
  }
  // Three papers say the same thing, or should. One of them is wrong.
  papers(C, r) {
    const j = C.j, f = j.f, imp = j.kind === 'imp', names = [['B/L', 'B/L'], ['Packing list', 'Packing list'], imp ? ['PIB', 'PIB'] : ['PEB', 'PEB']], wrong = r.int(0, 2), k = r.pick(['kg', 'ctn', 'box']), kg = Math.round(f.t * 1000 / 10) * 10, swap = (n) => { const s = String(n).split(''), i = r.int(0, s.length - 2); if (s[i] === s[i + 1]) s[i] = String((+s[i] + 3) % 9 + 1); else [s[i], s[i + 1]] = [s[i + 1], s[i]]; if (s[0] === '0') s[0] = '9'; return s.join(''); }, right = { kg: String(kg), ctn: String(f.ctn), box: j.box.slice(5) }, bad = swap(right[k]);
    C.docs = { k, wrong, rows: names.map((n, i) => ({ n, ...right, [k]: i === wrong ? bad : right[k] })) }; C.opt = names.map((n, i) => ({ t: [`Have the ${n[0]} corrected`, `Betulin ${n[1]}`], m: i === wrong ? 14 : 46, c: i === wrong ? 10 : 30, ok: i === wrong ? ['All three agree now. The delivery order is out.', 'Sekarang ketiganya sama. DO-nya keluar.'] : ['That one was right. Now two of them are wrong, and it starts again.', 'Yang itu udah bener. Sekarang malah dua yang salah, ulang dari awal.'], trap: i !== wrong }));
    if (!imp) { C.opt[wrong] = { ...C.opt[wrong], ok: ['All three agree now. The export papers go through.', 'Sekarang ketiganya sama. Dokumen ekspornya jalan.'] }; } C.luck = [1, 1, 1];
  }
  // i: which way out; -1 when nobody picked up. by: 'you', 'ai' or 'none'
  decide(C, i, by = 'you') {
    if (C.done) return C.done; const K = CASES[C.k], j = C.j, none = i < 0, slow = none && !FREE.has(C.k) ? 7 : 0; if (none) i = K.idle < 0 ? (C.docs.wrong + 1) % 3 : K.idle; if (!C.opt[i]) return null; const o = C.opt[i], bad = !!o.p && C.luck[i] < o.p, B = bad && o.bad ? o : null, m = o.m + (bad ? o.bm || 0 : 0) + slow, c = o.c + (bad ? o.bc || 0 : 0), wait = this.now - C.t0;
    if (o.m || bad || slow) { j.hold += m; j.turn = !!o.turn; } j.cost += c; this.cost += c; if (o.gain) this.gain += o.gain; if (o.foul) { this.fouls++; this.trust -= 12; } if (o.calm && !none) this.calm++; if (o.due && !(bad && o.nodue)) j.due = Math.max(j.due, Math.min(this.D.end, j.due + o.due)); if (o.short && !o.p || bad && o.short) j.short = true; if (bad && o.fail) j.fail = true;
    const L = j.lost[C.k] ??= { m: 0, c: 0 }; L.m += m + (C.stood || 0); L.c += c; if (o.others) { const u = this.jobs.filter((x) => x !== j && x.done == null && x.kind !== 'sto' === (j.kind !== 'sto')).sort((a, b) => this.slack(b) - this.slack(a))[0]; if (u) { u.hold += o.others; C.hit = u; (u.lost[C.k] ??= { m: 0, c: 0 }).m += o.others; } } if (none) this.trust -= 4; this.trust = Math.max(0, this.trust);
    C.done = { i, by, bad, m, c, wait, best: this.best(C, true) === i, text: B ? o.bad : o.ok }; j.case = null; if (by === 'you') this.seen[C.k] = (this.seen[C.k] || 0) + 1; this.ev.push({ e: 'settled', C }); return C.done;
  }
  // it settled itself: the goods arrived before anybody answered
  moot(C) { C.done = { i: -1, by: 'gone', m: 0, c: 0, wait: this.now - C.t0, text: ['It has arrived in the meantime.', 'Barangnya keburu sampai.'] }; C.j.case = null; this.ev.push({ e: 'settled', C }); }
  // ---- looking ahead ---------------------------------------------------------------------------
  // when will the truck of this job stand where the job starts
  ready(j) { const t = j.truck; if (t.job === j) return this.now + (t.lead ? t.lead.m - t.lead.t : 0); let at = t.at, when = this.now; const L = [t.job, ...t.queue].filter(Boolean); for (const q of L) { if (q === j) break; when = this.eta(q); at = q.st.at(-1).b || q.b; } return when + (at === j.pick ? 0 : mins(t.type, at, j.pick)); }
  eta(j) { if (j.done != null) return j.done; let t = Math.max(this.now, j.from) + j.hold, i = j.i, left = j.st[i].m - j.t; for (; i < j.st.length; i++) { const s = j.st[i]; if (s.t && !(i > 0 && j.st[i - 1].t) && !(j.truck.job === j && !j.truck.lead && j.i === i && j.t > 0)) t = Math.max(t, this.ready(j)); t += left; left = j.st[i + 1]?.m || 0; } return t; }
  slack(j) { return j.due - this.eta(j); }
  // What a way out is worth: money, minutes, and the promise. The lower the better.
  price(C, o) {
    const j = C.j, s = this.slack(j), late = (m) => m * .4 + (m > s ? (s > 0 ? 120 : 20) + Math.min(60, m - Math.max(0, s)) * .5 : 0), p = o.p || 0, m2 = o.m + (o.bm || 0), due = o.due ? Math.min(100, o.due * 2) * (o.nodue ? 1 - p : 1) * (s < o.m ? 1 : .25) : 0; if (o.trap) return 400; return o.c + (1 - p) * late(o.m) + p * (late(m2) + (o.bc || 0) + (o.fail ? 160 : 0)) + (o.short ? (p || 1) * 75 : 0) + (o.foul ? 900 : 0) + (o.others || 0) * 1.2 - (o.gain || 0) - due - (o.calm ? 45 : 0);
  }
  best(C, past) { if (past && C.top !== undefined) return C.top; let b = 0, v = 1e9; C.opt.forEach((o, i) => { const x = this.price(C, o); if (x < v) { v = x; b = i; } }); return b; }
  // The copilot. It has learned from what you did. Of a kind of call it has never seen, it only knows what looks fastest. What breaks a rule it never proposes.
  advise(C) { const n = this.seen[C.k] || 0; if (n) return { i: this.best(C), conf: Math.min(.96, .6 + .115 * n + (C.odd - .5) * .08), n }; let i = -1; C.opt.forEach((o, k) => { if (!o.foul && (i < 0 || o.m < C.opt[i].m)) i = k; }); if (C.docs) i = Math.floor(C.odd * 3); return { i, conf: .3 + C.odd * .2, n: 0 }; }
  // ---- what you can do without being asked -----------------------------------------------------
  // tell the customer before he finds out: early enough, and most of them agree to another hour
  tell(j) { if (j.told || j.done != null || j.kind === 'exp') return null; j.told = this.now; const e = this.eta(j), early = j.due - this.now, r = new Rng(hash(`tell/${this.seed}/${j.id}`)); const yes = !j.missed && early >= 25 && r.chance(early >= 60 ? .85 : .6); if (yes) { j.due = Math.min(this.D.end, Math.ceil((e + 12) / 5) * 5); j.moved = true; } this.ev.push({ e: 'told', j, yes }); return yes; }
  // when a job is ready for a truck: the ship is in, customs is done, the paper is there
  prep(j) { let t = Math.max(this.now, j.from) + j.hold, left = j.st[j.i].m - j.t; for (let i = j.i; i < j.st.length && !j.st[i].t; i++) { t += left; left = j.st[i + 1].m; } return t; }
  // another truck of the same kind, if that gets it there sooner
  other(j) { if (j.done != null || j.truck.job === j) return null; const p = this.prep(j), now = Math.max(p, this.ready(j)); let b = null; for (const t of this.trucks) { if (t === j.truck || t.type !== j.truck.type || t.hired) continue; const last = t.queue.at(-1) || t.job, when = last ? this.eta(last) : this.now, at = last ? last.st.at(-1).b || last.b : t.at, w = Math.max(p, when + (at === j.pick ? 0 : mins(t.type, at, j.pick))); if (w < now - 5 && (!b || w < b.w)) b = { t, w, win: now - w }; } return b; }
  swap(j) { const b = this.other(j); if (!b) return null; j.truck.queue = j.truck.queue.filter((q) => q !== j); b.t.queue.push(j); j.truck = b.t; this.ev.push({ e: 'swap', j }); return b; }
  // a truck from outside, at the gate in a quarter of an hour
  hire(j) { if (j.done != null || j.truck.job === j && j.st[j.i].t && !j.truck.lead) return null; const c = j.truck.type === 'trailer' ? 85 : 45, t = { id: 'X' + (this.trucks.filter((q) => q.hired).length + 1), type: j.truck.type, at: j.pick, queue: [], job: null, lead: { a: j.pick, b: j.pick, m: 14, t: 0 }, driver: 'Bang Rinto', plate: 'B 9777 SWA', hired: true }; if (j.truck.job === j) { const o = j.truck; o.job = null; if (o.lead) { o.at = o.lead.a; o.lead = null; } } else j.truck.queue = j.truck.queue.filter((q) => q !== j); this.trucks.push(t); t.job = j; j.truck = t; j.cost += c; this.cost += c; this.ev.push({ e: 'hire', j }); return c; }
  // ---- the numbers -----------------------------------------------------------------------------
  get open() { return this.calls.filter((c) => !c.done); }
  // on time in full, as it stands: what is delivered, and what will be by the look of it
  hope() { return this.jobs.filter((j) => (j.done != null ? !j.late : this.eta(j) <= j.due) && !j.short && !j.fail).length / this.jobs.length; }
  summary() {
    const J = this.jobs, n = J.length, D = this.calls.filter((c) => c.done && c.done.by !== 'gone'), mine = D.filter((c) => c.done.by === 'you'), P = {}, good = J.filter((j) => j.done != null && !j.late && !j.short); for (const j of J) for (const k in j.lost) { const p = P[k] ??= { k, n: 0, m: 0, c: 0 }; p.n++; p.m += j.lost[k].m; p.c += j.lost[k].c; }
    const s = { day: this.day, n, good: good.length, otif: Math.round(good.length / n * 100), late: J.filter((j) => j.late).length, short: J.filter((j) => j.short).length, rolled: J.filter((j) => j.rolled || j.fail).length, cost: Math.round(this.cost), gain: Math.round(this.gain), budget: this.D.budget, calls: D.length, you: mine.length, ai: D.filter((c) => c.done.by === 'ai').length, missed: D.filter((c) => c.done.by === 'none').length, best: mine.filter((c) => c.done.best).length, wait: mine.length ? mine.reduce((a, c) => a + c.done.wait, 0) / mine.length : 0, fouls: this.fouls, trust: Math.round(this.trust), pareto: Object.values(P).sort((a, b) => b.m + b.c * .3 - a.m - a.c * .3) };
    s.stars = s.fouls ? (s.otif >= 60 ? 1 : 0) : s.otif >= 90 && s.cost - s.gain <= s.budget ? 3 : s.otif >= 75 ? 2 : s.otif >= 55 ? 1 : 0; return s;
  }
}
// Which improvements would have helped most today. The first one is the honest answer to the Pareto chart; the others are choices too.
export function worthDoing(s, have = []) { return Object.keys(FIXES).filter((f) => !have.includes(f)).map((f) => ({ f, m: Math.round(s.pareto.reduce((a, p) => a + p.m * (1 - (FIXES[f].cut[p.k] ?? 1)), 0) + (f === 'tri' ? 34 : 0)) })).sort((a, b) => b.m - a.m).slice(0, 3); }
// Where a truck is on its way: from a to b, and how much of it is behind it. acc: minutes since the last tick, so the picture runs smoothly
export function legOf(t, acc = 0) { const l = t.lead, j = t.job; if (l) return l.a === l.b ? null : { a: l.a, b: l.b, f: Math.min(1, (l.t + acc) / l.m), run: true }; if (!j || j.done != null) return null; const s = j.st[j.i]; return ROAD.has(s.k) ? { a: s.a, b: s.b, f: Math.min(1, (j.t + acc * (j.go ?? 1)) / s.m), run: j.go !== 0 } : null; }
export { HUBS, DEPOT, PORT };
