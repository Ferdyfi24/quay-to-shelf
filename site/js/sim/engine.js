// The operation itself. No drawing, no clock, no randomness: a scenario and a list of actions
// always give the same shift. The game, the tests, the what-if cards and the score server share it.
import { STATIONS, ST, SHIFT, configure } from './config.js';
import { BAYS, bayOf } from './stow.js';

const free = (a) => a.indexOf(null);
const zero = () => STATIONS.map(() => 0);

export class Sim {
  constructor(scn, opts = {}) {
    this.scn = scn; this.cfg = configure(scn.upgrades, scn.mods); this.opts = opts;
    const c = this.cfg;
    this.t = 0; this.over = false; this.log = []; this.events = [];
    this.threshold = scn.threshold; this.model = c.model; this.retrainAt = 0; this.labels = 0;
    this.crew = scn.crew.slice(); this.standby = 0; this.leaving = STATIONS.map(() => []); this.moving = [];
    this.jobs = c.max.map((n) => Array(n).fill(null));
    this.boxes = scn.boxes.map((b, id) => ({ id, ...b, st: 'ship', t0: 0, t1: 0, at: b.slot, lane: 0, prio: false, decided: 0, auto: false, stamps: [['ship', 0]], out: null, cold0: 0, spoiled: false }));
    this.ships = scn.ships.map((s) => ({ ...s, st: 'sea', t0: 0, left: 0, n: 0 }));
    this.boxes.forEach((b) => this.ships[b.ship].n++);
    this.berth = -1;
    this.yard = Array(c.yardCap).fill(null); this.lane = Array(c.lane).fill(null); this.portal = Array(c.portals).fill(null);
    this.hold = Array(c.hold).fill(null); this.dry = Array(c.dryCap).fill(null); this.dock = Array(c.max[ST.inbound]).fill(null);
    this.rack = Array(c.rackCap).fill(null); this.stage = Array(c.stageCap).fill(null);
    // One set loads at the port while the other unloads at the dry port. States: port, go, waitDry, dry, back, waitPort.
    this.trains = Array.from({ length: c.trains }, (_, i) => ({ id: i, st: i ? 'waitPort' : 'port', t0: 0, t1: 0, cars: Array(c.wagons).fill(null), go: false })); this.trips = 0;
    this.vans = 0; this.checks = 0; this.reshuffles = 0; this.overstay = 0;
    this.meter = { yor: 0, peak: 0, busy: zero(), paid: zero(), wait: zero(), track: [] };
  }

  // ---- what the player can do -------------------------------------------------------------
  // Every accepted action goes in the log with its tick. The log is the whole shift.
  act(a) {
    if (this.over || !this.apply(a)) return false;
    this.log.push({ ...a, t: this.t }); return true;
  }
  apply(a) {
    switch (a.a) {
      case 'crew': return this.moveCrew(a.from, a.to);
      case 'thr': { const v = Math.max(30, Math.min(99, Math.round(a.v))); if (v === this.threshold) return false; this.threshold = v; return true; }
      case 'desk': { const b = this.boxes[a.id]; if (!b || b.st !== 'hold' || b.decided) return false; this.decide(b, a.v === 1 ? 1 : 2, false); return true; }
      case 'send': { const n = this.loading(); if (!n || n.go || !n.cars.some((x) => x !== null)) return false; n.go = true; return true; }
      case 'prio': { const b = this.boxes[a.id]; if (!b || b.out || ['pick', 'stage', 'van'].includes(b.st)) return false; if (!b.prio && this.boxes.filter((x) => x.prio && !x.out).length >= 3) return false; b.prio = !b.prio; return true; }
      case 'retrain': { if (!this.scn.retrain || this.model !== 'v1' || this.retrainAt || this.labels < this.cfg.labels) return false; this.retrainAt = this.t + this.cfg.retrain; this.say('retrain'); return true; }
    }
    return false;
  }
  say(type, x = {}) { this.events.push({ type, t: this.t, ...x }); }

  active(s) { let n = 0; for (const j of this.jobs[s]) if (j) n++; return n; }
  staying(s) { return this.crew[s] - this.leaving[s].length; }              // crew that is not about to walk away
  coming(s) { let n = 0; for (const m of this.moving) if (m.to === s) n++; for (const l of this.leaving) for (const to of l) if (to === s) n++; return n; }
  planned(s) { return this.staying(s) + this.coming(s); }
  idle(s) { return Math.max(0, this.staying(s) - this.active(s)); }

