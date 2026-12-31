// Draws a synthetic dual-energy X-ray of a loaded 20 ft container.
//
// The same painter feeds three things: the training set, the live model input and the picture
// the player sees. Everything is plain arithmetic on a seeded generator, no Math.sin or Math.exp,
// so a box looks identical on every machine and the server can replay a shift bit for bit.
//
// A plate holds three attenuation maps, one per material family. Scanners tell these apart by
// firing at two energies and colour them: organic orange, mixed green, metal blue.
import { Rng } from '../sim/rng.js';
import { C } from './cargo.js';

export const W = 512, H = 128, COLS = 16, COLW = W / COLS;   // painter units
export const MW = 128, MH = 32;                              // model input
export const X0 = 16, X1 = 496, ROOF = 8, FLOOR = 108;       // inside of the box
const ORG = 0, MIX = 1, MET = 2;

class Plate {
  constructor(scale) {
    this.S = scale; this.w = W * scale; this.h = H * scale;
    this.m = [0, 1, 2].map(() => new Float32Array(this.w * this.h));
    this.cx0 = 0; this.cx1 = W;               // horizontal clip, so a hidden block has a clean edge
  }
  clip(a, b) { this.cx0 = a; this.cx1 = b; return this; }
  rect(k, x0, y0, x1, y1, v) {
    const { S, w, h } = this, m = this.m[k];
    const a = Math.max(0, Math.round(Math.max(x0, this.cx0) * S)), b = Math.min(w, Math.round(Math.min(x1, this.cx1) * S));
    const c = Math.max(0, Math.round(y0 * S)), d = Math.min(h, Math.round(y1 * S));
    for (let y = c; y < d; y++) for (let x = a, i = y * w + a; x < b; x++, i++) m[i] += v;
    return this;
  }
  frame(k, x0, y0, x1, y1, t, v) {
    return this.rect(k, x0, y0, x1, y0 + t, v).rect(k, x0, y1 - t, x1, y1, v).rect(k, x0, y0 + t, x0 + t, y1 - t, v).rect(k, x1 - t, y0 + t, x1, y1 - t, v);
  }
  // Solid of revolution seen from the side: thickness follows the chord, like a real bottle or ball.
  blob(k, cx, cy, rx, ry, v) {
    const { S, w, h } = this, m = this.m[k];
    const a = Math.max(0, Math.floor(Math.max(cx - rx, this.cx0) * S)), b = Math.min(w, Math.ceil(Math.min(cx + rx, this.cx1) * S));
    const c = Math.max(0, Math.floor((cy - ry) * S)), d = Math.min(h, Math.ceil((cy + ry) * S));
    for (let y = c; y < d; y++) {
      const v1 = ((y + .5) / S - cy) / ry, r = 1 - v1 * v1; if (r <= 0) continue;
      for (let x = a, i = y * w + a; x < b; x++, i++) { const u = ((x + .5) / S - cx) / rx, q = r - u * u; if (q > 0) m[i] += v * Math.sqrt(q); }
    }
    return this;
  }
  post(k, cx, y0, y1, r, v) { // upright cylinder
    const { S, w, h } = this, m = this.m[k];
    const a = Math.max(0, Math.floor(Math.max(cx - r, this.cx0) * S)), b = Math.min(w, Math.ceil(Math.min(cx + r, this.cx1) * S));
    const c = Math.max(0, Math.round(y0 * S)), d = Math.min(h, Math.round(y1 * S));
    for (let x = a; x < b; x++) { const u = ((x + .5) / S - cx) / r, q = 1 - u * u; if (q <= 0) continue; const t = v * Math.sqrt(q); for (let y = c, i = c * w + x; y < d; y++, i += w) m[i] += t; }
    return this;
  }
  ring(k, cx, cy, r1, r0, v) {
    const { S, w, h } = this, m = this.m[k];
    const a = Math.max(0, Math.floor(Math.max(cx - r1, this.cx0) * S)), b = Math.min(w, Math.ceil(Math.min(cx + r1, this.cx1) * S));
    const c = Math.max(0, Math.floor((cy - r1) * S)), d = Math.min(h, Math.ceil((cy + r1) * S)), A = r1 * r1, B = r0 * r0;
    for (let y = c; y < d; y++) for (let x = a, i = y * w + a; x < b; x++, i++) { const dx = (x + .5) / S - cx, dy = (y + .5) / S - cy, q = dx * dx + dy * dy; if (q < A && q > B) m[i] += v; }
    return this;
  }
  line(k, x0, y0, x1, y1, t, v) {
    const { S, w, h } = this, m = this.m[k], g = t / 2, dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1;
    const a = Math.max(0, Math.floor(Math.max(Math.min(x0, x1) - g, this.cx0) * S)), b = Math.min(w, Math.ceil(Math.min(Math.max(x0, x1) + g, this.cx1) * S));
    const c = Math.max(0, Math.floor((Math.min(y0, y1) - g) * S)), d = Math.min(h, Math.ceil((Math.max(y0, y1) + g) * S));
    for (let y = c; y < d; y++) for (let x = a, i = y * w + a; x < b; x++, i++) {
      const px = (x + .5) / S - x0, py = (y + .5) / S - y0; let u = (px * dx + py * dy) / L; u = u < 0 ? 0 : u > 1 ? 1 : u;
      const ex = px - u * dx, ey = py - u * dy; if (ex * ex + ey * ey < g * g) m[i] += v;
    }
    return this;
  }
}

