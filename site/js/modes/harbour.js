// Just the view: the real harbour with its cranes at work. You turn the hour with a slider and move the camera.
import { t } from '../i18n.js';
import { $, $$, icon } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { Gestures } from '../ui/input.js';
import { G } from '../gfx/shared.js';
import { hhmm } from '../gfx/sun.js';
import { Orbit, Spin } from '../world/orbit.js';
import { Flow } from '../city/flow.js';

const SKIES = ['dawn', 'morning', 'noon', 'dusk', 'night'], SPOTS = { quay: [196, 18, -830, 150, Math.PI + .55, .2], yard: [200, 6, -715, 190, .5, .5], gate: [212, 6, -628, 74, .35, .16], street: [70, 6, -470, 120, 2.6, .34], city: [70, 10, 40, 330, .3, .42], lake: [-480, 4, -185, 210, 2.2, .3] };
export class Harbour {
  constructor(app) { this.app = app; this.mood = 'dusk'; this.drift = true; this.ownClock = true; }
  async enter() {
    const app = this.app, v = app.view, E = app.engine, C = v.city, q = SPOTS.quay; this.o = new Orbit({ fov: 46, at: { x: q[0], y: q[1], z: q[2], d: q[3] }, az: q[4], el: q[5] }); this.flow = new Flow(C, E.hi ? 52 : 16, { x: 200, z: -590, radius: 230, seed: 9 }); v.borrow(C.scene, this.o.cam, () => (E.hi && !app.calm ? (G.uWet.value ? { y: 0, hide: C.wetStuff } : this.o.at.z < -560 ? { y: -1.3, hide: [C.water] } : null) : null)); this.resize(); this.free = 0; this.spin = new Spin();
    this.g = new Gestures(app.canvas, { down: () => { this.free = 6; this.spin.down(); }, up: () => this.spin.up(), twist: (a) => this.spin.twist(a), drag: (dx, dy) => { this.free = 6; this.spin.drag(dx, dy); }, pan: (dx, dy) => { this.free = 6; const o = this.o, k = o.at.d / v.h, c = Math.cos(o.az), s = Math.sin(o.az); this.go(o.goal.x - dx * k * c - dy * k * s * 1.4, o.goal.z + dx * k * s - dy * k * c * 1.4); }, zoom: (k) => { this.free = 6; const g = this.o.goal; g.d = Math.max(9, Math.min(760, g.d * k)); }, tap: () => { if (this.hidden) { this.hidden = false; $('#hv').hidden = false; } } });
    app.hud.innerHTML = `<div id="hv"><div class="hudtop"><div class="card ctl" style="margin-left:auto"><button data-a="drift" aria-pressed="true" aria-label="${t('w_orbit')}">${icon('reset')}</button><button data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button></div></div><div class="skies card">${`<div>${Object.keys(SPOTS).map((k) => `<button class="btn" data-a="spot" data-v="${k}">${t('p_' + k)}</button>`).join('')}</div><label class="hour"><b id="hh"></b><input type="range" id="hr" min="0" max="1439" step="1" aria-label="${t('w_hour')}"><button class="btn" data-a="run" aria-pressed="true" aria-label="${t('w_run')}" title="${t('w_run')}">${icon('pause')}</button><button class="btn" data-a="mood" data-v="storm">${t('w_storm')}</button></label><div>${SKIES.map((m) => `<button class="btn" data-a="mood" data-v="${m}">${t('w_' + m)}</button>`).join('')}<button class="btn t" data-a="hide">${t('w_hide')}</button></div>`}</div></div>`;
    app.hud.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; sfx.tap(); const a = b.dataset.a, x = b.dataset.v; if (a === 'menu') app.menu(); else if (a === 'drift') { this.drift = !this.drift; b.setAttribute('aria-pressed', this.drift); } else if (a === 'hide') { this.hidden = true; $('#hv').hidden = true; } else if (a === 'spot') { const s = SPOTS[x], o = this.o; Object.assign(o.goal, { x: s[0], y: s[1], z: s[2], d: s[3] }); this.turnTo = [s[4], s[5]]; this.free = 0; this.spot = x; this.mark(); } else if (a === 'run') { const W = E.weather; W.rate = W.rate ? 0 : 1 / 60; b.innerHTML = icon(W.rate ? 'pause' : 'play'); this.mark(); } else if (x === 'storm') { this.rain = !this.rain; E.weather.hold = this.rain ? 1 : 0; if (this.rain) E.weather.make('rain'); this.mark(); } else { this.mood = x; E.mood(x, { rate: E.weather.rate, rain: this.rain ? 1 : 0 }); this.mark(); } }; const hr = $('#hr'); hr.oninput = () => { this.free = 3; this.pick = +hr.value / 60; this.mood = ''; this.mark(); }; this.spot = 'quay'; this.mark(); app.toast(t('w_tip')); await E.mood(this.mood, { rain: 0 });
  }
  go(x, z) { const g = this.o.goal; g.x = Math.max(-640, Math.min(620, x)); g.z = Math.max(-1000, Math.min(980, z)); }
  mark() { for (const b of $$('[data-a=mood],[data-a=spot],[data-a=run]')) b.setAttribute('aria-pressed', b.dataset.a === 'run' ? !!this.app.engine.weather.rate : b.dataset.v === 'storm' ? !!this.rain : b.dataset.v === (b.dataset.a === 'mood' ? this.mood : this.spot)); }
  // The slider moves the hour itself; skies that are not loaded yet follow a moment later.
  hours() { const W = this.app.engine.weather, h = $('#hr'); if (this.pick != null && !this.busy) { const p = this.pick; this.pick = null; this.busy = true; W.at(p, W.hold, true).finally(() => { this.busy = false; }); } if (!h) return; if (document.activeElement !== h || !this.free) h.value = Math.round(W.hour * 60) % 1440; $('#hh').textContent = hhmm(this.pick ?? W.hour); }
  frame(dt, now) {
    if (!this.o) return; this.hours(); const v = this.app.view, C = v.city, o = this.o; this.free = Math.max(0, this.free - dt); this.spin.step(dt); o.az -= this.spin.a; o.el = Math.max(.02, Math.min(1.5, o.el + this.spin.b)); if (this.spin.on) this.free = 6; if (this.turnTo) { const k = 1 - Math.exp(-dt * 2.6), d = Math.atan2(Math.sin(this.turnTo[0] - o.az), Math.cos(this.turnTo[0] - o.az)); o.az += d * k; o.el += (this.turnTo[1] - o.el) * k; if (Math.abs(d) < .01 || this.free) this.turnTo = null; } else if (this.drift && !this.free) o.az += dt * .03;
    o.update(dt); this.flow.step(dt, [], o.at.x, o.at.z + (o.at.z < -640 ? 120 : 0), o.at); const p = o.cam.position; this.flow.draw(p.x, p.z); C.update(o.at.x * .7 + p.x * .3, o.at.z * .7 + p.z * .3, p); C.flush(); v.render(now); ears.begin(o.cam, { focus: o.at, k: .6 }); ears.street(C, this.flow.cars, this.app.day.ear(), now); ears.end(now);
  }
  resize() { this.o?.size(this.app.view.w, this.app.view.h); }
  leave() { this.g?.dispose(); this.flow?.dispose(); this.app.hud.innerHTML = ''; this.app.view.borrow(null); }
}
