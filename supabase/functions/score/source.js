// Takes the list of actions of a daily shift, plays the shift again with the game's own code and stores what it counted.
// A score sent by a browser would be worth nothing; a list of actions either leads to that score or it does not.
import { dailyLevel, makeScenario, attachScans } from '../../../site/js/sim/levels.js';
import { replay } from '../../../site/js/sim/engine.js';
import { report } from '../../../site/js/sim/report.js';
import { loadModel, scan } from '../../../site/js/ai/model.js';
import { clean } from '../../../site/js/net/names.js';
import v1 from '../../../site/js/ai/model-v1.js';
import v2 from '../../../site/js/ai/model-v2.js';

export class Refused extends Error { constructor(text, status = 400) { super(text); this.status = status; } }
const HOUR = 36e5, int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
const ACTIONS = { crew: (a) => int(a.from, -1, 6) && int(a.to, -1, 6) && { from: a.from, to: a.to }, thr: (a) => int(a.v, 0, 100) && { v: a.v }, desk: (a) => int(a.id, 0, 99) && int(a.v, 1, 2) && { id: a.id, v: a.v }, send: () => ({}), prio: (a) => int(a.id, 0, 99) && { id: a.id }, retrain: () => ({}) };

// Keeps only what the simulation understands, in the order of the clock.
export function check(body, now = Date.now()) {
  const { day, player, name, log } = body || {}; if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw new Refused('day');
  const noon = Date.parse(day + 'T12:00:00Z'); if (!(Math.abs(noon - now) <= 26 * HOUR)) throw new Refused('That ship has sailed', 409);                       // it has to be that date somewhere on earth
  if (!/^[a-z0-9]{8,32}$/.test(player)) throw new Refused('player'); if (!Array.isArray(log) || log.length > 1500) throw new Refused('log'); let last = 0;
  return { day, player, name: clean(name), log: log.map((a) => { const f = a && Object.hasOwn(ACTIONS, a.a) && ACTIONS[a.a](a); if (!f || !int(a.t, last, 4000)) throw new Refused('log'); last = a.t; return { a: a.a, ...f, t: a.t }; }) };
}

const models = { v1: loadModel(v1), v2: loadModel(v2) }; let ship = null;                                       // the same ship serves everybody who plays that day
export function count(day, log) { if (ship?.day !== day) { const L = dailyLevel(day); ship = { day, scn: attachScans(makeScenario(L, L.upgrades), models, scan) }; } const r = report(replay(ship.scn, log)); return { score: r.kpi.margin, otif: r.kpi.otif }; }

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'apikey, authorization, content-type, x-client-info', 'access-control-allow-methods': 'POST, OPTIONS' };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });
export async function handle(req, save, now = Date.now()) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS }); if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
  try { const text = await req.text(); if (text.length > 120000) throw new Refused('Too long', 413); let body; try { body = JSON.parse(text); } catch { throw new Refused('JSON'); } const x = check(body, now); return json(await save({ ...x, ...count(x.day, x.log) })); }
  catch (e) { if (!(e instanceof Refused)) console.error(e); return json({ error: e instanceof Refused ? e.message : 'Something broke on our side' }, e.status || 500); }
}

// Stores through the database function. The secret key never leaves the server.
export const saver = (env, get = fetch) => async ({ day, player, name, score, otif, log }) => {
  const url = env('SUPABASE_URL'), keys = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'), key = keys.default || Object.values(keys)[0] || env('SUPABASE_SERVICE_ROLE_KEY'), old = key?.startsWith('ey');
  const r = await get(`${url}/rest/v1/rpc/save_score`, { method: 'POST', headers: { apikey: key, ...(old ? { authorization: `Bearer ${key}` } : {}), 'content-type': 'application/json' }, body: JSON.stringify({ p_day: day, p_player: player, p_name: name, p_score: score, p_otif: otif, p_log: log }) });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw e.code === 'P0001' ? new Refused(e.message, 429) : new Error(`${r.status} ${e.message || ''}`); } return r.json();
};
if (globalThis.Deno?.serve) { const save = saver((k) => Deno.env.get(k)); Deno.serve((req) => handle(req, save)); }
