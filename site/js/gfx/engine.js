// Everything the graphics need, loaded once: tiles, sky, trees, and the city when a mode asks for it.
import * as THREE from '../vendor/three.js';
import { Stage } from './stage.js';
import { Weather } from './sky.js';
import { loadTiles } from './surface.js';
import { Trees } from './trees.js';
import { loadFolk } from '../city/folk.js';
import { G } from './shared.js';

// Phones and weak graphics chips get the light version unless the player says otherwise.
export function guess() {
  const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900; if (phone) return 'lo';
  try { const g = document.createElement('canvas').getContext('webgl2'), e = g.getExtension('WEBGL_debug_renderer_info'), n = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); if (/swiftshader|llvmpipe|software|HD Graphics|Mali|Adreno [1-5]|GMA|GeForce (GT )?[2-9]\d\dM?\b/i.test(n)) return 'lo'; } catch { return 'lo'; }
  return 'hi';
}
export class Engine {
  constructor(canvas, q, soft = null) { this.hi = q !== 'lo'; this.stage = new Stage(canvas, this.hi, soft); this.soft = this.stage.soft; G.lite = !this.hi || this.soft; G.bump = this.hi && this.soft; this.r = this.stage.r; this.dir = this.hi ? 'assets/hi/' : 'assets/lo/'; this.weather = new Weather(this.r, { dir: this.dir, reach: this.hi ? 280 : 110, shadow: this.hi ? Math.min(this.soft ? 2048 : 4096, this.r.capabilities.maxTextureSize) : 1024, sharp: this.hi ? 256 : 64 }); }
  async load(mood, tick = () => {}) {
    let n = 0; const step = () => tick(++n / 9); const [, trees, , folk] = await Promise.all([loadTiles(this.dir, this.hi ? (this.soft ? 6 : 16) : 4, step), Trees.load(this.r, this.hi ? 'assets/leaves.webp' : 'assets/lo/leaves.webp', !this.hi).then((t) => { step(); return t; }), this.mood(mood).then(step), loadFolk(!this.hi).then((f) => { step(); return f; }).catch((e) => { console.warn('people', e); return null; })]); this.trees = trees; this.folk = folk; return this;
  }
  // The city is big, so it is built in slices and kept.
  async city(tick = () => {}) {
    if (this.town) return this.town; const { City } = await import('../city/build.js'), breathe = () => new Promise((r) => setTimeout(r, 0)); try { await document.fonts.load('700 40px "Barlow Condensed"'); } catch {}
    const c = new City({ hi: this.hi, trees: this.trees, folk: this.folk, aniso: this.hi ? (this.soft ? 6 : 16) : 2 }); await c.build(async (p) => { tick(p); await breathe(); }); return this.town = c;
  }
  // The hour to start from, by name or as a number, or nothing to carry on; from there the clock runs, one hour a minute. seed decides the showers.
  async mood(name, { rate = 1 / 60, seed = 1, rain } = {}) { const W = this.weather; W.seed = seed; W.leap = 0; const M = await W.at(name == null ? W.hour : typeof name === 'number' ? name : W.named(name), rain ?? (name === 'storm' ? 1 : null)); W.rate = rate; return M; }
  // scene, camera and what should mirror: { y, hide } for wet streets or calm water
  show(scene, cam, t, mirror) { this.weather.attach(scene); if (this.town?.folk) { cam.updateMatrixWorld(); this.town.folk.eye(cam); } this.stage.leapt = this.stage.jumped(cam); if (!G.lite && mirror) this.stage.mirror(scene, cam, mirror.y, mirror.hide); else G.uMirrorOn.value = 0; this.stage.render(scene, cam, t); }
}
export { THREE };
