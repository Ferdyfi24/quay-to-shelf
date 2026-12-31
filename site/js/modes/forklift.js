// Forklift: pallets come in at the docks and belong in a slot. Forks up for the top level, down for the floor.
import * as THREE from '../vendor/three.js';
import { t } from '../i18n.js';
import { $, icon, mmss } from '../ui/dom.js';
import { sfx, engine } from '../ui/sound.js';
import { Held, Gestures } from '../ui/input.js';
import { hall, loads, forklift, HU } from '../world/hall.js';
import { CARGO_COLORS, lerp, clamp01 } from '../world/palette.js';
import { rackSlot, stageSlot, dockSlot } from '../world/layout.js';
import { Truck } from '../city/physics.js';
import { FLEET } from '../city/map.js';
import { Rng } from '../sim/rng.js';

FLEET.fork = { cls: 0, kg: 1500, m3: 2, top: 6.4, acc: 9, turn: .82, len: 1.5, wide: .78, cost: 0, fixed: 0 };
// racks, packing line, walls: [x0, z0, x1, z1]
const SOLID = [[31.2, 2.7, 48, 4.1], [31.2, 7.9, 48, 9.3], [33.4, 14, 48.6, 15.2], [36, 16.4, 46.2, 17.6], [24, -5, 26.6, 19.6], [26, 18.9, 54.4, 20], [53.6, -5, 55, 20], [24, -6, 54.4, -4.2]];
let room = null;                                                       // the hall is built once
const code = (i) => `${i < 10 ? 'A' : 'B'}-0${(i % 5) + 1}-${Math.floor(i / 5) % 2 ? 2 : 1}`;

