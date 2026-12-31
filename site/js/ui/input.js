// Drag, pinch, twist, wheel and tap on the canvas, plus held keys and on-screen buttons. The right button, Shift or a second finger
// moves the view (pan) where a mode has one; without it every drag turns.
export class Gestures {
  constructor(el, h) {
    this.pts = new Map(); this.h = h; this.moved = 0; this.other = false; const on = (t, f, o) => { el.addEventListener(t, f, o); (this.off ??= []).push(() => el.removeEventListener(t, f, o)); };
    on('pointerdown', (e) => { el.setPointerCapture?.(e.pointerId); this.pts.set(e.pointerId, [e.clientX, e.clientY]); if (this.pts.size === 1) { this.moved = 0; this.other = e.button > 0 || e.shiftKey || e.ctrlKey; h.down?.(); } this.gap = this.span(); this.ang = this.angle(); });
    on('pointermove', (e) => { const p = this.pts.get(e.pointerId); if (!p) return h.hover?.(e.clientX, e.clientY); const dx = e.clientX - p[0], dy = e.clientY - p[1]; this.moved += Math.abs(dx) + Math.abs(dy); p[0] = e.clientX; p[1] = e.clientY; if (this.pts.size === 1) { if (this.moved > 6) (this.other && h.pan ? h.pan : h.drag)?.(dx, dy, e); } else { const g = this.span(), a = this.angle(); if (this.gap) h.zoom?.(this.gap / g, e.clientX, e.clientY); this.gap = g; if (h.twist) { const d = Math.atan2(Math.sin(a - this.ang), Math.cos(a - this.ang)); if (Math.abs(d) < .5) h.twist(d); } this.ang = a; (h.pan ?? h.drag)?.(dx / 2, dy / 2, e); } });
    const up = (e) => { if (!this.pts.delete(e.pointerId)) return; if (this.moved <= 6 && !this.pts.size && e.type === 'pointerup' && !this.other) h.tap?.(e.clientX, e.clientY); if (!this.pts.size) h.up?.(); this.gap = this.span(); this.ang = this.angle(); }; on('pointerup', up); on('pointercancel', up);
    on('contextmenu', (e) => e.preventDefault()); if (h.dbl) on('dblclick', (e) => h.dbl(e.clientX, e.clientY));
    on('wheel', (e) => { e.preventDefault(); h.zoom?.(Math.exp(e.deltaY * .0012), e.clientX, e.clientY); }, { passive: false });
  }
  span() { const [a, b] = [...this.pts.values()]; return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0; }
  angle() { const [a, b] = [...this.pts.values()]; return a && b ? Math.atan2(b[1] - a[1], b[0] - a[0]) : 0; }
  dispose() { for (const f of this.off) f(); }
}
const MAP = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'act' };
export class Held { // which directions are down, from keys or from buttons with data-k
  constructor(root, press) {
    this.s = {}; this.press = press; const typing = (e) => /INPUT|TEXTAREA/.test(e.target.tagName);
    this.kd = (e) => { const k = MAP[e.code]; if (!k || typing(e)) return; e.preventDefault(); if (!this.s[k]) press?.(k); this.s[k] = true; }; this.ku = (e) => { const k = MAP[e.code]; if (k) this.s[k] = false; }; this.bl = () => { this.s = {}; };
    addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); addEventListener('blur', this.bl);
    this.root = root; this.pd = (e) => { const b = e.target.closest('[data-k]'); if (!b) return; e.preventDefault(); b.setPointerCapture?.(e.pointerId); const k = b.dataset.k; if (!this.s[k]) press?.(k); this.s[k] = true; b.classList.add('on'); const end = () => { this.s[k] = false; b.classList.remove('on'); for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.removeEventListener(t, end); }; for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, end); };
    root.addEventListener('pointerdown', this.pd);
  }
  get x() { return (this.s.right ? 1 : 0) - (this.s.left ? 1 : 0); } get y() { return (this.s.up ? 1 : 0) - (this.s.down ? 1 : 0); }
  dispose() { removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); removeEventListener('blur', this.bl); this.root.removeEventListener('pointerdown', this.pd); }
}
