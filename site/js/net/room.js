// Open rooms. All a room needs is a channel that repeats what one player says to the others,
// so the same code runs over Supabase Realtime, over two tabs on one machine, or alone with bots.
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { nick } from './names.js';

const GONE = 7000, ROOMS = 8;                                             // silent for this long means they left
const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) < 1e7, id = (x) => typeof x === 'string' && /^[\w-]{3,40}$/.test(x), tint = (x) => (typeof x === 'string' && /^\w{1,12}$/.test(x) ? x : undefined);
// Anyone can open the page and send anything, so nothing is believed before it has the right shape.
const SHAPE = {
  hi: (d, f) => (Number.isSafeInteger(d.since) ? { name: nick(d.name, f), since: d.since, busy: !!d.busy, v: tint(d.v) } : null), bye: () => ({}),
  s: (d) => { for (const k in d) if (!num(d[k])) return null; return d; },
  start: (d) => (num(d.seed) && Array.isArray(d.who || d.seats) && (d.who || d.seats).length <= 4 ? { seed: d.seed >>> 0, who: (d.who || d.seats).filter((w) => w && id(w.id)).map((w) => ({ id: w.id, name: nick(w.name, w.id), v: tint(w.v) })) } : null),
  fin: (d) => (num(d.time) && d.time > 5 ? { time: d.time } : null),
};
export function shape(m) { if (!m || typeof m !== 'object' || !id(m.f) || !Object.hasOwn(SHAPE, m.k)) return null; const d = m.d && typeof m.d === 'object' ? m.d : {}; const out = SHAPE[m.k](d, m.f); return out && { f: m.f, k: m.k, d: out }; }

export function join(kind, me, on, { url = SUPABASE_URL, key = SUPABASE_KEY } = {}) {
  const peers = new Map(), local = new URLSearchParams(globalThis.location?.search).has('tabs') && 'BroadcastChannel' in globalThis; let ch = null, no = 1, closed = false, spoke = 0, turn = 0; const info = { ...me, since: Date.now(), busy: false };
  const say = (k, d) => { spoke = Date.now(); ch?.send({ f: me.id, k, d }); }, hello = () => say('hi', { name: info.name, since: info.since, busy: info.busy, v: info.v });
  const hear = (raw) => {
    const m = shape(raw); if (closed || !m || m.f === me.id) return; const p = peers.get(m.f); if (p) p.seen = Date.now();
    if (m.k === 'hi') { peers.set(m.f, { ...m.d, id: m.f, seen: Date.now() }); if (!p) { hello(); on.join?.(m.f); } } else if (m.k === 'bye') { peers.delete(m.f); on.leave?.(m.f); }
    else if (m.k === 's') on.state?.(m.f, m.d); else if (m.k !== 'start' || m.f === first()) on.event?.(m.k, m.d, m.f);                    // only the host may start
  };
  const people = () => [{ ...info }, ...peers.values()].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1)), first = () => { const P = people(); return (P.find((p) => !p.busy) || P[0]).id; };                                             // whoever has waited longest and is not in a game
  const open = async () => {
    const mine = ++turn; peers.clear(); ch?.close(); ch = null; const name = on.code ? `${kind}-x-${on.code}` : `${kind}-${no}`;
    if (local) { const b = new BroadcastChannel('quay/' + name); b.onmessage = (e) => hear(e.data); ch = { send: (m) => b.postMessage(m), close: () => b.close() }; }
    else if (url) { const { channel } = await import('./realtime.js'), c = await channel(url, key, 'qts-' + name, hear).catch(() => null); if (closed || mine !== turn) return c?.close(); ch = c; room.online = !!c; if (!c) return on.offline?.(); }
    hello();
    // a full or already running room sends newcomers one door further
    setTimeout(() => { if (closed || info.busy || mine !== turn) return; const p = [...peers.values()], early = p.filter((x) => x.since < info.since || (x.since === info.since && x.id < me.id)); if (on.code) { if (early.length >= (on.full || 4)) on.crowded?.(); } else if (early.length >= (on.full || 4) || p.some((x) => x.busy)) move(); }, 1500);
  };
  const move = () => { if (closed || on.code || no >= ROOMS) return; say('bye', {}); no++; info.since = Date.now(); info.busy = false; open(); };
  const beat = setInterval(() => { const now = Date.now(); if (now - spoke > 1900) hello(); for (const [k, p] of peers) if (now - p.seen > GONE) { peers.delete(k); on.leave?.(k); } }, 1000);
  const room = {
    online: local || !!url, ready: local || !!url, people, peers, move, host: () => first() === me.id, set: (x) => { Object.assign(info, x); hello(); }, event: (k, d) => say(k, d),
    send: (d) => { if (peers.size) say('s', d); },                       // nobody there, nothing to say
    // Fewer updates when more people listen: a full room costs about 40 messages a second, and the free plan allows 100.
    pace: () => Math.max(200, 100 * (peers.size + 1)),
    close: () => { if (closed) return; say('bye', {}); closed = true; clearInterval(beat); const c = ch; setTimeout(() => c?.close(), 60); },
  };
  open(); return room;
}