export class Forklift {
  constructor(app, { pallets = 6, light, story } = {}) { this.app = app; this.n = pallets; this.light = light || 8; this.inside = true; this.story = story; this.r = new Rng(Math.floor(Math.random() * 1e9)); }
  async enter() {
    const v = this.app.view, E = this.app.engine, C = v.city; room ??= hall(C); const S = this.g = new THREE.Group(); await E.mood(this.light); room.enter(); room.root.add(S); this.cam = new THREE.PerspectiveCamera(56, 1, .1, 400); room.root.add(this.cam); v.borrow(room.scene, this.cam); this.fork = forklift(C.mat); this.pal = loads(C.mat, 40); this.pal.geometry.scale(1 / HU, 1 / HU, 1 / HU); S.add(this.fork, this.pal);
    const mk = (c, o) => { const m = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.12, 1.06), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false })); m.renderOrder = 5; S.add(m); return m; }; this.haloA = mk('#ffb21a', .42); this.haloB = mk('#35c274', .5); this.close = true;
    this.t = new Truck('fork', 38, 0, -Math.PI / 2); this.ground = { grip: () => 1, near: () => SOLID }; this.up = 0; this.lift = 0; this.hold = null; this.done = 0; this.bumps = 0; this.time = 0; this.on = true; this.used = new Set(); this.stock = []; for (const i of this.r.shuffle([...Array(20).keys()]).slice(0, 8)) { this.used.add(i); this.stock.push({ i, c: this.r.int(1, 8) }); }
    this.docks = [0, 1, 2].map(() => null); this.list = []; for (let k = 0; k < this.n; k++) { let i; do i = this.r.int(0, 19); while (this.used.has(i)); this.used.add(i); this.list.push({ to: i, c: this.r.int(1, 8) }); } this.next();
    this.held = new Held(document.body, (k) => { if (k === 'act') { this.up = 1 - this.up; sfx.tap(); } }); this.kd = (e) => { if (e.key === 'Escape') this.pause(); }; addEventListener('keydown', this.kd); this.kc = (e) => { if (e.key === 'c') this.close = !this.close; }; addEventListener('keydown', this.kc); this.ges = new Gestures(this.app.canvas, { zoom: (k) => { this.z = Math.max(.6, Math.min(1.7, (this.z || 1) * k)); } });
    const u = matchMedia('(hover:hover) and (pointer:fine)').matches; this.app.hud.innerHTML = `<div class="hudtop"><div class="card kpis"><div><b id="fl">0</b><span>${t('f_left')}</span></div><div><b id="ft">0:00</b><span>${t('c_time')}</span></div><div><b id="fb">0</b><span>${t('f_bumps')}</span></div><div><b id="fu"></b><span>${t('f_lift')}</span></div></div><div class="card ctl"><button data-a="cam" aria-label="${t('v_cam')}">${icon('cam')}</button><button data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button></div></div><div class="say" id="sy"></div><div class="pad l touch" style="grid-auto-flow:column"><button data-k="left" aria-label="←">${icon('left')}</button><button data-k="right" aria-label="→">${icon('right')}</button></div><div class="pad r touch"><button class="wide" data-k="act" style="height:56px;width:100%">${t('f_lift')}</button><div style="display:grid;grid-auto-flow:column;gap:10px"><button data-k="down" aria-label="↓">${icon('down')}</button><button data-k="up" aria-label="↑">${icon('up')}</button></div></div>`;
    this.app.hud.onclick = (e) => { if (e.target.closest('[data-a=menu]')) this.pause(); else if (e.target.closest('[data-a=cam]')) this.close = !this.close; }; const k = u ? 'f_keys' : 'f_touch'; if (!this.app.p.seen[k]) { this.app.p.seen[k] = 1; this.app.save(); this.app.toast(t(k)); } this.resize(); this.last = 0; this.ready = true;
  }
  leave() { engine(null); if (!this.ready) { this.ready = false; room?.leave(); return; } this.held.dispose(); this.ges.dispose(); removeEventListener('keydown', this.kd); removeEventListener('keydown', this.kc); room.leave(); room.root.remove(this.g, this.cam); this.app.view.borrow(null); this.app.hud.innerHTML = ''; }
  resize() { if (!this.cam) return; this.cam.aspect = this.app.view.w / this.app.view.h; this.phone = this.cam.aspect < .8; this.cam.fov = this.phone ? 70 : 56; this.cam.updateProjectionMatrix(); }
  pause() { if (this.app.busy()) return; this.on = false; this.app.pauseSheet(() => { this.on = true; }); }
  next() { this.job = this.list[this.done]; if (this.job) this.job.at = { x: dockSlot(this.done % 3).x, z: -2.7 }; }
  frame(dt, now) {
    if (!this.ready) return; const T = this.t, v = this.app.view, J = this.job;
    if (this.on) {
      this.time += dt; let left = dt; const io = { gas: this.held.s.up ? 1 : 0, brake: this.held.s.down ? 1 : 0, steer: this.held.x * (T.v < -.2 ? 1 : 1) }; while (left > 0) { const h = Math.min(.02, left); left -= h; T.step(h, io, this.ground); } if (T.crash) { this.bumps++; sfx.crash(); T.crash = 0; } engine(clamp01(Math.abs(T.v) / 6.4) * .5); this.lift = lerp(this.lift, this.up, 1 - Math.exp(-dt * 6));
      const tx = T.x + T.fx * 1.3, tz = T.z + T.fz * 1.3; this.say = '';
      if (J && !this.hold) { const d = Math.hypot(tx - J.at.x, tz - J.at.z), a = (T.fx * (J.at.x - T.x) + T.fz * (J.at.z - T.z)) / Math.max(.1, Math.hypot(J.at.x - T.x, J.at.z - T.z)); this.say = t('f_pick'); if (d < .62 && a > .86) { if (this.lift > .3) this.say = t('f_level0'); else if (Math.abs(T.v) < 3.4) { this.hold = J; T.v *= .3; sfx.clunk(); } } }
      else if (J) { const s = rackSlot(J.to), hi = s.y > 1, d = Math.hypot(tx - s.x, tz - s.z); this.say = t('f_put', { s: code(J.to) }); if (d < 3.4 && hi !== this.up > .5) this.say = t(hi ? 'f_level' : 'f_level0'); if (Math.abs(tx - s.x) < .55 && Math.abs(tz - s.z) < .72 && hi === this.lift > .7 && (hi || this.lift < .3)) { this.stock.push({ i: J.to, c: J.c }); this.hold = null; this.done++; T.v = -1.6; sfx.clunk(); sfx.coin(); this.app.toast(code(J.to), 'good'); this.next(); if (!this.job) this.finish(); } }
    } this.draw(now);
    const c = this.cam, k = 1 - Math.exp(-dt * 4), W = (x, y, z) => new THREE.Vector3(x * HU, y * HU, z * HU); room.light(); room.roof.visible = this.close;
    if (this.close) { const a = T.ry; this.ca = this.ca == null ? a : this.ca + Math.atan2(Math.sin(a - this.ca), Math.cos(a - this.ca)) * (1 - Math.exp(-dt * 3.4)); const far = this.phone ? 4.9 : 4.3; let R = far * (this.z || 1); const dx = -Math.cos(this.ca), dz = Math.sin(this.ca); for (let r = .8; r < R; r += .2) { const x = T.x + dx * r, z = T.z + dz * r; if (SOLID.some((b) => x > b[0] - .25 && x < b[2] + .25 && z > b[1] - .25 && z < b[3] + .25)) { R = Math.max(1.5, r - .25); break; } } this.cr = lerp(this.cr ?? R, R, 1 - Math.exp(-dt * (R < (this.cr ?? R) ? 12 : 2.4))); c.position.set(T.x + dx * this.cr, (this.phone ? 3 : 2.35) + (far - this.cr) * .34, T.z + dz * this.cr); c.lookAt(W(T.x - dx * 2.4, (this.phone ? .5 : 1.05) + this.lift * .7, T.z - dz * 2.4)); }
    else { const D = (this.phone ? 30 : 19) * (this.z || 1); this.cx = lerp(this.cx ?? T.x, T.x + T.fx * 1.4, k); this.cz = lerp(this.cz ?? T.z, T.z + T.fz * 1.4, k); c.position.set(this.cx + D * .12, D * .8, this.cz + D * .6); c.lookAt(W(this.cx, 0, this.cz + (this.phone ? 1.6 : 0))); } v.render(now);
    if (now - this.last > .1 && $('#fl')) { this.last = now; $('#fl').textContent = this.n - this.done; $('#ft').textContent = mmss(this.time); $('#fb').textContent = this.bumps; $('#fu').textContent = t(this.up ? 'f_up' : 'f_down'); $('#sy').textContent = this.say || ''; $('#sy').hidden = !this.say; }
  }
  draw(now) {
    const o = this.o ??= new THREE.Object3D(), cl = this.cl ??= new THREE.Color(), P = this.pal, T = this.t; let n = 0; const put = (x, y, z, c, ry = 0) => { o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.setScalar(1); o.updateMatrix(); P.setMatrixAt(n, o.matrix); P.setColorAt(n++, cl.set(CARGO_COLORS[c])); };
    for (const s of this.stock) { const q = rackSlot(s.i); put(q.x, q.y > 1 ? 1.71 : 0, q.z, s.c, Math.PI / 2); } this.list.forEach((j, i) => { if (i < this.done || j === this.hold) return; if (i < this.done + 3) put(dockSlot(i % 3).x, 0, -2.7, j.c, Math.PI / 2); }); const y = .03 + this.lift * 1.72; if (this.hold) put(T.x + T.fx * 1.3, y, T.z + T.fz * 1.3, this.hold.c, T.ry); for (const i of [1, 4, 6]) { const s = stageSlot(i); put(s.x, 0, s.z, i); }
    P.count = n; P.instanceMatrix.needsUpdate = true; P.instanceColor.needsUpdate = true; this.fork.position.set(T.x - T.fx * .12, 0, T.z - T.fz * .12); this.fork.rotation.y = T.ry; this.fork.userData.mast.position.y = y * HU;
    const J = this.job; this.haloA.visible = !!J && !this.hold; if (J) { this.haloA.position.set(J.at.x, .72, J.at.z); this.haloA.material.opacity = .32 + Math.sin(now * 5) * .14; } this.haloB.visible = !!this.hold; if (this.hold) { const s = rackSlot(J.to); this.haloB.position.set(s.x, s.y + .62, s.z); this.haloB.material.opacity = .4 + Math.sin(now * 5) * .16; }
  }
  finish() {
    this.on = false; engine(null); const r = { placed: this.done, bumps: this.bumps, time: this.time }, pph = Math.round(this.done / this.time * 3600); this.app.finished({ pallets: this.done }, 16 + this.done * 9 + (this.bumps ? 0 : 20), 10 + this.done * 6 + (this.bumps ? 0 : 15)); sfx.win(); const key = 'fork' + this.n, best = this.app.p.best[key], isBest = !best || pph > best; if (isBest) { this.app.p.best[key] = pph; this.app.save(); }
    const show = () => this.app.sheet(`<div class="top"><h2>${t('f_done', { n: this.done })}</h2>${isBest ? `<span class="chip a">${t('r_best')}</span>` : ''}</div><div class="res"><div><b>${mmss(this.time)}</b><span>${t('c_time')}</span></div><div><b>${this.bumps}</b><span>${t('f_bumps')}</span></div><div><b>${pph}</b><span>${t('f_pph')}</span></div></div><div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn p" data-a="again">${t('again')}</button></div>`, (a) => { if (a === 'menu') this.app.menu(); else this.app.play('fork', { pallets: this.n, story: this.story }); }, 'small'); setTimeout(() => (this.story ? this.app.chapterEnd(this.story, r, show) : show()), 900);
  }
}
