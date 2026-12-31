// Page helpers: escaping, icons, portraits.
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const clock = (min) => { const m = ((Math.round(min) % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
export const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

const P = {
  door: 'M6 21V4.5l9-2V21M4 21h16M15 5h3.5v16M11.5 12v1.6', pen: 'M4 20l1-4L16.5 4.5l3 3L8 19zM14 7l3 3', dice: 'M5 4.5h14v15H5zM9 8.8v.4M15 14.8v.4M12 11.8v.4M9 14.8v.4M15 8.8v.4',
  story: 'M4 5.5c3-1.6 5.6-1.6 8 0v14c-2.4-1.6-5-1.6-8 0zM20 5.5c-3-1.6-5.6-1.6-8 0v14c2.4-1.6 5-1.6 8 0z', control: 'M3 5h18v11H3zM8 20h8M12 16v4M6.5 12.5l3-3 2.5 2 5-4.5', drive: 'M2.5 6.5H14V16H2.5zM14 9.5h4l3.5 3.5v3H14M7 18.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6M17.4 18.5a1.8 1.8 0 1 0 0-3.6 1.8 1.8 0 0 0 0 3.6',
  crane: 'M7 21V4M2 7h19M7 4l9 3M7 4L3 7M16 7v6M13.5 13h5v4h-5zM4 21h6', fork: 'M3 7v9h8V9.5L8.5 7zM15 4v14h6M5.5 19.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2M10.5 19.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2', race: 'M5 21V3.5M5 4.5h14l-2.6 4L19 12.5H5M9.6 4.5v8M14.4 4.5v8', port: 'M12 7.5a2.2 2.2 0 1 0 0-4.4 2.2 2.2 0 0 0 0 4.4M12 7.5V21M7.5 11h9M4 13.5c.5 4.3 3.4 7 8 7.5 4.6-.5 7.5-3.2 8-7.5',
  view: 'M12 16.2a4.2 4.2 0 1 0 0-8.4 4.2 4.2 0 0 0 0 8.4M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M18.7 5.3l-1.4 1.4M6.7 17.3l-1.4 1.4', arrow: 'M5 12h14M13 6l6 6-6 6', aid: 'M4 7.5h16v12H4zM9 7.5V5h6v2.5M12 10.5v6M9 13.5h6', pause: 'M8.5 5v14M15.5 5v14', play: 'M8 5l11 7-11 7z', sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11', mute: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM16 9.5l5 5M21 9.5l-5 5', horn: 'M4 10v4h3l8 4.5v-13L7 10zM18 8.5a5 5 0 0 1 0 7M7 14l1.2 5h2.3L9.6 15.4', menu: 'M4 7h16M4 12h16M4 17h16', map: 'M3.5 6.5l5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2zM9 4.5v13M15 6.5v13', left: 'M15 5l-7 7 7 7', right: 'M9 5l7 7-7 7', up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7', cam: 'M3 8h4l1.6-2.5h6.8L17 8h4v11H3zM12 16.5a3.4 3.4 0 1 0 0-6.8 3.4 3.4 0 0 0 0 6.8', reset: 'M5 5v5h5M5.5 10a7.5 7.5 0 1 1-1 5', lock: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3', check: 'M5 12.5l4.5 4.5L19 7.5', cross: 'M6 6l12 12M18 6L6 18', star: 'M12 3.5l2.6 5.5 6 .8-4.4 4.1 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.8l6-.8z',
};
export const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;

// Side views of the fleet, filled shapes.
const V = {
  mpv: 'M8 24h52v-8l-9-9c-1-1-2-1.5-4-1.5H12c-2 0-4 2-4 4zM17 28.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9M50 28.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9', cde: 'M6 5h36v19H6zM44 9h10l7 7v8H44zM15 29a5 5 0 1 0 0-10 5 5 0 0 0 0 10M53 29a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
  cdd: 'M3 3h43v21H3zM48 7h12l7 8v9H48zM12 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M21 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M59 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10', wingbox: 'M1 3h53v9H1zM1 13.5h53V24H1zM56 7h11l6 8v9H56zM10 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M20 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M65 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10', trailer: 'M1 4h42v17H1zM1 22h50v2.5H1zM53 7h12l7 8v9H53zM8 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M18 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M52 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10M66 29.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10',
};
export const truckIcon = (v) => `<svg viewBox="0 0 74 31" aria-hidden="true"><path d="${V[v]}"/></svg>`;

// Speaker portraits, drawn from the cast list.
export function face(c) {
  const eye = (x) => `<circle cx="${x}" cy="46" r="2.7" fill="#22191a"/>`;
  return `<svg class="face" viewBox="0 0 92 92" aria-hidden="true"><path d="M10 92c2-19 15-27 36-27s34 8 36 27z" fill="${c.top}"/><path d="M34 60h24v10c-3 6-21 6-24 0z" fill="${c.skin}"/>${c.scarf ? `<path d="M18 50c-3-26 12-36 28-36s31 10 28 36c-1 14-8 24-14 28H32c-6-4-13-14-14-28z" fill="#12818c"/>` : `<path d="M24 46c-3-20 8-29 22-29s25 9 22 29z" fill="${c.hair}"/>`}<ellipse cx="46" cy="47" rx="18.5" ry="21" fill="${c.skin}"/>${c.scarf ? '<path d="M27.5 45c1-15 9-20 18.5-20s17.5 5 18.5 20c-3-9-9-12-18.5-12s-15.5 3-18.5 12z" fill="#0f7580"/>' : `<path d="M27.5 42c1-13 9-18 18.5-18s17.5 5 18.5 18c-5-7-10-9-18.5-9s-13.5 2-18.5 9z" fill="${c.hair}"/>`}${c.helmet ? `<path d="M23 36c0-17 11-24 23-24s23 7 23 24z" fill="${c.helmet}"/><path d="M19 35h54v5H19z" fill="#dfe4e2"/>` : ''}${c.cap ? `<path d="M25 34c0-13 9-19 21-19s21 6 21 19z" fill="${c.cap}"/><path d="M44 31h33c1 3-1 6-4 6H44z" fill="${c.cap}"/>` : ''}${eye(38.5)}${eye(53.5)}<path d="M39 57.5c4 3.5 10 3.5 14 0" stroke="#7a3f2a" stroke-width="2.2" fill="none" stroke-linecap="round"/>${c.glasses ? '<g fill="none" stroke="#22191a" stroke-width="2"><circle cx="38.5" cy="46" r="6.5"/><circle cx="53.5" cy="46" r="6.5"/><path d="M45 46h2"/></g>' : ''}</svg>`;
}
