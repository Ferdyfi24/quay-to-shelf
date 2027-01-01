// Drag, pinch, twist, wheel and tap on the canvas, plus held keys and on-screen buttons. There are no modes to switch between:
// drag is the left button or one finger, other is the right or middle button, Shift or Ctrl, or two fingers moving side by side.
// On a map drag slides and other turns; behind a vehicle it is the other way round.
export class Gestures {
  constructor(el, h) {
    this.pts = new Map(); this.h = h; this.moved = 0; this.other = false; const on = (t, f, o) => { el.addEventListener(t, f, o); (this.off ??= []).push(() => el.removeEventListener(t, f, o)); };
    on('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); this.pts.set(e.pointerId, [e.clientX, e.clientY]); if (this.pts.size === 1) { this.moved = 0; this.other = e.button > 0 || e.shiftKey || e.ctrlKey; h.down?.(this.other); } this.two = ''; for (const p of this.pts.values()) { p[2] = p[0]; p[3] = p[1]; } this.gap = this.span(); this.ang = this.angle(); });
    on('pointermove', (e) => { const p = this.pts.get(e.pointerId); if (!p) return h.hover?.(e.clientX, e.clientY); const dx = e.clientX - p[0], dy = e.clientY - p[1]; this.moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY; if (this.pts.size === 1) { if (this.moved > 6) (this.other && h.other ? h.other : h.drag)?.(dx, dy, e); } else { this.two ||= this.kind(); const g = this.span(), a = this.angle(); if (this.two === 'pinch') { const [cx, cy] = this.mid(); if (this.gap) h.zoom?.(this.gap / g, cx, cy); if (h.twist) { const d = Math.atan2(Math.sin(a - this.ang), Math.cos(a - this.ang)); if (Math.abs(d) < .5) h.twist(d); } h.both?.(dx / 2, dy / 2, { clientX: cx, clientY: cy }); } else if (this.two) (h.other ?? h.drag)?.(dx / 2, dy / 2, e); this.gap = g; this.ang = a; } });
    const up = (e) => { if (!this.pts.delete(e.pointerId)) return; if (this.moved <= 6 && !this.pts.size && e.type === 'pointerup' && !this.other) h.tap?.(e.clientX, e.clientY); if (!this.pts.size) h.up?.(); this.two = 'side'; if (this.pts.size) this.moved = 7; this.gap = this.span(); this.ang = this.angle(); }; on('pointerup', up); on('pointercancel', up);
    on('contextmenu', (e) => e.preventDefault()); if (h.dbl) on('dblclick', (e) => h.dbl(e.clientX, e.clientY));
    on('wheel', (e) => { e.preventDefault(); h.zoom?.(Math.exp(e.deltaY * .0012), e.clientX, e.clientY); }, { passive: false });
  }
  // two fingers going the same way, or pinching and twisting? Told apart once both have moved a little.
  kind() { const [a, b] = [...this.pts.values()], ax = a[0] - a[2], ay = a[1] - a[3], bx = b[0] - b[2], by = b[1] - b[3], A = Math.hypot(ax, ay), B = Math.hypot(bx, by); if (A > 5 && B > 5) return (ax * bx + ay * by) / (A * B) > .7 ? 'side' : 'pinch'; return Math.max(A, B) > 26 ? 'pinch' : ''; }
  mid() { const [a, b] = [...this.pts.values()]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }
  span() { const [a, b] = [...this.pts.values()]; return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; }
  angle() { const [a, b] = [...this.pts.values()]; return a && b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0; }
  dispose() { for (const f of this.off) f(); }
}
// The pointer resting at the edge of the window slides the map that way, as in a strategy game: only a mouse, only while the
// window is in front and nothing is being dragged. step() gives a direction and a speed that builds up from 0 to 1.
export class Edge {
  constructor(el, busy = () => false, zone = 14) {
    this.el = el; this.busy = busy; this.x = this.y = this.t = 0; const near = (v, n, z) => (v < z ? -1 : v > n - z ? 1 : 0), clear = () => this.set(0, 0);
    this.mv = (e) => { if (e.pointerType !== 'mouse' || e.buttons) return clear(); const w = innerWidth, h = innerHeight; let x = near(e.clientX, w, zone), y = near(e.clientY, h, zone); if (x && !y) y = near(e.clientY, h, h * .12); else if (y && !x) x = near(e.clientX, w, w * .08); this.set(x, y); };
    this.out = (e) => { if (!e.relatedTarget) clear(); }; addEventListener('pointermove', this.mv); addEventListener('pointerdown', clear); addEventListener('blur', clear); document.addEventListener('pointerout', this.out); this.clear = clear;
  }
  set(x, y) { if (x === this.x && y === this.y) return; if (!x && !y) this.t = 0; this.x = x; this.y = y; this.el.style.cursor = x || y ? (y < 0 ? 'n' : y > 0 ? 's' : '') + (x < 0 ? 'w' : x > 0 ? 'e' : '') + '-resize' : ''; }
  step(dt) { if (!(this.x || this.y) || this.busy() || !document.hasFocus()) { this.t = 0; return null; } this.t += dt; const k = Math.min(1, Math.max(0, this.t - .14) / .5), n = Math.hypot(this.x, this.y); return k ? [this.x / n * k, this.y / n * k] : null; }
  dispose() { this.set(0, 0); removeEventListener('pointermove', this.mv); removeEventListener('pointerdown', this.clear); removeEventListener('blur', this.clear); document.removeEventListener('pointerout', this.out); }
}
// The compass: pull it to turn and tilt the view with one finger or a touchpad, tap it to go back to the start.
export function dial(el, S, home) {
  let far = 0, at = null; el.addEventListener('pointerdown', (e) => { e.preventDefault(); far = 0; at = [e.clientX, e.clientY]; el.setPointerCapture?.(e.pointerId); S.down(); }); el.addEventListener('pointermove', (e) => { if (!at) return; const dx = e.clientX - at[0], dy = e.clientY - at[1]; at = [e.clientX, e.clientY]; far += Math.abs(dx) + Math.abs(dy); if (far > 5) S.drag(dx * 1.5, dy * 1.5); }); const up = () => { if (at) S.up(); at = null; }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('click', (e) => { e.stopPropagation(); if (far <= 5) home(); far = 0; });
}
const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'act', KeyQ: 'ccw', KeyE: 'cw' };
export class Held { // which directions are down, from keys or from buttons with data-k. c: every key that is down, by its place on the keyboard
  constructor(root, press) {
    this.s = {}; this.c = {}; this.press = press; const typing = (e) => /INPUT|TEXTAREA/.test(e.target.tagName);
    this.kd = (e) => { if (typing(e)) return; this.c[e.code] = true; const k = MAP[e.code]; if (!k) return; e.preventDefault(); if (!this.s[k]) press?.(k); this.s[k] = true; }; this.ku = (e) => { this.c[e.code] = false; const k = MAP[e.code]; if (k) this.s[k] = false; }; this.bl = () => { this.s = {}; this.c = {}; };
    addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); addEventListener('blur', this.bl);
    this.root = root; this.pd = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); b.setPointerCapture?.(e.pointerId); const k = b.dataset.k; if (!this.s[k]) press?.(k); this.s[k] = true; b.classList.add('on'); const end = () => { this.s[k] = false; b.classList.remove('on'); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.removeEventListener(t, end); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end); };
    root.addEventListener('pointerdown', this.pd);
  }
  get x() { return (this.s.right ? 1 : 0) - (this.s.left ? 1 : 0); } get y() { return (this.s.up ? 1 : 0) - (this.s.down ? 1 : 0); }
  dispose() { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); removeEventListener('blur', this.bl); this.root.removeEventListener('pointerdown', this.pd); }
}
