// How large the picture is drawn, in pixels of the picture to one of the page. One picture may take the graphics chip so many milliseconds;
// the size follows what it really takes, in a few steps, and is remembered for the next visit.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Chips that share their memory with the processor: they get by with fewer samples and smaller shadow maps.
export const shared = (name) => /Intel(?!.*\bArc\b)|Iris|\bUHD\b|HD Graphics|Radeon(\(TM\))? (Vega|Graphics|[5-9]\d0M)|Vega \d|Mali|Adreno|PowerVR|SwiftShader|llvmpipe|Basic Render/i.test(name);
// What the graphics chip calls itself, asked once with a canvas that is thrown away.
let name = null; export function chipName() { if (name !== null) return name; name = ''; try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'); name = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)).replace(/^ANGLE \((.*)\)$/, '$1').replace(/ Direct3D.*| \(0x.*$/, '').slice(0, 60); g.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* no graphics at all: the game says so itself */ } return name; }
export class Pace {
  // goal: what a picture may take. low and top: the smallest and the largest size. at: where to begin
  constructor({ goal, low, top, at = top }) { Object.assign(this, { goal, low, top, k: clamp(at, low, top), t: 0, sum: 0, n: 0, calm: 0, wait: .5, cap: top, hurt: 0 }); }
  // ms: what one picture took, 0 when that is not known. gap: milliseconds since the picture before. Gives the new size, or 0 to stay.
  step(ms, gap) {
    if (gap > 900) return this.rest(.6); this.t += gap / 1000; if (ms) { this.sum += ms; this.n++; } else if (!this.clock) { this.sum += gap; this.n++; } if (this.t < this.wait || this.n < 4) return 0; const avg = this.sum / this.n; return this.clock ? this.measured(avg) : this.guessed(avg);
  }
  rest(s) { this.t = this.sum = this.n = 0; this.wait = s; return 0; }
  to(k, s) { k = clamp(k, this.low, this.top); this.rest(s); if (Math.abs(k / this.k - 1) < .03) return 0; this.calm = 0; return (this.k = k); }
  // the chip has a clock: part of the work does not depend on the size, so one step is rarely enough, and never much too far
  measured(avg) { const r = Math.sqrt(this.goal / avg); if (r < .955) return this.to(this.k * Math.max(.6, r), .9); if (r > 1.13 && this.k < this.top) { if (++this.calm < 2) return this.rest(1.4); return this.to(this.k * Math.min(1.16, 1 + (r - 1) * .7), 2); } this.calm = 0; return this.rest(1.2); }
  // no clock: all there is to see is whether pictures come late. Going up is a try, and a try that hurt is not made again.
  guessed(avg) { const late = avg > this.goal * 1.3; if (late) { if (this.tried) { this.cap = this.k / 1.1; this.tried = 0; } return this.to(this.k * Math.max(.7, Math.sqrt(this.goal * 1.1 / avg)), 1.1); } this.tried = 0; if (this.k * 1.1 <= Math.min(this.cap, this.top) + .001 && ++this.calm >= 4) { this.tried = 1; return this.to(this.k * 1.1, 1.6); } return this.rest(1.2); }
}