// Fill [x0,x1] from the floor up to `top` with cells of cw by ch, drawn by fn(x, y, r).
function stack(r, x0, x1, top, cw, ch, fn, shift = 0) {
  for (let y = FLOOR - ch, row = 0; y >= top - ch * .35; y -= ch, row++)
    for (let x = x0 + (row % 2 ? shift : 0) - (shift ? cw : 0); x < x1 - cw * .3; x += cw) if (x + cw > x0) fn(x, y);
}

const PAINT = {
  [C.empty](p, r, x0, x1) { if (r.chance(.3)) p.rect(ORG, x0, FLOOR - 3, x1, FLOOR, .06); },

  [C.apparel](p, r, x0, x1, top, d) {
    const cw = r.range(31, 38), ch = r.range(20, 25);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * r.range(-6, 0), x1, top, cw, ch, (x, y) => {
      const v = d * r.range(.13, .2);
      p.rect(ORG, x + .6, y + .6, x + cw - .6, y + ch - .4, v).frame(ORG, x + .4, y + .4, x + cw - .4, y + ch - .2, 1, .1 * d);
      for (let i = r.int(2, 4); i--;) { const yy = y + r.range(3, ch - 3); p.rect(ORG, x + 2.5, yy, x + cw - 2.5, yy + 1.1, .07 * d); }
      if (r.chance(.12)) p.rect(MET, x + cw * .4, y + 3, x + cw * .4 + 5, y + 3.8, .25);
    });
  },

  [C.shoes](p, r, x0, x1, top, d) {
    const cw = r.range(21, 25), ch = r.range(11.5, 13.5);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * r.range(-8, 0), x1, top, cw, ch, (x, y) => {
      const f = r.chance(.5);
      p.rect(ORG, x + .5, y + .5, x + cw - .5, y + ch - .3, .07 * d).frame(ORG, x + .4, y + .4, x + cw - .4, y + ch - .2, .8, .09 * d);
      p.rect(MIX, x + 3, y + ch - 3.6, x + cw - 3, y + ch - 1.8, .42 * d);
      p.blob(ORG, x + (f ? cw * .66 : cw * .34), y + ch * .55, cw * .24, ch * .3, .22 * d).blob(ORG, x + cw * .5, y + ch * .66, cw * .36, ch * .18, .12 * d);
    });
  },

  [C.bottles](p, r, x0, x1, top, d) {
    const pw = r.range(6.6, 8), rh = r.range(24, 28);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * pw * .5, x1, top, pw, rh, (x, y) => {
      const cx = x + pw / 2, v = d * r.range(.36, .44);
      p.post(ORG, cx, y + rh * .36, y + rh - 2, pw * .45, v).post(ORG, cx, y + rh * .14, y + rh * .36, pw * .17, v * .8).rect(MIX, cx - 1.3, y + rh * .1, cx + 1.3, y + rh * .16, .3);
    });
    for (let y = FLOOR; y > top; y -= rh * 2) p.rect(ORG, x0, y - 2, x1, y, .3 * d);
  },

  [C.tyres](p, r, x0, x1, top, d) {
    const R = r.range(14, 17), cw = R * 2 + .6, ch = R * 1.82;
    for (let l = 0; l < 2; l++) stack(r, x0 - l * R * r.range(.5, 1), x1, top, cw, ch, (x, y) => {
      const cx = x + R, cy = y + ch - R + 1;
      p.ring(MIX, cx, cy, R, R * .56, .26 * d).ring(MET, cx, cy, R * .93, R * .84, .2 * d).ring(MET, cx, cy, R * .62, R * .55, .3 * d);
    }, R);
  },

  [C.electronics](p, r, x0, x1, top, d) {
    const cw = r.range(40, 50), ch = r.range(29, 35);
    stack(r, x0 + r.range(-8, 0), x1, top, cw, ch, (x, y) => {
      p.frame(ORG, x + .4, y + .4, x + cw - .4, y + ch - .3, 1.2, .14 * d);
      for (let l = 0; l < 2; l++) {
        const o = l * 2.4, a = x + 4 + o, b = x + cw - 6 + o, t = y + 4 + o * .6, e = y + ch - 6 + o * .6;
        p.rect(MET, a, t, b, e, .1 * d).frame(MET, a, t, b, e, 1, .28 * d);
        for (let i = r.int(4, 7); i--;) { const bx = r.range(a + 2, b - 9), by = r.range(t + 2, e - 6); p.rect(r.chance(.6) ? MET : MIX, bx, by, bx + r.range(3, 8), by + r.range(2, 5), .4 * d); }
      }
    });
  },

  [C.motorbikes](p, r, x0, x1, top, d) {
    const cw = r.range(74, 84), ch = r.range(44, 50);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * r.range(-14, 0), x1, top, cw, ch, (x, y) => {
      const b = y + ch - 2, R = 11.5, a = x + 13, c = x + cw - 14, f = b - R;
      for (const wx of [a, c]) p.ring(MIX, wx, f, R, R - 3.4, .34 * d).ring(MET, wx, f, R - 3.6, R - 5, .3 * d).blob(MET, wx, f, 2.6, 2.6, .8 * d);
      p.blob(MET, x + cw * .47, b - 12, 10, 8.5, 1.05 * d).line(MET, a, f, x + cw * .36, b - 28, 2, .5 * d).line(MET, x + cw * .36, b - 28, x + cw * .7, b - 27, 2, .5 * d);
      p.line(MET, c, f, x + cw * .69, b - 34, 2.4, .6 * d).line(MET, x + cw * .69, b - 34, x + cw * .6, b - 38, 1.8, .45 * d).blob(MET, x + cw * .54, b - 28, 9, 4.6, .3 * d).blob(ORG, x + cw * .3, b - 28.5, 11, 3, .3 * d);
      p.frame(MET, x + 1, y + 1, x + cw - 1, y + ch - .5, 1, .12 * d);
    });
  },

  [C.furniture](p, r, x0, x1, top, d) {
    for (let l = 0; l < 2; l++) for (let y = FLOOR; y > top + 14; y -= 47) for (let x = x0 + r.range(-10, 2); x < x1 - 12;) {
      const kind = r.int(0, 2), v = d * r.range(.26, .36), h = r.range(36, 45); let w;
      if (kind === 0) { w = r.range(24, 30); p.line(ORG, x + 3, y - h, x + 4, y - 1, 2.4, v).line(ORG, x + w - 4, y - h * .5, x + w - 3, y - 1, 2.4, v).rect(ORG, x + 3, y - h * .54, x + w - 2, y - h * .45, v * 1.2).rect(ORG, x + 2, y - h, x + 6, y - h * .55, v * .6); }
      else if (kind === 1) { w = r.range(46, 60); p.rect(ORG, x + 1, y - h * .72, x + w - 2, y - h * .72 + 3.4, v * 1.5).line(ORG, x + 5, y - h * .7, x + 4, y - 1, 2.6, v).line(ORG, x + w - 6, y - h * .7, x + w - 5, y - 1, 2.6, v).rect(ORG, x + 6, y - h * .3, x + w - 7, y - h * .3 + 1.6, v * .7); }
      else { w = r.range(30, 38); p.frame(ORG, x + 1, y - h, x + w - 1, y - 1, 2, v).rect(ORG, x + 2, y - h * .66, x + w - 2, y - h * .66 + 1.6, v * .9).rect(ORG, x + 2, y - h * .34, x + w - 2, y - h * .34 + 1.6, v * .9).rect(ORG, x + 2, y - h + 1, x + w - 2, y - 1, .05); }
      if (r.chance(.6)) p.blob(MET, x + w * .5, y - h * .5, 1.1, 1.1, .7);
      x += w + r.range(0, 5);
    }
  },

  [C.frozen](p, r, x0, x1, top, d) {
    const cw = r.range(25, 30), ch = r.range(13, 16);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * r.range(-9, 0), x1, top, cw, ch, (x, y) => {
      p.rect(ORG, x + .7, y + .7, x + cw - .7, y + ch - .5, d * r.range(.34, .42));
      for (let i = 0; i < 2; i++) { const cy = y + ch * (.32 + i * .36), cx = x + cw * r.range(.42, .56); p.blob(ORG, cx, cy, cw * .36, ch * .15, .16 * d).line(MIX, cx - cw * .26, cy, cx + cw * .24, cy, .7, .1 * d); }
    });
  },

  [C.escooters](p, r, x0, x1, top, d) {
    const cw = r.range(52, 60), ch = r.range(15, 18);
    for (let l = 0; l < 2; l++) stack(r, x0 + l * r.range(-16, 0), x1, top, cw, ch, (x, y) => {
      const b = y + ch - 2.4;
      p.frame(ORG, x + .4, y + .4, x + cw - .4, y + ch - .3, .9, .1 * d);
      p.ring(MIX, x + 7.5, b - 4.6, 4.7, 2, .55 * d).ring(MIX, x + cw - 8, b - 4.6, 4.7, 2, .55 * d).rect(MET, x + 12, b - 3.6, x + cw - 13, b - 1.6, .4 * d);
      p.rect(MET, x + cw * .34, b - 7.4, x + cw * .62, b - 3.4, 1 * d).line(MET, x + 8, b - 9.6, x + cw - 9, b - 10.6, 1.9, .42 * d).line(MET, x + cw - 9, b - 10.6, x + cw - 8, b - 5, 1.6, .4 * d).blob(MET, x + cw - 8, b - 4.6, 2, 2, .8 * d);
    });
  },
};

