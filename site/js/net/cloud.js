// Scores of the daily ship. The whole list of actions goes up, never a score: the server plays the shift again and counts itself.
// Without a backend everything stays on the device.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { clean } from './names.js';

const KEY = 'quay-to-shelf.daily', local = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
const post = async (path, body) => { const c = new AbortController(), late = setTimeout(() => c.abort(), 9000); try { const r = await fetch(SUPABASE_URL + path, { method: 'POST', signal: c.signal, headers: { apikey: SUPABASE_KEY, 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.ok ? await r.json() : null; } catch { return null; } finally { clearTimeout(late); } };
export const cloud = {
  on: !!SUPABASE_URL,
  async sendDaily(p, s) {
    const all = local(), list = (all[s.date] ??= []); list.push({ name: p.name || '', score: s.score, otif: s.otif, me: true }); list.sort((a, b) => b.score - a.score); all[s.date] = list.slice(0, 10); for (const d of Object.keys(all).sort().slice(0, -14)) delete all[d]; try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
    return SUPABASE_URL ? post('/functions/v1/score', { day: s.date, player: p.id, name: clean(p.name), log: s.log }) : null;                                                     // { rank, of, score, otif }
  },
  async daily(date, me) { const rows = SUPABASE_URL ? await post('/rest/v1/rpc/daily_board', { d: date, me }) : null; return rows?.length ? { rows, live: true } : { rows: local()[date] || [], live: !!rows }; },
};
