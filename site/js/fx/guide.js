// Shows where to go: a bright frame around the thing itself, a trail of dots that runs there, and a label that never leaves the screen.
import * as THREE from '../vendor/three.js';

const clear = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, ...o });
export const GOLD = '#ffc72e', GREEN = '#39d98a', RED = '#ff5a36';
// Twelve bars around a box of w, h, d.
export function frame(w, h, d, t, color) {
  const P = [], I = [], bar = (x, y, z, a, b, c) => { const g = new THREE.BoxGeometry(a, b, c), n = P.length / 3; const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) P.push(p[i] + x, p[i + 1] + y, p[i + 2] + z); for (const i of g.index.array) I.push(i + n); g.dispose(); };
  for (const y of [-1, 1]) for (const z of [-1, 1]) bar(0, y * h / 2, z * d / 2, w + t, t, t); for (const x of [-1, 1]) for (const z of [-1, 1]) bar(x * w / 2, 0, z * d / 2, t, h + t, t); for (const x of [-1, 1]) for (const y of [-1, 1]) bar(x * w / 2, y * h / 2, 0, t, t, d + t);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); const m = new THREE.Mesh(g, clear({ color })); m.renderOrder = 64; m.frustumCulled = false; return m;
}
export function block(w, h, d, color, opacity) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), clear({ color, opacity, depthTest: true })); m.renderOrder = 62; return m; }

// Dots along a line of points, running towards its end.
export class Trail {
  constructor(n = 34, r = .13) { const m = this.m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 8, 6), clear({ color: '#fff', opacity: .95 }), n); m.frustumCulled = false; m.renderOrder = 63; m.count = 0; m.setColorAt(0, new THREE.Color()); this.o = new THREE.Object3D(); this.c = new THREE.Color(); }
  draw(pts, now, color, gap = .8, speed = 2.4) {
    const m = this.m, o = this.o, len = []; let L = 0; for (let i = 1; i < pts.length; i++) { const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); len.push(d); L += d; } if (L < gap) { m.count = 0; return; }
    const max = m.instanceMatrix.count, g = Math.max(gap, L / max); let n = 0, i = 0, at = 0; this.c.set(color); for (let s = (now * speed) % g; s < L && n < max; s += g) { while (i < len.length - 1 && s > at + len[i]) at += len[i++]; const u = len[i] ? (s - at) / len[i] : 0, a = pts[i], b = pts[i + 1], e = Math.min(1, s / (g * 1.2), (L - s) / (g * 1.2)); o.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u); o.scale.setScalar(Math.max(.01, e)); o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n++, this.c); }
    m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
  hide() { this.m.count = 0; }
}

// Labels in the page that sit on a point of the world, and slide along the edge with an arrow when that point is out of view.
export class Tags {
  constructor(root) { this.root = root; this.m = new Map(); }
  // p: { x, y, on } in CSS pixels. pad: the part of the screen that is taken; pad.pic: a picture in the top right corner, from x and down to y.
  put(id, p, html, kind, W, H, pad = { l: 16, r: 16, t: 96, b: 170 }) {
    let e = this.m.get(id); if (!e || !e.el.isConnected) { const el = document.createElement('div'); el.className = 'tag3'; el.innerHTML = '<div></div><i></i>'; this.root.append(el); this.m.set(id, e = { el, box: el.firstChild, tip: el.lastChild }); } e.seen = 1; if (e.html !== html) { e.box.innerHTML = e.html = html; e.w = e.box.offsetWidth; e.h = e.box.offsetHeight; } if (e.kind !== kind) e.el.className = 'tag3 ' + (e.kind = kind);
    const w = (e.w || 120) / 2, x0 = pad.l + w, x1 = W - pad.r - w, y0 = pad.t + Math.max(40, (e.h || 32) + 22), y1 = H - pad.b; let { x, y } = p; if (!p.on) { x = W - x; y = y1; } let cx = Math.max(x0, Math.min(x1, x)), cy = Math.max(y0, Math.min(y1, y)); const P = pad.pic, top = (e.h || 32) + 18; if (P && cx + w > P.x && cy - top < P.y) { const a = P.x - w, b = P.y + top; if (a >= x0 && cx - a < b - cy) cx = a; else cy = Math.min(y1, b); } const out = Math.abs(cx - x) > 6 || Math.abs(cy - y) > 6; e.el.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`; if (out !== e.out) { e.out = out; e.el.classList.toggle('far', out); } if (!out) { e.tip.style.transform = ''; return; }
    // out of reach: the tip sits on whichever edge of the label faces the thing, so it never lies over the words
    const h = (e.h || 32) / 2, dx = x - cx || .01, dy = y - (cy - 18 - h) || .01; if (Math.abs(dx) < w && Math.abs(dy) < h) { e.tip.style.transform = `translate(${Math.max(16 - w, Math.min(w - 16, dx)).toFixed(1)}px,0)`; return; } const kx = w / Math.abs(dx), ky = h / Math.abs(dy), side = kx < ky, ex = side ? Math.sign(dx) * (w - 1) : Math.max(16 - w, Math.min(w - 16, dx * ky)), ey = side ? Math.max(12 - h, Math.min(h - 12, dy * kx)) : Math.sign(dy) * (h - 1); e.tip.style.transform = `translate(${ex.toFixed(1)}px,${(ey - h - 2).toFixed(1)}px) rotate(${(Math.atan2(dy, dx) * 57.3 - 90).toFixed(0)}deg)`;
  }
  sweep() { for (const [k, e] of this.m) { if (!e.seen) { e.el.remove(); this.m.delete(k); } e.seen = 0; } }
  clear() { for (const e of this.m.values()) e.el.remove(); this.m.clear(); }
}