  moveCrew(from, to) {                                                       // -1 is standby
    if (from === to || to >= STATIONS.length || from >= STATIONS.length) return false;
    if (to >= 0 && this.planned(to) >= this.cfg.max[to]) return false;       // no equipment left for them
    if (from < 0) { if (!this.standby) return false; this.standby--; this.walk(-1, to); return true; }
    if (this.staying(from) <= 0) return false;
    if (this.idle(from) > 0) { this.crew[from]--; this.walk(from, to); } else this.leaving[from].push(to); // finishes the job first
    return true;
  }
  walk(from, to) { if (to < 0) this.standby++; else this.moving.push({ from, to, t0: this.t, t1: this.t + this.cfg.walk }); }

  loading() { return this.trains.find((n) => n.st === 'port'); }
  unloading() { return this.trains.find((n) => n.st === 'dry'); }

  // ---- one tick ---------------------------------------------------------------------------
  step() {
    if (this.over) return;
    const t = ++this.t, c = this.cfg;
    if (this.opts.desk) this.opts.desk(this);
    this.moving = this.moving.filter((m) => { if (t < m.t1) return true; this.crew[m.to]++; return false; });
    if (this.retrainAt && t >= this.retrainAt && this.model === 'v1') { this.model = 'v2'; this.say('v2'); }
    this.port(t);
    for (let s = 0; s < STATIONS.length; s++) for (let k = 0; k < this.jobs[s].length; k++) { const j = this.jobs[s][k]; if (j && t >= j.t1) this.finish(s, k, j); }
    for (const b of this.boxes) if (b.t1 && t >= b.t1) this.arrive(b);
    this.rail(t);
    for (const b of this.boxes) if (b.cold && b.cold0 && !b.spoiled && !b.out && t - b.cold0 > c.coldLimit) { b.spoiled = true; this.say('spoiled', { id: b.id }); }
    this.start(t);
    this.measure(t);
    if (t >= (this.scn.length || SHIFT) || this.boxes.every((b) => b.out)) this.finishShift();
  }

  to(b, st, at, dur = 0) { b.st = st; b.at = at; b.t0 = this.t; b.t1 = dur ? this.t + dur : 0; b.stamps.push([st, this.t]); }

  port(t) {
    if (this.berth >= 0) {
      const s = this.ships[this.berth];
      if (s.st === 'in' && t >= s.t0 + 30) { s.st = 'berth'; s.t0 = t; this.say('berth', { ship: this.berth }); }
      if (s.st === 'berth') {
        if (!this.boxes.some((b) => b.ship === this.berth && (b.st === 'ship' || b.st === 'lift'))) { s.st = 'out'; s.t0 = t; s.left = t; this.say('sail', { ship: this.berth }); }
        else if (t > s.etd) this.overstay++;
      }
      if (s.st === 'out' && t >= s.t0 + 35) { s.st = 'gone'; this.berth = -1; }
    }
    if (this.berth < 0) { const i = this.ships.findIndex((s) => s.st === 'sea' && t >= s.eta); if (i >= 0) { this.berth = i; const s = this.ships[i]; s.st = 'in'; s.t0 = t; if (s.eta === 0) s.t0 = t - 30; } }
  }

  finish(s, k, j) {
    const b = j.id === undefined ? null : this.boxes[j.id]; this.jobs[s][k] = null;
    if (this.leaving[s].length) { this.crew[s]--; this.walk(s, this.leaving[s].shift()); }
    switch (STATIONS[s]) {
      case 'quay': if (b.cold) b.cold0 = this.t; this.to(b, 'drive', b.to, this.cfg.drive); break;
      case 'yard': this.to(b, 'lane', b.to); break;
      case 'dry': this.trains[b.set].cars[b.at] = null; this.to(b, 'dry', b.to); this.say('unloaded', { id: b.id }); break;
      case 'check':
        if (b.bad) { this.dry[b.to] = null; b.out = 'seized'; this.to(b, 'gone', 0); this.say('seized', { id: b.id }); }
        else { b.lane = 1; this.to(b, 'dry', b.to); this.say('cleared', { id: b.id }); }
        break;
      case 'inbound': this.dock[b.at] = null; b.lastDock = b.at; b.cold0 = 0; this.to(b, 'rack', b.to); break;
      case 'pick': this.to(b, 'stage', b.to); break;
      case 'van': break;                                                     // van is back, driver is free
    }
  }

  // Moves that run by themselves once started: trucks, the scanner, the last mile.
  arrive(b) {
    b.t1 = 0;
    switch (b.st) {
      case 'drive': this.to(b, 'yard', b.at); break;
      case 'scan': this.portal[b.at] = null; this.to(b, 'hold', b.to); this.judge(b); break;
      case 'load': this.hold[b.from] = null; this.to(b, 'wagon', b.at); break;
      case 'truck': this.dry[b.from] = null; this.to(b, 'dock', b.at); break;
      case 'van': {
        this.to(b, 'gone', b.store); b.done = this.t; const late = this.t > b.due;
        b.out = b.bad ? 'missed' : b.spoiled ? 'spoiled' : late ? 'late' : 'ontime'; this.say(b.out, { id: b.id }); break;
      }
    }
  }