// spec: { seed, main, c0, c1, fill, hidden: {cls, c0, c1, cover} | null, cold, rough }
// c0..c1 are the loaded columns, fill is how high the load goes (0..1), rough is image quality (0 clean, 1 bad day).
// cover is how much of the declared goods is stacked in front of the hidden block (0 none, 1 a full layer).
export function paint(spec, scale = 1) {
  const p = new Plate(scale), r = new Rng(spec.seed), rough = spec.rough || 0;
  const d = 1 + (r.next() - .5) * (.3 + rough * .3);
  const x = (c) => Math.max(X0, Math.min(X1, c * COLW));
  const top = ROOF + (FLOOR - ROOF) * (1 - spec.fill);
  const h = spec.hidden;
  const parts = h ? [[spec.main, spec.c0, h.c0], [h.cls, h.c0, h.c1], [spec.main, h.c1, spec.c1]] : [[spec.main, spec.c0, spec.c1]];
  for (const [cls, a, b] of parts) {
    if (b <= a) continue;
    const xa = x(a), xb = x(b);
    p.clip(xa, xb); PAINT[cls](p, r, xa, xb, top, h && cls === h.cls && a === h.c0 ? d * (1 - h.cover * .3) : d);
    if (h && a === h.c0 && b === h.c1 && h.cover) PAINT[spec.main](p, r, xa, xb, top, d * h.cover);
  }
  p.clip(0, W);
  // The box itself: posts, roof, floor beams, corrugated walls, doors on the right, chassis below.
  p.rect(MET, 8, 3, 504, 6, .55).rect(MET, 8, FLOOR, 504, FLOOR + 3, .6).rect(MET, 8, 3, 14, FLOOR + 3, .9).rect(MET, 498, 3, 504, FLOOR + 3, .9);
  for (let i = 0; i < 40; i++) p.rect(MET, 16 + i * 12, 6, 22 + i * 12, FLOOR, .025);
  for (let i = 0; i < 20; i++) p.rect(MET, 20 + i * 24, FLOOR + 3, 23 + i * 24, FLOOR + 7, .4);
  p.rect(MET, 490, 12, 492, FLOOR - 4, .3).rect(MET, 494, 12, 496, FLOOR - 4, .3);
  p.rect(MET, 0, FLOOR + 7, W, FLOOR + 10, .55);
  for (const wx of [60, 90, 400, 430, 460]) p.ring(MIX, wx, 126, 13, 7, .5).blob(MET, wx, 126, 7, 7, .6);
  if (spec.cold) { p.rect(MET, 16, 14, 26, 70, .5).blob(MET, 21, 34, 4.6, 9, .9).rect(MET, 16, 78, 26, 100, .7); }
  p.rough = rough; p.noise = new Rng(spec.seed ^ 0x5bd1e995);
  return p;
}

