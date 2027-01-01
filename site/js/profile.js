// The player: name, level, coins, story progress, tasks. Kept in this browser, and in the cloud when there is one.
import { Rng, hash } from './sim/rng.js';

const KEY = 'quay-to-shelf.v1';
const blank = () => ({ id: Math.random().toString(36).slice(2, 10) + Date.now().toString(36), name: '', lang: null, sound: true, xp: 0, coins: 0, paint: 'red', paints: ['red'], chapter: 0, stars: {}, upgrades: [], stats: {}, tasks: {}, best: {}, seen: {} });
export function load() { let p = blank(); try { p = { ...p, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch {} return p; }
export function save(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); } catch {} p.dirty = true; }

export const levelOf = (xp) => 1 + Math.floor(Math.sqrt(xp / 90));
export const levelAt = (n) => 90 * (n - 1) ** 2;
export function reward(p, xp, coins) { const a = levelOf(p.xp); p.xp += xp; p.coins += coins; return levelOf(p.xp) > a; }
export function count(p, stats) { for (const k in stats) if (stats[k]) p.stats[k] = Math.round(((p.stats[k] || 0) + stats[k]) * 10) / 10; }

// ---- tasks ----------------------------------------------------------------------------------
// [stat, text key, daily range, weekly factor, monthly factor, xp per unit]
const POOL = [
  ['lifts', 'k_lifts', [5, 9], 5, 18, 9], ['perfect', 'k_perfect', [2, 4], 4, 14, 18], ['pallets', 'k_pallets', [5, 9], 5, 18, 9], ['drops', 'k_drops', [2, 5], 5, 18, 18], ['ontime', 'k_ontime', [2, 4], 5, 18, 22], ['km', 'k_km', [6, 14], 5, 18, 5],
  ['clean', 'k_clean', [1, 2], 4, 12, 42], ['full', 'k_full', [1, 2], 4, 12, 44], ['shifts', 'k_shifts', [1, 2], 4, 12, 48], ['shelf', 'k_shelf', [10, 18], 5, 18, 4], ['caught', 'k_caught', [2, 3], 4, 12, 26], ['races', 'k_races', [1, 2], 4, 14, 36], ['podium', 'k_podium', [1, 1], 3, 9, 60], ['resto', 'k_resto', [1, 2], 5, 16, 34], ['mall', 'k_mall', [1, 1], 4, 12, 46], ['calls', 'k_calls', [6, 12], 5, 18, 8], ['otd', 'k_otd', [6, 12], 5, 18, 7], ['boxes', 'k_boxes', [1, 2], 5, 16, 60], ['tri', 'k_tri', [1, 1], 3, 9, 95], ['met', 'k_met', [1, 2], 3, 8, 24],
];
const two = (n) => String(n).padStart(2, '0');
export const today = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export function week(d = new Date()) { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()), day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); return 'w' + today(x); } // named after its Monday
export const month = (d = new Date()) => 'm' + today(d).slice(0, 7);
export function leftIn(span, d = new Date()) { const e = span === 'day' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) : span === 'week' ? new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 - (d.getDay() + 6) % 7) : new Date(d.getFullYear(), d.getMonth() + 1, 1); return (e - d) / 36e5; }

// Drawn from the player's own id and the date, so two players on the same day get different lists
// and the same player gets the same list back after a reload.
export function draw(id, key, n, factor) {
  const r = new Rng(hash(id + '/' + key)), out = [];
  for (const [stat, text, range, wk, mo, xp] of r.shuffle(POOL)) { if (out.length === n) break; const f = factor === 'day' ? 1 : factor === 'week' ? wk : mo, goal = r.int(range[0], range[1]) * f, pay = Math.round(goal * xp * (f > 1 ? .8 : 1) / 5) * 5; out.push({ stat, text, goal, xp: pay, coins: Math.round(pay * .7 / 5) * 5 }); }
  return out;
}
export function tasks(p, now = new Date()) {
  const spans = { day: [today(now), 3], week: [week(now), 3], month: [month(now), 2] };
  for (const s in spans) { const [key, n] = spans[s]; if (p.tasks[s]?.key !== key) p.tasks[s] = { key, list: draw(p.id, key, n, s).map((k) => ({ ...k, base: p.stats[k.stat] || 0, got: false })) }; }
  return p.tasks;
}
export const progress = (p, k) => Math.max(0, Math.min(k.goal, Math.floor((p.stats[k.stat] || 0) - k.base)));
export const ready = (p) => Object.values(tasks(p)).reduce((a, s) => a + s.list.filter((k) => !k.got && progress(p, k) >= k.goal).length, 0);