  // The scan model has spoken. Above the line the box leaves without anyone looking at it.
  judge(b) {
    const v = b.ai[this.model]; b.match = v.match; b.model = this.model;
    let ok = v.match >= this.threshold;
    if (this.cfg.fusion) ok = Math.abs(b.kg / b.declaredKg - 1) > .045 ? false : ok || v.match >= this.threshold - 30;
    this.say('scanned', { id: b.id, ok });
    if (ok) this.decide(b, 1, true); else this.say('flag', { id: b.id });
  }
  decide(b, v, auto) {
    b.decided = v; b.auto = auto; b.lane = v; b.decidedAt = this.t; b.stamps.push(['decided', this.t]);
    if (!auto) { if (b.main === b.declared && b.main === this.scn.fresh) this.labels++; this.say('decided', { id: b.id, v }); }
  }

  rail(t) {
    const c = this.cfg, set = (n, st, dur = 0) => { n.st = st; n.t0 = t; n.t1 = dur ? t + dur : 0; };
    for (const n of this.trains) {
      if (n.st === 'go' && t >= n.t1) set(n, 'waitDry');
      if (n.st === 'waitDry' && !this.unloading()) { set(n, 'dry'); this.say('trainIn'); }
      if (n.st === 'dry' && n.cars.every((x) => x === null)) set(n, 'back', c.back);
      if (n.st === 'back' && t >= n.t1) set(n, 'waitPort');
      if (n.st === 'waitPort' && !this.loading()) { set(n, 'port'); n.go = false; }
      if (n.st !== 'port') continue;
      const on = n.cars.filter((x) => x !== null).length; if (!on || this.boxes.some((b) => b.st === 'load')) continue;
      const upstream = this.boxes.some((b) => !b.out && ['ship', 'lift', 'drive', 'yard', 'haul', 'lane', 'scan', 'hold'].includes(b.st));
      const table = this.scn.timetable, due = table ? table.some((x) => t >= x && x > n.t0 && x > t - 5) : on === n.cars.length;
      if (due || n.go || !upstream) { set(n, 'go', c.ride); this.trips++; for (const id of n.cars) if (id !== null) { const b = this.boxes[id]; b.left = t; b.stamps.push(['ride', t]); } this.say('trainOut', { n: on }); }
    }
  }

  // Who goes next. Tagged boxes first, then the house rule.
  next(list) {
    if (!list.length) return null;
    const key = this.cfg.seq === 'due' ? (b) => b.due : (b) => b.t0 * 1000 + b.id;
    return list.reduce((a, b) => (a.prio !== b.prio ? (a.prio ? a : b) : key(b) < key(a) ? b : a));
  }
  at(st, f = () => true) { return this.boxes.filter((b) => b.st === st && !b.out && f(b)); }
  closed(s, t) { return (this.scn.stops || []).some((x) => x.s === s && t >= x.t0 && t < x.t1); }
  begin(s, b, dur, x = {}) { const k = free(this.jobs[s]); this.jobs[s][k] = { id: b?.id, t0: this.t, t1: this.t + dur, ...x }; return k; }
  ready(s) { return this.active(s) < this.staying(s) && free(this.jobs[s]) >= 0; }