// Two channels the size the model expects: how much is blocked, and how metallic it is.
export function modelInput(p) {
  const k = p.w / MW, out = new Float32Array(MW * MH * 2), n = p.noise, q = 1 / (k * k), amp = .02 + p.rough * .05;
  const streak = new Float32Array(MW); let drift = 0;
  for (let x = 0; x < MW; x++) { drift = drift * .7 + (n.next() - .5) * amp * 1.4; streak[x] = drift; }
  for (let y = 0; y < MH; y++) for (let x = 0; x < MW; x++) {
    let o = 0, g = 0, m = 0;
    for (let b = 0; b < k; b++) for (let a = 0, i = (y * k + b) * p.w + x * k; a < k; a++, i++) { o += p.m[0][i]; g += p.m[1][i]; m += p.m[2][i]; }
    o *= q; g *= q; m *= q;
    const s = o + g + m, a = s / (s + .8);                              // squashes like film, no exp needed
    out[(y * MW + x) * 2] = Math.max(0, a + streak[x] + (n.next() + n.next() - 1) * amp);
    out[(y * MW + x) * 2 + 1] = s > .02 ? (m + g * .5) / s * Math.min(1, s * 4) : 0;
  }
  return out;
}

// Scanner colours for the screen. White is empty air, darker is denser.
export function toRGBA(p, data) {
  const N = p.w * p.h, [o, g, m] = p.m, n = new Rng(p.noise.s ^ 0x9e3779b9), amp = 9 + p.rough * 26;
  const streak = new Float32Array(p.w); let drift = 0;
  for (let x = 0; x < p.w; x++) { drift = drift * .8 + (n.next() - .5) * amp * .55; streak[x] = drift; }
  for (let i = 0; i < N; i++) {
    const s = o[i] + g[i] + m[i], t = .62 / (s + .62), w = s > .0001 ? 1 / s : 0, a = o[i] * w, b = g[i] * w, c = m[i] * w;
    const e = streak[i % p.w] + (n.next() - .5) * amp;
    // full-density colour of each family, blended by share, then lifted towards white by transmission
    const R = a * 214 + b * 34 + c * 18, G = a * 92 + b * 128 + c * 58, B = a * 8 + b * 72 + c * 148;
    const u = 1 - t, k = u * (1.55 - .75 * u);
    data[i * 4] = 250 - (250 - R * (1 - u * .35)) * k + e; data[i * 4 + 1] = 251 - (251 - G * (1 - u * .35)) * k + e; data[i * 4 + 2] = 248 - (248 - B * (1 - u * .35)) * k + e; data[i * 4 + 3] = 255;
  }
  return data;
}

// A random load. Used by the training set and by the shifts, so the model meets the kind of box it was trained on.
export function randomLoad(r, { main, hidden = null, rough = [0, .6], cover = [.1, .6] }) {
  const c0 = r.int(0, 1), c1 = r.chance(.6) ? 16 : r.int(12, 15), spec = { seed: r.int(1, 2147483646), main, c0, c1, fill: r.range(.62, .98), hidden: null, cold: main === C.frozen, rough: r.range(rough[0], rough[1]) };
  if (hidden != null) { const w = r.int(2, 5), a = r.int(c0 + 1, c1 - w - 1); spec.hidden = { cls: hidden, c0: a, c1: a + w, cover: r.range(cover[0], cover[1]) }; }
  return spec;
}

// The class of every column, for training and for scoring.
export function labels(spec) {
  const out = new Uint8Array(COLS);
  for (let c = 0; c < COLS; c++) out[c] = c >= spec.c0 && c < spec.c1 ? (spec.hidden && c >= spec.hidden.c0 && c < spec.hidden.c1 ? spec.hidden.cls : spec.main) : 0;
  return out;
}
