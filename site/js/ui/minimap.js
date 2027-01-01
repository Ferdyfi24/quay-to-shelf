// The small map in the corner, north up: where everything is and which piece of ground you are looking at. Press or drag on it to go there.
import { edges } from '../city/net.js';
import { BOX, LAND } from '../city/data.js';
import { tolls } from '../city/plan.js';
import { under } from '../world/orbit.js';
import { SCAN, TRACK, SHOPS, STREET, dockSlot, vanDock } from '../world/layout.js';

const R = 2; let sheet = null;
// the street map, drawn once from the same data as the city: { c, k, x0, z0 }, k pixels to a metre
export function citySheet() {
  if (sheet) return sheet; const k = .62, c = document.createElement('canvas'), x0 = BOX[0] - 60, z0 = BOX[1] - 60; c.width = (BOX[2] - x0 + 60) * k; c.height = (BOX[3] - z0 + 60) * k; const x = c.getContext('2d'); x.fillStyle = '#9cc7d3'; x.fillRect(0, 0, c.width, c.height); x.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); x.fillStyle = '#e4e2d8'; for (const p of LAND) { x.beginPath(); for (const r of p) { for (let i = 0; i < r.length; i += 2) i ? x.lineTo(r[i], r[i + 1]) : x.moveTo(r[i], r[i + 1]); x.closePath(); } x.fill('evenodd'); }
  const line = (e, w, col) => { x.beginPath(); e.P.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.lineWidth = w; x.strokeStyle = col; x.stroke(); }; x.lineCap = x.lineJoin = 'round'; for (const e of edges) line(e, e.full * 2 + 4, '#c3c6bf'); for (const e of edges) line(e, e.c === 5 ? 9 : e.W * 2, e.c === 2 ? '#5a676c' : e.c < 5 ? '#6e7b80' : '#8b979a'); for (const q of tolls) { x.beginPath(); q.F.forEach((f, i) => (i ? x.lineTo(f.x, f.z) : x.moveTo(f.x, f.z))); x.lineWidth = 7; x.strokeStyle = 'rgba(226,138,42,.85)'; x.stroke(); } return (sheet = { c, k, x0, z0 });
}
// the working port, in the units of its model
function port(x) {
  const box = (cx, cz, w, h, c) => { x.fillStyle = c; x.fillRect(cx - w / 2, cz - h / 2, w, h); }, bar = (a, b, c, d, w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(a, b); x.lineTo(c, d); x.stroke(); };
  box(0, 0, 400, 400, '#8fbecb'); box(11.8, -7.4, 108.4, 79, '#e4e1d6'); box(-28.7, 0, 27, 66, '#d2cfc3'); box(41, -10.4, 39, 27.4, '#c2c5c1'); box(10, -9, 19, 26, '#bccd9d'); box(6, 24.5, 34, 12, '#bccd9d'); box(-37.2, 1, 5, 62, '#9aa3a5'); box(-31.6, -4, 2.6, 54, '#9aa3a5'); box(SCAN.x, -7, 6, 30, '#9aa3a5'); box(-20.6, 6, 25, 3, '#9aa3a5'); box(5, STREET, 37, 3, '#9aa3a5'); box(21, 10.4, 6.6, 17.6, '#9aa3a5');
  for (const z of TRACK) bar(-28.9, z, 53.8, z, 1.1, '#5a676c'); box(39.3, 7.4, 29.4, 24, '#fbfbf7'); x.strokeStyle = '#0f6f7a'; x.lineWidth = 1; x.strokeRect(24.6, -4.6, 29.4, 24); for (let i = 0; i < 3; i++) box(dockSlot(i).x, -5, 2.4, 1.6, '#0f6f7a'); for (let i = 0; i < 4; i++) box(vanDock(i).x, vanDock(i).z, 3, 1.3, '#f4f6f3'); box(50.7, -14.7, 8, 9.8, '#d98a78'); box(SCAN.x, -5.4, 6.4, 3.4, '#0f6f7a'); for (const s of SHOPS) box(s, 11.6, 5, 4.6, '#e2b37e'); x.fillStyle = '#0f6f7a'; x.beginPath(); x.arc(-14.6, 11.6, 2.2, 0, 7); x.fill();
}
export class MiniMap {
  // w, h in CSS pixels. area: x0, z0 and x1 of what it shows. go(x, z): the player wants to look there
  constructor(host, { w, h, area: [x0, z0, x1], city = false, go }) {
    const c = this.c = document.createElement('canvas'), k = this.k = w / (x1 - x0) * R; c.width = w * R; c.height = h * R; c.style.cssText = `width:${w}px;height:${h}px`; this.x0 = x0; this.z0 = z0; const b = this.base = document.createElement('canvas'); b.width = c.width; b.height = c.height; const x = b.getContext('2d'); if (city) { const s = citySheet(); x.fillStyle = '#9cc7d3'; x.fillRect(0, 0, b.width, b.height); x.drawImage(s.c, (s.x0 - x0) * k, (s.z0 - z0) * k, s.c.width / s.k * k, s.c.height / s.k * k); } else { x.setTransform(k, 0, 0, k, -x0 * k, -z0 * k); port(x); } host.prepend(c); this.x = c.getContext('2d');
    const at = (e) => { const r = c.getBoundingClientRect(); go(x0 + (e.clientX - r.left) / r.width * (x1 - x0), z0 + (e.clientY - r.top) / r.width * (x1 - x0)); }; let on = false; c.addEventListener('pointerdown', (e) => { e.preventDefault(); on = true; c.setPointerCapture?.(e.pointerId); at(e); }); c.addEventListener('pointermove', (e) => { if (on) at(e); }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { on = false; });
  }
  begin() { const x = this.x; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(this.base, 0, 0); return this; }
  dot(a, b, r, col, ring = 0) { const x = this.x; x.beginPath(); x.arc((a - this.x0) * this.k, (b - this.z0) * this.k, r * R, 0, 7); if (ring) { x.strokeStyle = col; x.lineWidth = ring * R; x.stroke(); } else { x.fillStyle = col; x.fill(); } }
  box(a, b, w, h, col, line) { const x = this.x, k = this.k; x.fillStyle = col; x.fillRect((a - w / 2 - this.x0) * k, (b - h / 2 - this.z0) * k, w * k, h * k); if (line) { x.strokeStyle = line; x.lineWidth = R * .7; x.strokeRect((a - w / 2 - this.x0) * k, (b - h / 2 - this.z0) * k, w * k, h * k); } }
  hull(a, b, w, l, col) { const x = this.x, k = this.k, X = (q) => (q - this.x0) * k, Z = (q) => (q - this.z0) * k; x.fillStyle = col; x.beginPath(); x.moveTo(X(a - w / 2), Z(b - l / 2)); x.lineTo(X(a + w / 2), Z(b - l / 2)); x.lineTo(X(a + w / 2), Z(b + l * .3)); x.quadraticCurveTo(X(a + w / 2), Z(b + l * .42), X(a), Z(b + l / 2)); x.quadraticCurveTo(X(a - w / 2), Z(b + l * .42), X(a - w / 2), Z(b + l * .3)); x.fill(); }
  // things that never move, drawn into the ground once: [x, z, width, depth, turn, colour]
  plan(list) { const x = this.base.getContext('2d'), k = this.k; for (const [a, b, w, d, ry, col] of list) { x.setTransform(k * Math.cos(ry), -k * Math.sin(ry), k * Math.sin(ry), k * Math.cos(ry), (a - this.x0) * k, (b - this.z0) * k); x.fillStyle = col; x.beginPath(); x.roundRect(-w / 2, -d / 2, w, d, 1); x.fill(); } x.setTransform(1, 0, 0, 1, 0, 0); return this; }
  // somebody on foot and the way they look
  arrow(a, b, ry, col) { const x = this.x, k = this.k, X = (a - this.x0) * k, Z = (b - this.z0) * k, c = Math.cos(ry), s = -Math.sin(ry), at = (f, r) => [X + (c * f - s * r) * R, Z + (s * f + c * r) * R]; x.beginPath(); x.moveTo(X, Z); x.arc(X, Z, 26 * R, -ry - .5, -ry + .5); x.closePath(); x.fillStyle = 'rgba(255,255,255,.34)'; x.fill(); x.beginPath(); [[7.5, 0], [-5, 4.6], [-2.6, 0], [-5, -4.6]].forEach(([f, r], i) => (i ? x.lineTo(...at(f, r)) : x.moveTo(...at(f, r)))); x.closePath(); x.fillStyle = col; x.strokeStyle = '#fff'; x.lineWidth = 1.8 * R; x.lineJoin = 'round'; x.stroke(); x.fill(); }
  // The ground in the free part of the picture. unit, ox, oz: how the map's own measure relates to metres.
  view(cam, w, h, { l = 0, r = 0, t = 0, b = 0 } = {}, { unit = 1, ox = 0, oz = 0, y = 0, far = 420 } = {}) {
    const x = this.x, k = this.k; x.beginPath(); [[l, t], [w - r, t], [w - r, h - b], [l, h - b]].forEach(([px, py], i) => { const [a, c] = under(cam, w, h, px, py, y, far), u = ((a - ox) / unit - this.x0) * k, v = ((c - oz) / unit - this.z0) * k; i ? x.lineTo(u, v) : x.moveTo(u, v); }); x.closePath(); x.fillStyle = 'rgba(255,255,255,.26)'; x.fill(); x.lineJoin = 'round'; x.lineWidth = 4.2 * R; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke(); x.lineWidth = 1.9 * R; x.strokeStyle = '#14252b'; x.stroke();
  }
}