  start(t) {
    const c = this.cfg, T = c.time; let b, k;
    // Work backwards from the shop, so space opens up before the next box needs it.
    while (this.ready(ST.van) && (b = this.next(this.at('stage')))) {
      const load = [b]; if (c.vanLoad > 1) { const o = this.next(this.at('stage', (x) => x !== b)); if (o) load.push(o); }
      load.sort((x, y) => c.drop[x.store] - c.drop[y.store]);
      let at = 0; const far = Math.max(...load.map((x) => c.drop[x.store])); load.forEach((x, i) => { x.leg = Math.max(at, c.drop[x.store]) + (i ? 12 : 0); at = x.leg + c.unloadVan; });
      const van = this.begin(ST.van, null, at + far, { ids: load.map((x) => x.id), far, stops: load.map((x) => ({ store: x.store, at: x.leg })) }); this.vans++;
      for (const x of load) { this.stage[x.at] = null; this.to(x, 'van', van, x.leg + c.unloadVan); }
    }
    while (this.ready(ST.pick) && (k = free(this.stage)) >= 0 && (b = this.next(this.at('rack')))) { this.stage[k] = b.id; this.rack[b.at] = null; b.to = k; b.from = b.at; b.by = this.begin(ST.pick, b, T.pick); this.to(b, 'pick', b.at); }
    while (this.ready(ST.inbound) && (k = free(this.rack)) >= 0 && (b = this.next(this.at('dock')))) { this.rack[k] = b.id; b.to = k; b.by = this.begin(ST.inbound, b, T.inbound); this.to(b, 'strip', b.at); }
    while ((k = free(this.dock)) >= 0 && (b = this.next(this.at('dry', (x) => x.lane === 1)))) { this.dock[k] = b.id; b.from = b.at; this.to(b, 'truck', k, c.truck); }
    while (this.ready(ST.check) && (b = this.next(this.at('dry', (x) => x.lane === 2)))) { b.to = b.at; b.by = this.begin(ST.check, b, T.check); this.checks++; this.to(b, 'check', b.by); }
    const here = this.unloading(), going = this.loading();
    if (here) while (this.ready(ST.dry) && (k = free(this.dry)) >= 0 && (b = this.next(this.at('wagon', (x) => x.set === here.id)))) { this.dry[k] = b.id; b.to = k; b.by = this.begin(ST.dry, b, T.dry); this.to(b, 'unload', b.at); }
    if (going && !going.go) while ((k = free(going.cars)) >= 0 && (b = this.next(this.at('hold', (x) => x.decided)))) { going.cars[k] = b.id; b.set = going.id; b.from = b.at; this.to(b, 'load', k, c.load); }
    if (!this.closed('scan', t)) while ((k = free(this.portal)) >= 0 && (b = this.next(this.at('lane'))) ) { const h = free(this.hold); if (h < 0) break; this.hold[h] = b.id; this.portal[k] = b.id; this.lane[b.at] = null; b.to = h; this.to(b, 'scan', k, T.scan); }
    while (this.ready(ST.yard) && !this.closed('yard', t) && (k = free(this.lane)) >= 0 && (b = this.next(this.at('yard')))) {
      const full = this.yard.filter((x) => x !== null).length / c.yardCap > c.crowded && c.reshuffle > 1; if (full) this.reshuffles++;
      this.lane[k] = b.id; this.yard[b.at] = null; b.from = b.at; b.to = k; b.by = this.begin(ST.yard, b, Math.round(T.yard * (full ? c.reshuffle : 1)), { full }); this.to(b, 'haul', b.at);
    }
    if (this.berth >= 0 && this.ships[this.berth].st === 'berth' && !this.closed('quay', t))
      while (this.ready(ST.quay) && (k = free(this.yard)) >= 0 && (b = this.nextOnShip(free(this.jobs[ST.quay])))) { this.yard[k] = b.id; b.to = k; b.by = this.begin(ST.quay, b, T.quay); this.to(b, 'lift', b.at); }
  }
  // Top of the stack first, and cranes on one rail cannot pass each other: crane k stays between its neighbours.
  nextOnShip(k) {
    let lo = -1, hi = BAYS, n = null; const J = this.jobs[ST.quay], crews = Math.max(1, this.staying(ST.quay));
    J.forEach((j, i) => { if (!j) return; const bay = bayOf(this.boxes[j.id].slot); if (i < k) lo = Math.max(lo, bay); else hi = Math.min(hi, bay); });
    const rank = (b) => (Math.floor(bayOf(b.slot) * crews / BAYS) === Math.min(k, crews - 1) ? 0 : 1000) + b.slot;
    for (const b of this.boxes) { if (b.st !== 'ship' || b.ship !== this.berth) continue; const bay = bayOf(b.slot); if (bay > lo && bay < hi && (!n || rank(b) < rank(n))) n = b; }
    return n;
  }

  // Boxes waiting for each station right now.
  queues() {
    const q = zero(), n = this.unloading();
    for (const b of this.boxes) {
      if (b.out) continue;
      if (b.st === 'ship' && b.ship === this.berth) q[ST.quay]++;
      else if (b.st === 'yard') q[ST.yard]++;
      else if (b.st === 'wagon' && n && b.set === n.id) q[ST.dry]++;
      else if (b.st === 'dry') q[b.lane === 2 ? ST.check : ST.inbound]++;
      else if (b.st === 'truck' || b.st === 'dock') q[ST.inbound]++;
      else if (b.st === 'rack') q[ST.pick]++;
      else if (b.st === 'stage') q[ST.van]++;
    }
    return q;
  }
  yor() { return this.yard.filter((x) => x !== null).length / this.cfg.yardCap; }

  measure(t) {
    const m = this.meter, y = this.yor(), q = this.queues(); m.yor += y; m.peak = Math.max(m.peak, y);
    for (let s = 0; s < STATIONS.length; s++) { m.busy[s] += this.active(s); m.paid[s] += this.crew[s]; m.wait[s] += q[s]; }
    if (t % 20 === 0) m.track.push(q);
  }
  finishShift() { this.over = true; for (const b of this.boxes) if (!b.out) b.out = 'left'; this.say('end'); }
}

export function replay(scn, log, opts) {
  const s = new Sim(scn, opts); let i = 0;
  while (!s.over) { while (i < log.length && log[i].t <= s.t) { const { t, ...a } = log[i++]; s.act(a); } s.step(); }
  return s;
}
