// The seven shifts and the daily one. A level says what arrives, who is on duty and what is new today.
import { Rng, hash } from './rng.js';
import { STORE_OF, SHIFT, ST } from './config.js';
import { CARGO, C, TARE } from '../ai/cargo.js';
import { randomLoad } from '../ai/xray.js';

// ISO 6346: four letters, six digits and a check digit that catches typing mistakes.
// The owner codes are made up, the check digit is computed the real way.
export function containerNo(owner, serial) {
  const s = owner + String(serial).padStart(6, '0'); let sum = 0;
  for (let i = 0; i < 10; i++) { const c = s.charCodeAt(i); let v = c < 58 ? c - 48 : c - 55; if (c >= 65) v += Math.floor((v - 1) / 10); sum += v * 2 ** i; }
  return `${owner} ${s.slice(4)} ${(sum % 11) % 10}`;
}

const DUE0 = 960; // first shop deadline, 288 minutes into the shift
const GOODS = ['apparel', 'shoes', 'bottles', 'tyres', 'electronics', 'motorbikes', 'furniture'];

// crew: quay, yard, dry port, inspection, receiving, picking, delivery
export const LEVELS = [
  { id: 'mon', seed: 101, boxes: 14, bad: 1, crew: [2, 1, 1, 0, 1, 1, 2], light: 'morning', rough: [0, .35], goal: { otif: 80, dwell: 1.8 }, offer: ['due', 'xtrain', 'slot'] },
  { id: 'tue', seed: 202, boxes: 17, bad: 4, crew: [2, 2, 1, 1, 1, 1, 1], light: 'noon', rough: [.1, .6], goal: { otif: 85, dwell: 1.6 }, offer: ['fusion', 'smed', 'docks'] },
  { id: 'wed', seed: 303, boxes: 19, bad: 2, crew: [2, 2, 1, 0, 2, 1, 2], light: 'dusk', rough: [.1, .6], timetable: [300, 480, 660, 840, 1020, 1200, 1380], goal: { otif: 80, dwell: 1.8 }, offer: ['long', 'due', 'milk'] },
  { id: 'thu', seed: 404, boxes: 19, bad: 2, cold: 6, crew: [2, 2, 1, 1, 2, 1, 2], light: 'night', rough: [.1, .7], goal: { otif: 80, dwell: 1.7 }, offer: ['asc', 'xtrain', 'docks'] },
  { id: 'fri', seed: 505, boxes: 20, bad: 3, fresh: 'escooters', freshN: 8, retrain: true, crew: [2, 2, 1, 1, 2, 1, 2], light: 'noon', rough: [.1, .6], goal: { otif: 85, dwell: 1.6 }, offer: ['scan2', 'fusion', 'slot'] },
  { id: 'sat', seed: 606, boxes: 23, bad: 4, model: 'v2', crew: [2, 2, 1, 1, 2, 1, 2], light: 'storm', rough: [.6, 1], stops: [{ s: 'quay', t0: 180, t1: 300 }, { s: 'quay', t0: 520, t1: 600 }, { s: 'scan', t0: 640, t1: 760 }], goal: { otif: 80, dwell: 1.7 }, offer: ['asc', 'smed', 'milk'] },
  { id: 'sun', seed: 707, boxes: 28, bad: 5, cold: 4, fresh: 'escooters', freshN: 4, model: 'v2', ships: 2, length: 2000, crew: [3, 2, 2, 1, 2, 2, 2], light: 'dawn', rough: [.1, .7], goal: { otif: 80, dwell: 1.5 }, offer: [] },
];

// Everyone who plays on the same date gets the same ship.
export function dailyLevel(date) {
  const seed = hash('quay-to-shelf/' + date), r = new Rng(seed);
  return { id: 'daily', date, seed, boxes: 20, bad: r.int(2, 4), cold: r.pick([0, 0, 4]), model: 'v2', crew: [2, 2, 1, 1, 2, 1, 2], light: r.pick(['morning', 'noon', 'dusk', 'night', 'dawn']), rough: [.1, .8], goal: { otif: 85, dwell: 1.6 }, offer: [], upgrades: r.shuffle(['due', 'xtrain', 'smed', 'docks', 'slot', 'milk', 'long']).slice(0, 2) };
}

export function makeScenario(level, upgrades = []) {
  const r = new Rng(level.seed), n = level.boxes, ships = level.ships || 1, len = level.length || SHIFT;
  // what is really inside, and what the papers say
  const kinds = [];
  for (let i = 0; i < n; i++) kinds.push(i < (level.cold || 0) ? 'frozen' : i < (level.cold || 0) + (level.freshN || 0) ? level.fresh : r.pick(GOODS));
  const deck = r.shuffle(kinds), badAt = new Set(r.shuffle(deck.map((_, i) => i).filter((i) => i > 1 && deck[i] !== level.fresh && deck[i] !== 'frozen')).slice(0, level.bad));
  const first = level.ships > 1 ? Math.ceil(n * .55) : n;
  // deadlines run in order, then neighbours are swapped so the ship order is never quite the right order
  const dues = []; for (let i = 0; i < n; i++) dues.push(DUE0 + Math.round((len - 70 - DUE0) * (i / (n - 1))));
  for (let k = 0; k < n * 2; k++) { const i = r.int(0, n - 1), j = Math.min(n - 1, i + r.int(1, 5)); [dues[i], dues[j]] = [dues[j], dues[i]]; }
  const boxes = deck.map((kind, i) => {
    const declared = C[kind], bad = badAt.has(i), whole = bad && r.chance(.35);
    const other = () => { let k; do k = C[r.pick(GOODS)]; while (k === declared); return k; };
    const spec = randomLoad(r, { main: whole ? other() : declared, hidden: bad && !whole ? other() : null, rough: level.rough, cover: [.2, .75] });
    const cols = spec.c1 - spec.c0, h = spec.hidden, dens = (k) => CARGO[k].tpc;
    const net = h ? dens(spec.main) * (cols - (h.c1 - h.c0) * (1 - h.cover)) + dens(h.cls) * (h.c1 - h.c0) : dens(spec.main) * cols;
    const kg = Math.round((net * spec.fill * r.range(.985, 1.015) + TARE) * 1000), declaredKg = Math.round((dens(declared) * cols * spec.fill + TARE) * 100) * 10;
    return {
      no: containerNo(r.pick(['QTSU', 'SNDU', 'KRNU', 'MBRU']), r.int(100000, 999999)), declared, main: spec.main, hidden: h ? h.cls : null, bad, whole, spec, kg, declaredKg,
      cold: kind === 'frozen', store: STORE_OF[kind], due: dues[i], ship: i < first ? 0 : 1, slot: i < first ? i : i - first, paint: r.int(0, 6),
    };
  });
  return {
    id: level.id, seed: level.seed, boxes, crew: level.crew.slice(), threshold: 80, upgrades, length: len, light: level.light, goal: level.goal, date: level.date,
    ships: Array.from({ length: ships }, (_, i) => ({ eta: i ? 560 : 0, etd: i ? 1500 : 640 + (ships > 1 ? 0 : (n - 14) * 26) })),
    mods: { ...(level.model ? { model: level.model } : {}) }, timetable: level.timetable, stops: level.stops, fresh: level.fresh ? C[level.fresh] : null, retrain: !!level.retrain,
  };
}

// The scan model reads every box once, before the shift starts.
export function attachScans(scn, models, scan) { for (const b of scn.boxes) b.ai = { v1: scan(models.v1, b.spec, b.declared), v2: scan(models.v2, b.spec, b.declared) }; return scn; }
