// A very small client for Supabase Realtime: one socket, one channel, broadcast only. It speaks protocol 1.0.0,
// keeps the line open with a heartbeat and calls back in when a phone loses its connection for a moment.
export async function channel(url, key, name, hear, { Socket = WebSocket, wait = 7000 } = {}) {
  const topic = `realtime:${name}`, address = `${url.replace(/^http/, 'ws')}/realtime/v1/websocket?apikey=${encodeURIComponent(key)}&vsn=1.0.0`; let ws = null, ref = 0, beat = null, closed = false, tries = 0;
  const put = (event, payload, t = topic) => { if (ws?.readyState === 1) ws.send(JSON.stringify({ topic: t, event, payload, ref: String(++ref), join_ref: t === topic ? '1' : null })); };
  const dial = () => new Promise((ok, no) => {
    const s = ws = new Socket(address), late = setTimeout(() => { s.close(); no(new Error('Realtime did not answer')); }, wait); let joined = false; ref = 0;
    s.onopen = () => put('phx_join', { config: { broadcast: { ack: false, self: false }, presence: { enabled: false }, private: false } });
    s.onmessage = (e) => {
      let m; try { m = JSON.parse(e.data); } catch { return; } if (m.topic !== topic) return;
      if (m.event === 'broadcast') hear(m.payload?.payload); else if (m.event === 'phx_reply' && !joined && m.ref === '1') { clearTimeout(late); if (m.payload?.status === 'ok') { joined = true; tries = 0; ok(); } else { s.close(); no(new Error(m.payload?.response?.reason || 'Realtime refused')); } }
    };
    s.onclose = () => { clearTimeout(late); if (!joined) no(new Error('Realtime closed')); else if (!closed && s === ws && tries < 6) setTimeout(() => { if (!closed) dial().catch(() => {}); }, 400 * 2 ** tries++); };
    s.onerror = () => {};
  });
  await dial(); beat = setInterval(() => put('heartbeat', {}, 'phoenix'), 20000);
  return { send: (d) => put('broadcast', { type: 'broadcast', event: 'm', payload: d }), close: () => { if (closed) return; closed = true; clearInterval(beat); put('phx_leave', {}); ws?.close(); } };
}
