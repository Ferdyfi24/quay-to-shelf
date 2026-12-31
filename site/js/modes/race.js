// Same truck, same cargo, same road. Players see each other as they drive, empty seats go to bots.
import * as THREE from '../vendor/three.js';
import { t, num } from '../i18n.js';
import { $, esc, mmss } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { lerp } from '../world/path.js';
import { Solid } from '../gfx/solid.js';
import { vehicle, poseVehicle, dropVehicle, PAINTS } from '../city/cars.js';
import { Truck, autopilot, openRoute } from '../city/physics.js';
import { nearest, lineFor, route } from '../city/net.js';
import { DEPOT, KM } from '../city/map.js';
import { TRACKS, lay } from '../city/tracks.js';
import { Rng } from '../sim/rng.js';
import { join } from '../net/room.js';
import { nick } from '../net/names.js';

const SEATS = 4, FREE = { grip: () => 1, near: () => [] };
const BOTS = ['Raka', 'Wulan', 'Bagas', 'Intan', 'Yoga', 'Laras'], COLORS = ['red', 'teal', 'yellow', 'blue', 'green'];

export class Race {
  constructor(d) { this.d = d; this.app = d.app; this.running = false; this.over = false; this.cars = []; this.cp = 0; this.clock = 0; this.done = []; }
  open() {
    const p = this.app.p; this.left = 15; this.d.state = 'pick'; this.room = join('race', { id: p.id, name: nick(p.name, p.id), v: p.paint }, { full: SEATS, state: (id, s) => { const c = this.cars.find((x) => x.id === id); if (c) c.net = { ...s, at: performance.now() }; }, event: (k, x, from) => { if (k === 'start' && !this.running && !this.go) this.launch(x); else if (k === 'fin') this.finish(from, x.time); }, offline: () => { this.left = Math.min(this.left, 4); }, leave: (id) => { const c = this.cars.find((x) => x.id === id); if (c) c.gone = true; } });
    if (!this.room.online) this.left = 5; const draw = () => { const P = this.room.people(); this.app.sheet(`<div class="lob"><h2>${t('m_race')}</h2><p class="mut">${t(this.room.online ? 'x_open' : this.room.ready ? 'x_fail' : 'x_off')}</p><ul class="rank" style="width:100%;text-align:left">${Array.from({ length: SEATS }, (_, i) => `<li class="${P[i]?.id === p.id ? 'me' : ''}"><b>${i + 1}</b><span>${P[i] ? esc(P[i].name) : t('bot')}</span></li>`).join('')}</ul><h3>${t('x_start', { n: Math.max(0, Math.ceil(this.left)) })}</h3><div class="acts"><button class="btn" data-a="q">${t('menu')}</button><button class="btn p" data-a="s">${t('x_now')}</button></div></div>`, (a) => { if (a === 'q') this.app.menu(); else this.left = 0; }, 'small'); };
    draw(); this.tick = setInterval(() => { this.left--; if (this.left < -3 && !this.room.host()) { this.room.move(); this.left = 12; } if (this.left <= 0 && this.room.host()) { const x = { seed: Math.floor(Math.random() * 1e6), who: this.room.people().slice(0, SEATS).map(({ id, name, v }) => ({ id, name, v })) }; this.room.event('start', x); this.launch(x); } else if (!this.go) draw(); }, 1000);
  }
  close() { openRoute(null); clearInterval(this.tick); clearInterval(this.beat); this.room?.close(); for (const c of this.cars) if (c.mesh) { this.d.city.scene.remove(c.mesh); dropVehicle(c.mesh); } for (const m of [this.gateA, this.gateB]) if (m) { this.d.city.scene.remove(m); m.geometry.dispose(); } }
  launch({ seed, who }) {
    if (!who.some((w) => w.id === this.app.p.id)) { this.room.move(); this.left = 12; return; }                                 // no seat left for us: on to the next room
    clearInterval(this.tick); this.alone = who.length < 2; this.room.set({ busy: true }); const d = this.d, r = new Rng(seed), T = this.track = TRACKS[r.int(0, TRACKS.length - 1)], names = r.shuffle(BOTS); this.go = 3.6; this.app.closeSheet(); d.shared = true; this.app.engine.mood(5.3 + (seed % 130) / 10, { seed });
    // bots get better as you win
    const hard = this.alone ? Math.min(1, (this.app.p.stats.podium || 0) / 6) : .5, list = who.slice(); while (list.length < SEATS) list.push({ id: 'bot' + list.length, name: names[list.length], bot: true, v: COLORS[list.length] });
    const { end, legs, gates, fin, grid, line, total } = lay(T); Object.assign(this, { end, legs, cps: gates, fin, lineAll: line, total });
    openRoute(this.legs);
    // clear the grid of everyday cars
    for (const c of d.flow.cars) if (Math.hypot(c.x - grid(0).x, c.z - grid(0).z) < 46) c.dead = true;
    list.forEach((w, i) => { const p = grid(i); if (w.id === this.app.p.id) { d.type = 'cdd'; d.place('cdd', p); d.fly = 1; this.cars.push({ ...w, me: true, truck: d.truck }); return; } const m = vehicle('cdd', PAINTS[w.v] ? w.v : COLORS[i], null, d.city.mat, d.city.signs[0]); d.city.scene.add(m); const k = new Truck('cdd', p.x, p.z, p.ry); this.cars.push({ ...w, truck: k, mesh: m, line: w.bot ? lineFor(this.legs, p, this.end) : null, st: { s: 0 }, pace: r.range(.53, .67) + hard * .2, prog: 0 }); });
    d.state = 'race'; d.time = 0; d.hud(); this.gates(); d.path(true); const tell = () => { const k = d.truck; this.room.send({ x: +k.x.toFixed(2), z: +k.z.toFixed(2), r: +k.ry.toFixed(3), v: +k.v.toFixed(2), s: +(k.steer || 0).toFixed(2), p: +this.mine().toFixed(1) }); this.beat = setTimeout(tell, this.room.pace()); }; tell();
  }
  trucks() { return this.cars.length ? this.cars.map((c) => c.truck) : [this.d.truck]; }
  // bots are solid for the player; other people are not, because their position arrives a moment late
  solid() { return this.cars.filter((c) => c.bot).map(({ truck: k }) => { const S = k.spots(); return { x: k.x, z: k.z, v: k.v, fx: k.fx, fz: k.fz, r: S[0][2], pts: S.map(([x, z]) => [x - k.x, z - k.z]) }; }); }
  // Alone against bots the race stays close: they ease off when far ahead and push when far behind.
  bot(c, dt) {
    const k = c.truck, d = this.d, near = this.cars.filter((o) => o !== c && !(o.time && !o.bot) && Math.hypot(o.truck.x - k.x, o.truck.z - k.z) < 60).map((o) => o.truck), cars = near.length ? [...d.flow.cars, ...near] : d.flow.cars, me = this.cars.find((o) => o.me), band = this.alone && me && !me.time && !c.time ? Math.max(-.2, Math.min(.12, (me.prog - c.prog) / 300)) : 0, pace = c.pace + band;
    let l = dt; while (l > 0) { const h = Math.min(.04, l); l -= h; k.step(h, autopilot(k, c.line, c.st, h, { pace, bend: Math.min(1, .3 + pace * .75), cars, patience: 3 }), FREE); if (!c.time && this.over_(k) && c.st.s > c.line.length * .7) { this.finish(c.id, this.clock); this.away(c); } }
  }
  over_(k) { const f = this.fin, x = k.x + k.fx * k.len / 2 - f.x, z = k.z + k.fz * k.len / 2 - f.z, a = x * f.dx + z * f.dz; return a > 0 && a < 24 && Math.abs(x * f.dz - z * f.dx) < 18; }
  away(c) { const k = c.truck, n = nearest(k.x, k.z), q = n.e.at(n.s), r = route({ e: n.e, s: n.s }, DEPOT, q.dx * k.fx + q.dz * k.fz > 0 ? 1 : -1); if (r) { c.line = lineFor(r.legs, k, DEPOT); c.st = { s: 0 }; c.pace = .7; } }
  gates() { this.gateA = this.truss(false); this.gateB = this.truss(true); this.move(); }
  truss(fin) { // a lit frame over the road; the last one is chequered
    const k = new Solid(900), W = 15.5, M = 'plate:#b9c0c2'; for (const s of [-1, 1]) { for (const [a, b] of [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]]) k.box(.1, 6.4, .1, M, a, 0, s * W + b); for (let i = 0; i < 7; i++) k.beam([-.4, i * .9, s * W - .4], [.4, i * .9 + .9, s * W + .4], .06, .06, M); k.box(1.8, .3, 1.8, 'paint:#22282b', 0, 0, s * W); } for (const [a, b] of [[-.4, 5.7], [.4, 5.7], [-.4, 6.5], [.4, 6.5]]) k.box(.1, .1, W * 2, M, a, b, 0); for (let i = 0; i < 30; i++) k.beam([-.4, i % 2 ? 5.7 : 6.5, -W + i * W / 15], [-.4, i % 2 ? 6.5 : 5.7, -W + (i + 1) * W / 15], .06, .06, M); for (let i = 0; i < 26; i++) for (const y of [0, 1]) k.box(.06, .5, 1.1, fin ? ((i + y) % 2 ? 'paint:#f2f0e8' : 'paint:#16191b') : (i + y) % 4 < 2 ? 'paint:#f2b01e' : 'paint:#0f5b66', -.5, 5.6 + y * .5, -13.75 + i * 1.1); for (let i = -4; i <= 4; i++) k.box(.3, .2, .5, 'lamp:#ffffff', -.6, 6.8, i * 3.2); const m = k.mesh(this.d.city.mat); m.matrixAutoUpdate = true; this.d.city.scene.add(m); return m;
  }
  move() { // the next checkpoint, and the finish which always stands
    const put = (m, c) => { const q = c.e.at(c.s), l = (c.fin ? this.legs.at(-1) : this.legs.find((g) => g.e === c.e)) || this.legs[0], d = l.to >= l.from ? 1 : -1; m.position.set(q.x, 0, q.z); m.rotation.y = Math.atan2(-q.dz * d, q.dx * d); c.x = q.x; c.z = q.z; }, c = this.cps[this.cp]; this.gateA.visible = !!c && !c.fin; if (this.gateA.visible) put(this.gateA, c); put(this.gateB, this.fin);
  }
  target() { const c = this.cps?.[this.cp]; return c ? (c.goal ??= { gate: c }) : this.end; }
  finalBay() { return this.track && this.over ? this.end.bay : null; }
  mine() { const k = this.d.truck, p = this.lineAll.near(k.x, k.z, Math.max(0, (this.pg || 0) - 30), 130); if (p.d < 34) this.pg = p.s; return this.pg || 0; }
  frame(dt, now) {
    if (!this.track) return; const d = this.d;
    if (this.go > 0) { const a = Math.ceil(this.go); this.go -= dt; const b = Math.ceil(this.go); if (b !== a && b < 4) { $('.big3')?.remove(); if (b > 0) sfx.count(); else { sfx.start(); this.running = true; } const e = document.createElement('div'); e.className = 'big3'; e.textContent = b > 0 ? b : 'GO'; this.app.hud.append(e); if (b <= 0) setTimeout(() => e.remove(), 700); } }
    if (this.running) this.clock += dt;
    for (const c of this.cars) {
      if (c.me) { c.prog = c.time ? this.total + 1 : this.mine(); continue; } const k = c.truck;
      if (c.bot) { if (this.running) this.bot(c, dt); c.prog = c.time ? this.total + 1 - c.time / 1e4 : Math.min(this.total, c.st.s); }
      else if (c.net) { const n = c.net, age = Math.min(.6, (performance.now() - n.at) / 1000), x = n.x + Math.cos(n.r) * n.v * age, z = n.z - Math.sin(n.r) * n.v * age, q = 1 - Math.exp(-dt * 7); if (Math.hypot(k.x - x, k.z - z) > 35) { k.x = x; k.z = z; } k.x = lerp(k.x, x, q); k.z = lerp(k.z, z, q); const e = Math.atan2(Math.sin(n.r - k.ry), Math.cos(n.r - k.ry)); k.ry += e * q; k.v = n.v; k.steer = n.s; c.prog = c.time ? this.total + 1 - c.time / 1e4 : n.p; }
      poseVehicle(c.mesh, k, dt, false, d.app.engine.weather.M.lamp); const q = d.cam.position, x = q.x - k.x, z = q.z - k.z; c.mesh.visible = !(q.y < 5.5 && Math.abs(x * k.fx + z * k.fz) < k.len / 2 + 2 && Math.abs(x * k.fz - z * k.fx) < k.wid / 2 + 1.3);                       // not when the camera would be inside it
    }
    if (this.running && !this.over) {
      const k = d.truck, c = this.cps[this.cp]; if (c && (c.fin ? this.over_(k) : Math.hypot(k.x - c.x, k.z - c.z) < 17)) {
        this.cp++; this.move(); if (c.fin) { const time = this.clock + (100 - k.care) * .05; this.room.event('fin', { time }); this.finish(this.app.p.id, time); d.auto = { s: 0 }; } else { sfx.ok(); this.app.toast(this.cp < this.cps.length - 1 ? t('x_cp', { a: this.cp, b: this.cps.length - 1 }) : t('x_final', { o: this.end.name }), 'good'); } d.path(true);
      }
    } this.hud(now);
  }
  order() { return this.cars.slice().sort((a, b) => (a.time && b.time ? a.time - b.time : a.time ? -1 : b.time ? 1 : b.prog - a.prog)); }
  hud(now) {
    if (now - (this.h || 0) < .2) return; this.h = now; const e = $('#rk'), o = this.order(); if (!e) return; e.innerHTML = `<div class="card stops"><div class="row sp"><b class="disp" style="font-size:30px">${t('x_pos', { a: o.findIndex((c) => c.me) + 1, b: o.length })}</b><b class="disp" style="font-size:24px">${mmss(this.cars.find((c) => c.me)?.time ?? this.clock)}</b></div><ol>${o.map((c, i) => `<li class="${c.me ? 'ok' : ''}"><span>${i + 1}. ${esc(c.me ? t('you') : c.name)}</span><span class="mut">${c.time ? mmss(c.time) : c.gone ? '×' : ''}</span></li>`).join('')}</ol></div>`;
    const n = $('#names'); if (n) n.innerHTML = this.cars.map((c) => { if (c.me) return ''; const k = c.truck, d = Math.hypot(k.x - this.d.truck.x, k.z - this.d.truck.z); if (d > 130) return ''; const p = this.app.view.project(k.x, 4.1, k.z); return p.on ? `<span class="name3" style="left:${p.x}px;top:${p.y}px">${esc(c.name)}</span>` : ''; }).join('');
  }
  dots(dot) { for (const c of this.cars) if (!c.me) dot(c.truck.x, c.truck.z, 7, PAINTS[c.v] || '#0f7580'); const c = this.cps?.[this.cp]; if (this.fin) dot(this.fin.x, this.fin.z, 10, '#16191b'); if (c && !c.fin) dot(c.x, c.z, 10, '#ffc72e'); }
  finish(id, time) {
    const c = this.cars.find((x) => x.id === id); if (!c || c.time) return; c.time = time; if (!c.me) { if (this.shown) this.result(); return; }
    this.over = true; clearInterval(this.beat); sfx.start(); setTimeout(() => { if (this.d.gone) return; const pos = this.pos(); this.app.finished({ races: 1, podium: pos === 1 ? 1 : 0, drops: 1, km: Math.round(this.d.truck.dist * KM * 10) / 10 }, 40 + (SEATS - pos) * 22, 25 + (SEATS - pos) * 18); pos === 1 ? sfx.win() : sfx.ok(); this.shown = true; this.result(); }, 2600);
  }
  pos() { return this.order().findIndex((x) => x.me) + 1; }
  result() {
    const o = this.order(), pos = this.pos(), first = o[0].time, care = Math.round(this.d.truck.care); this.app.sheet(`<h2>${pos === 1 ? t('x_head1') : t('x_head', { n: pos })}</h2>${care < 100 ? `<p class="mut">${t('x_pen', { n: care, s: num((100 - care) * .05, 1) })}</p>` : ''}<ul class="rank">${o.map((c, i) => `<li class="${c.me ? 'me' : ''}"><b>${i + 1}</b><span>${esc(c.me ? t('you') : c.name)}${c.bot ? ` <small style="opacity:.7">${t('bot')}</small>` : ''}</span><span>${c.time ? (i ? t('x_gap', { n: num(c.time - first, 1) }) : mmss(c.time)) : t('x_run')}</span></li>`).join('')}</ul><div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn p" data-a="again">${t('again')}</button></div>`, (a) => { this.shown = false; if (a === 'menu') this.app.menu(); else this.app.play('drive', { race: true }); }, 'small');
  }
}
