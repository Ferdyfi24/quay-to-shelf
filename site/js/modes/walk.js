// On foot: the terminal and the yards of the warehouses at eye level. The people who do the work stand where they work, tell you what is
// going on and hand you their job. Yellow signs say what a thing is for. An ojek takes you from one place to the next.
import * as THREE from '../vendor/three.js';
import { t } from '../i18n.js';
import { $, esc, icon } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { Gestures, Held } from '../ui/input.js';
import { MiniMap } from '../ui/minimap.js';
import { Talk } from '../ui/talk.js';
import { pick } from '../ui/papers.js';
import { G } from '../gfx/shared.js';
import { Solid } from '../gfx/solid.js';
import { Flow } from '../city/flow.js';
import { theGround, touch, HIT } from '../city/physics.js';
import { footing } from '../city/people.js';
import { look, blink } from '../city/folk.js';
import { BODY, me } from '../city/cast.js';
import { vehicle, poseVehicle, dropVehicle } from '../city/cars.js';
import { truckAt } from '../city/convoy.js';
import { DEPOT, byId } from '../city/map.js';
import { YARD, AISLE } from '../city/port.js';
import { CAST } from '../story.js';
import { LEVELS, dailyLevel } from '../sim/levels.js';
import { count, today } from '../profile.js';
import { smooth, lerp } from '../world/path.js';
import { receiver } from './handover.js';
import { FOLK, SIGNS, STOPS, BANG, RIDE, AREA, PARKED, START } from './places.js';

const EYE = 1.62, GIRTH = .32, WALK = 2.6, RUN = 5.8, SHADE = 1.55, hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), face = (dx, dz) => Math.atan2(-dz, dx), css = (c) => '#' + new THREE.Color(...c).getHexString(), ease = (dt, k) => 1 - Math.exp(-dt * k);
const box = (x, z, ry, l, w, o = 0) => ({ x: x + Math.cos(ry) * o, z: z - Math.sin(ry) * o, c: Math.cos(ry), s: Math.sin(ry), a: l / 2, b: w / 2 });
export class Walk {
  constructor(app, o = {}) { Object.assign(this, { app, o, x: 0, z: 0, y: .02, ry: 0, pt: 0, vx: 0, vz: 0, tn: 0, ph: 0, ba: 0, vk: 0, tk: 0, fall: 0, safe: 0, gone: false, stick: { x: 0, y: 0 }, far: 0 }); this.third = !!app.p.third; }
  async enter() {
    const app = this.app, E = app.engine, v = app.view, C = this.C = await app.town(); if (this.gone) return; await E.mood(this.o.light); if (this.gone) return; C.low = false; G.uLeaf.value.set(.3, .8); C.folk?.faces(); this.ground = theGround(); this.cam = new THREE.PerspectiveCamera(66, 1, .08, 4200); this.cam.rotation.order = 'YXZ'; v.borrow(C.scene, this.cam, () => (G.uWet.value ? { y: 0, hide: C.wetStuff } : E.hi && !app.calm && this.area === 'port' && this.z < -770 ? { y: -1.3, hide: [C.water] } : null));
    const nia = receiver(DEPOT, true), ud = look(BANG.body, 'rider'); this.who = { nia, ojek: { ...BANG, body: ud, top: css(ud.top), helmet: css(ud.extra) } }; this.me = me(app.p.id); this.crew = FOLK.map((f) => ({ ...f, a: f.ry, body: this.who[f.k]?.body || BODY[f.k], name: (this.who[f.k] || CAST[f.k]).name, c0: f.clip, c1: f.clip, mk: 1, hi: 0 }));
    this.held = new Held(document.body); this.kd = (e) => this.key(e); this.mm = (e) => { if (document.pointerLockElement === app.canvas) this.turn(-e.movementX * .0021, -e.movementY * .0019); }; addEventListener('keydown', this.kd); document.addEventListener('mousemove', this.mm); const k = 6.3 / clamp(innerWidth, 560, 1080); this.g = new Gestures(app.canvas, { drag: (dx, dy) => this.turn(dx * k, dy * k * .8), other: (dx, dy) => this.turn(dx * k, dy * k * .8), tap: () => this.tap() });
    this.hud(); this.things(); const f = this.o.from && this.crew.find((q) => q.from === this.o.from); if (f) await this.go(f.at, { x: f.x + Math.cos(f.ry) * 2.6, z: f.z - Math.sin(f.ry) * 2.6, ry: f.ry + Math.PI }); else { const s = START.port, j = this.crew[0]; await this.go('port', innerWidth < innerHeight ? { ...s, ry: face(j.x - s.x, j.z - s.z) + .12 } : s); } if (this.gone) return; this.resize(); this.ready = true;
  }
  // arrive somewhere: the traffic, the labels and the small map come along
  async go(area, { x, z, ry }) {
    const app = this.app, C = this.C; Object.assign(this, { area, x, z, ry, pt: -.02, vx: 0, vz: 0, tn: 0, ba: ry, y: footing(x, z), card: null }); this.flow?.dispose(); this.flow = new Flow(C, app.engine.hi ? 52 : 18, { x, z, radius: app.engine.hi ? 220 : 160, seed: 12 }); C.life.people.solid = (a, b) => this.ground.near(a, b); for (const s of Object.values(STOPS)) if (s.at === area && s.bike) this.flow.cars.push(this.bike(s)); await C.warm(x, z); if (this.gone) return;
    this.solids = []; for (const p of this.trucks) { p.g.visible = p.at === area; if (p.at !== area) continue; const f = p.k.f; this.solids.push(box(p.x, p.z, p.ry, f.len, f.wide)); if (p.type === 'trailer') this.solids.push(box(p.x, p.z, p.ry, 11.6, 2.5, -6.1)); } for (const f of this.crew) if (f.at === area) this.solids.push({ x: f.x, z: f.z, r: .3 }); for (const s of SIGNS) if (s.at === area) this.solids.push({ x: s.x, z: s.z, r: .08 });
    this.labels(); const M = $('#mini'); M.innerHTML = ''; this.mini = new MiniMap(M, { w: 196, h: 166, area: AREA[area], city: true, go: () => {} }).plan(area === 'port' ? [...YARD.flatMap(([a, b, c]) => (c < -770 ? [[a, AISLE[0] + 6, c], [AISLE[1] - 6, b, c]] : [[a, b, c]])).map(([a, b, c]) => [(a + b) / 2, c + 8.8, b - a, 16.4, 0, '#cf9c7c']), ...(C.port?.ships || []).map((q) => [q.x, q.z, q.L, q.B, q.ry, '#3c5675']), ...[112, 158, 232, 282].map((q) => [q, -812, 17, 34, 0, 'rgba(206,60,31,.55)'])] : [byId[area]].map((o) => [o.x - Math.sin(o.ry) * o.yard / 2, o.z - Math.cos(o.ry) * o.yard / 2, o.w, o.d - o.yard, o.ry, '#cf9c7c'])); this.counts(); this.shut();
  }
  // an ojek that waits for somebody, standing where the traffic can see it
  bike(s) { const b = s.bike; return { i: -1, home: { park: {} }, ojek: s, id: 1001, kind: 3, tint: 1, x: b.x, z: b.z, ry: b.ry, fx: Math.cos(b.ry), fz: -Math.sin(b.ry), len: 1.95, wid: .72, r: .38, v: 0, top: 0, wait: 0, stuck: 0, lane: 0, jit: 0, e: null, who: this.who.ojek.body }; }
  // the signs, and the trucks that wait in the yard
  things() {
    const C = this.C, k = new Solid(4000); for (const s of SIGNS) { k.at(s.x, s.z, s.ry || 0, .02); k.cyl(.16, .05, 'concrete:#a39e94', 0, 0, 0, .14, 10).cyl(.032, 1.12, 'plate:#8b9396', 0, .04, 0, .032, 8).box(.52, .62, .045, 'paint:#e5a50f', 0, 1.12, 0).box(.56, .03, .06, 'paint:#2a2f32', 0, 1.74, 0); for (const d of [-1, 1]) k.box(.07, .25, .012, 'paint:#1d2427', 0, 1.21, d * .025).box(.08, .08, .012, 'paint:#1d2427', 0, 1.53, d * .025); k.box(.3, .018, .05, 'lamp:#fff3dc', 0, 1.722, 0); } this.posts = k.mesh(C.mat); this.posts.frustumCulled = false; C.scene.add(this.posts);
    this.trucks = PARKED.map((p) => { const g = vehicle(p.type, p.paint, p.box || '#176a78', C.mat, C.signs[0]), q = truckAt(p.type, p); C.scene.add(g); poseVehicle(g, q, 0, false, 0); return { ...p, g, k: q }; });
  }
  hud() {
    const app = this.app; app.hud.innerHTML = `<div id="wk"><div class="hudtop"><div class="card kpis"><div><b id="wn">0</b><span>${t('wk_signs')}</span></div></div><div class="card ctl"><button data-a="ride" aria-label="${t('wk_call')}" title="${t('wk_call')}">${icon('phone')}</button><button data-a="view" aria-label="${t('wk_view')}" title="${t('wk_view')}">${icon('cam')}</button><button data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button></div></div><div id="wt"></div><div class="card" id="mini"></div><button class="ask" id="ask" data-a="ask" hidden><kbd class="nokey">E</kbd><span></span></button><div class="card bd" id="bd" hidden></div><p class="keys nokey" id="ky">${t('wk_keys')}</p><div class="stick touch" id="stk"><i></i></div></div>`;
    app.hud.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; b.blur(); if (a === 'ask') return this.ask(); sfx.tap(); if (a === 'view') this.look3(); else if (a === 'menu') this.pause(); else if (a === 'shut') this.shut(); else if (a === 'ride') this.ojek(null); };
    const s = $('#stk'), i = s.firstChild, mv = (e) => { const r = s.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * .72), y = (e.clientY - r.top - R) / (R * .72); const l = hyp(x, y); if (l > 1) { x /= l; y /= l; } this.stick.x = x; this.stick.y = -y; i.style.transform = `translate(${(x * R * .55).toFixed(1)}px,${(y * R * .55).toFixed(1)}px)`; }, up = () => { this.stick.x = this.stick.y = 0; i.style.transform = ''; }; s.addEventListener('pointerdown', (e) => { e.preventDefault(); s.setPointerCapture?.(e.pointerId); this.on = true; mv(e); }); s.addEventListener('pointermove', (e) => { if (this.on) mv(e); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(n, () => { this.on = false; up(); });
  }

  // ---- looking and doing -------------------------------------------------------------------------------------------------------
  turn(a, b) { if (this.with || this.fall) return; this.ry = wrap(this.ry + a); this.pt = clamp(this.pt + b, -1.35, 1.35); }
  // A click on the view hands the mouse to the head; a second one does what the button says. Esc gives the mouse back.
  tap() { const c = this.app.canvas; if (document.pointerLockElement === c || !matchMedia('(hover:hover) and (pointer:fine)').matches) return this.ask(); try { c.requestPointerLock()?.catch?.(() => {}); } catch {} }
  loose() { if (document.pointerLockElement) document.exitPointerLock(); }
  key(e) { if (/INPUT|TEXTAREA/.test(e.target.tagName) || e.repeat || this.app.busy()) return; if (e.code === 'KeyE' || e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); this.ask(); } else if (e.code === 'KeyC') this.look3(); else if (e.code === 'Escape') { if (this.card) this.shut(); else this.pause(); } }
  look3() { this.third = !this.third; this.app.p.third = this.third ? 1 : 0; this.app.save(); sfx.tap(); }
  pause() { this.loose(); this.app.pauseSheet(() => {}); }
  ask() { if (this.with || this.fall || this.app.busy()) return; const q = this.goal; if (this.card && (!q || q.s === this.card)) return this.shut(); if (!q) return; sfx.tap(); if (q.s) this.read(q.s); else if (q.f) this.chat(q.f); else this.ojek(q.o); }
  read(s) { const app = this.app, p = app.p, k = 's_' + s.k, b = $('#bd'); this.card = s; b.innerHTML = `<i>i</i><div><b>${esc(pick(s.n))}</b><p>${esc(pick(s.t))}</p></div><button class="x" data-a="shut" aria-label="${t('close')}">${icon('cross')}</button>`; b.hidden = false; sfx.paper(); if (p.seen[k]) return; p.seen[k] = 1; const n = this.counts(); if (n === SIGNS.length) { app.toast(t('wk_all'), 'good'); app.gain(120, 80); sfx.win(); } else { app.toast(t('wk_got', { n, m: SIGNS.length, x: 6 }), 'good'); app.gain(6, 4); } this.labels(); }
  shut() { this.card = null; const b = $('#bd'); if (b) b.hidden = true; }
  counts() { const n = SIGNS.filter((s) => this.app.p.seen['s_' + s.k]).length, e = $('#wn'); if (e) e.textContent = `${n}/${SIGNS.length}`; return n; }
  async talkTo(at, lines) { const app = this.app; this.loose(); this.shut(); app.hud.classList.add('off'); this.with = at; this.say = ''; const T = this.talk = app.words = new Talk(app, { on: (l) => { this.say = l.who === 'you' ? 'you' : 'they'; } }), ok = await T.run(lines); if (this.gone) return -1; T.close(); app.hud.classList.remove('off'); app.words = null; this.talk = this.with = null; return ok ? T.chose : -1; }
  // whoever has a job to give away
  async chat(f) {
    const app = this.app, n = await this.talkTo(f, [{ who: this.who[f.k] || f.k, say: f.say, pick: [{ say: f.yes }, { say: ['Not now', 'Nanti dulu'] }] }]); if (this.gone || n !== 0) return; count(app.p, { met: 1 }); app.save(); const [m, o] = f.job, level = (LEVELS.find((l) => !app.p.stars[l.id]) || dailyLevel(today())).id; await app.dip(true, 320); try { await app.play(m, o === 'level' ? { level } : { ...o }); } finally { app.dip(false, 420); }
  }
  // the ojek that stands there, or one that comes when you call
  async ojek(b) {
    if (this.with || this.app.busy()) return; const L = Object.values(STOPS).filter((s) => s.at !== this.area || hyp(s.x - this.x, s.z - this.z) > 40), n = await this.talkTo(b ? { ...b, head: 1.5 } : {}, [{ who: this.who.ojek, via: b ? undefined : 'phone', say: b ? RIDE.say : RIDE.call, pick: [...L.map((s) => ({ say: s.name })), { say: RIDE.no }] }]), s = L[n]; if (this.gone || !s) return;
    const app = this.app; await app.dip(true, 320); if (this.gone) return app.dip(false); ears.horn('bike', this.x, 1, this.z, .5); await this.go(s.at, s); app.dip(false, 520);
  }

  // ---- walking -----------------------------------------------------------------------------------------------------------------
  move(dt) {
    const c = this.held.c, s = this.stick, W = this.with, off = this.app.busy() || W || this.fall; let x = 0, y = 0, tn = 0; if (!off) { x = (c.KeyD ? 1 : 0) - (c.KeyA ? 1 : 0) + s.x; y = (c.KeyW || c.ArrowUp ? 1 : 0) - (c.KeyS || c.ArrowDown ? 1 : 0) + s.y; tn = (c.ArrowLeft ? 1 : 0) - (c.ArrowRight ? 1 : 0); } this.tn += (tn * 2.1 - this.tn) * ease(dt, 11); this.ry = wrap(this.ry + this.tn * dt);
    const l = hyp(x, y), run = this.run = !off && l > .1 && y > -.3 && !!(c.ShiftLeft || c.ShiftRight || hyp(s.x, s.y) > .96), v = l ? (run ? RUN : WALK) * Math.min(1, l) / l : 0, fx = Math.cos(this.ry), fz = -Math.sin(this.ry); let wx = (fx * y - fz * x) * v, wz = (fz * y + fx * x) * v;
    if (W && W.x !== undefined) { const dx = W.x - this.x, dz = W.z - this.z, d = hyp(dx, dz) || 1, go = clamp((d - 1.7) * 2.6, -1.5, 1.5); if (Math.abs(d - 1.7) > .12) { wx = dx / d * go; wz = dz / d * go; } this.ry = wrap(this.ry + wrap(face(dx, dz) - this.ry) * ease(dt, 5)); this.pt += (Math.atan2((W.head || 1.5) - (innerWidth < 620 ? .3 : .12) - EYE, d) - this.pt) * ease(dt, 5); }
    if (!this.fall) { const k = ease(dt, l || W ? 9 : 12); this.vx += (wx - this.vx) * k; this.vz += (wz - this.vz) * k; } else { const k = Math.exp(-dt * 3.4); this.vx *= k; this.vz *= k; } const px = this.x, pz = this.z, n = Math.max(1, Math.ceil(hyp(this.vx, this.vz) * dt / .14)); for (let i = 0; i < n; i++) this.shift(this.vx * dt / n, this.vz * dt / n); this.cars(); const d = hyp(this.x - px, this.z - pz); this.sp = d / Math.max(dt, .001); this.far += d; this.y += (footing(this.x, this.z) - this.y) * ease(dt, 12);
    if (this.sp > .25 && !this.fall) { const was = Math.floor(this.ph * 2); this.ph += d / (run ? 2.5 : 1.5); if (Math.floor(this.ph * 2) !== was) sfx.step(run ? 1.25 : .8); this.ba += wrap(face(this.x - px, this.z - pz) - this.ba) * ease(dt, 10); } else if (W) this.ba += wrap(this.ry - this.ba) * ease(dt, 6);
  }
  push() { this.x += HIT.x * HIT.pen; this.z += HIT.z * HIT.pen; }
  shift(dx, dz) {
    const ox = this.x, oz = this.z, g = this.ground; this.x += dx; this.z += dz; for (let q = 0; q < 3; q++) { let any = false; for (const o of g.near(this.x, this.z)) if (touch(o, this.x, this.z, GIRTH)) { this.push(); any = true; } for (const o of this.solids) if (touch(o, this.x, this.z, GIRTH)) { this.push(); any = true; } if (!any) break; }
    if (g.stop(this.x, this.z)) { if (!g.stop(this.x, oz)) this.z = oz; else if (!g.stop(ox, this.z)) this.x = ox; else { this.x = ox; this.z = oz; } }
  }
  // what drives about: it brakes for you, unless you run right in front of it
  cars() {
    for (const o of this.C.rolling.solids(this.x, this.z, [...this.flow.cars])) { if (o.off || Math.abs(o.x - this.x) > 15 || Math.abs(o.z - this.z) > 15) continue; for (const q of o.pts ? o.pts.map(([a, b]) => ({ x: o.x + a, z: o.z + b, r: o.r })) : [box(o.x, o.z, o.ry, o.len, o.wid)]) if (touch(q, this.x, this.z, GIRTH)) { this.push(); if (Math.abs(o.v) > 2.2) this.hit(o); } }
    for (const p of this.C.life.people.A || []) { if (p.me) continue; const dx = this.x - p.x, dz = this.z - p.z, d = hyp(dx, dz); if (d < .56 && d > .01) { this.x += dx / d * (.56 - d) * .6; this.z += dz / d * (.56 - d) * .6; } }
  }
  hit(o) { if (this.fall || this.now < this.safe) return; const v = Math.min(8, Math.abs(o.v)); this.fall = .001; this.shut(); this.vx = o.fx * v * .75; this.vz = o.fz * v * .75; sfx.thud(.9); sfx.skid(.5, .5); if (!o.pts) { o.v *= .2; o.wait = 3.5; ears.horn('car', o.x, 1, o.z, .6); } this.app.toast(t('wk_hit'), 'bad'); }

  // ---- every frame -------------------------------------------------------------------------------------------------------------
  frame(dt, now) {
    if (!this.ready) return; const C = this.C, v = this.app.view, c = this.cam; this.now = now; if (this.fall) { this.fall += dt; if (this.fall > 2.7) { this.fall = 0; this.safe = now + 2; } } this.move(dt); const fx = Math.cos(this.ba), fz = -Math.sin(this.ba), L = C.life.people.more ??= []; L.push({ x: this.x, z: this.z, fx, fz, go: this.sp || 0, v: 0, len: .7, wid: .9, me: true });
    this.flow.step(dt, [], this.x, this.z); this.eye(dt, now); this.flow.draw(c.position.x, c.position.z); this.people(dt, now); C.update(this.x + Math.cos(this.ry) * 12, this.z - Math.sin(this.ry) * 12, c.position); C.flush(); v.render(now); ears.begin(c); ears.street(C, this.flow.cars, this.app.day.ear(), now); ears.end(now); this.reach(); this.tags(); if (now - (this.lastMap || 0) > .09) { this.lastMap = now; this.map(); } if (this.far > 26 && !this.kept) { this.kept = 1; $('#ky')?.classList.add('gone'); } if (this.card && hyp(this.card.x - this.x, this.card.z - this.z) > 5.5) this.shut();
  }
  people(dt, now) {
    const K = this.C.folk; if (!K) return; for (const f of this.crew) {
      if (f.at !== this.area) continue; const d = hyp(f.x - this.x, f.z - this.z), on = this.with?.id === f.id, near = d < 5.5 || on; if (d > 130) continue; if (d < 11 && !f.met) { f.met = 1; f.hi = 2; } else if (d > 40) f.met = 0; f.hi = Math.max(0, f.hi - dt); f.a += wrap((near || f.hi ? face(this.x - f.x, this.z - f.z) : f.ry) - f.a) * ease(dt, 4.5); const clip = on ? (this.say === 'they' ? 'talk' : 'idle') : f.hi ? 'wave' : near ? 'idle' : f.clip; if (clip !== f.c1) { f.c0 = f.c1; f.c1 = clip; f.mk = 0; } f.mk = Math.min(1, f.mk + dt / .35);
      K.put(f.body, f.x, footing(f.x, f.z), f.z, f.a, f.c0, now * .24 + f.x, { to: f.c1, k: smooth(f.mk), face: [on && this.say === 'they' ? this.talk?.jaw() || 0 : 0, blink(now, f.body.seed)] }); }
    if (this.vk > .35) { const F = this.fall, s = this.sp || 0; if (F) K.put(this.me, this.x, this.y, this.z, this.ba, F < 1.7 ? 'scare' : 'sit', now, F < 1.7 ? { to: 'sit', k: smooth(F / .45) } : { to: 'idle', k: smooth((F - 1.7) / .9) }); else K.put(this.me, this.x, this.y, this.z, this.ba, s > 3.6 ? 'run' : s > .25 ? 'walk' : 'idle', s > .25 ? this.ph : now * .2, { face: [0, blink(now, this.me.seed)] }); }
  }
  // Through your own eyes, or from just behind you. Somebody you talk to gets closer.
  eye(dt, now) {
    const c = this.cam, W = this.with && this.with.x !== undefined, E = this.app.engine; this.tk = clamp(this.tk + (W ? dt / .7 : -dt / .5), 0, 1); this.vk = clamp(this.vk + (this.third && !W ? dt : -dt) / .4, 0, 1); const u = smooth(this.tk), q = smooth(this.vk), g = Math.min(1, (this.sp || 0) / WALK) * (1 - u), F = this.fall, f = F ? (F < 1.6 ? smooth(F / .35) : 1 - smooth((F - 1.6) / 1)) : 0, fx = Math.cos(this.ry), fz = -Math.sin(this.ry), y = this.y + lerp(EYE, .55, f) + Math.sin(this.ph * 12.566) * (this.run ? .042 : .024) * g * (1 - q);
    c.position.set(this.x, y, this.z); if (q) { const cp = Math.cos(this.pt), sp = Math.sin(this.pt), side = .42, D = this.room(fx, fz, cp, 3.3); (this.v3 ??= new THREE.Vector3()).set(this.x - fx * cp * D - fz * side, Math.max(.35, this.y + 1.55 - sp * D + .22), this.z - fz * cp * D + fx * side); c.position.lerp(this.v3, q); }
    c.rotation.set(this.pt + f * .3 * (1 - q), this.ry - Math.PI / 2, Math.sin(this.ph * 6.283) * .0042 * g * (1 - q) + f * .45 * (1 - q), 'YXZ'); const tall = c.aspect < .8, fov = lerp(tall ? 76 : 64, tall ? 44 : 34, u) + (this.run ? 3 : 0) * g; c.fov += (fov - c.fov) * ease(dt, 9); c.updateProjectionMatrix(); c.updateMatrixWorld(); const M = E.weather.M; if (M?.exp) { const lit = G.uLamp.value; E.stage.r.toneMappingExposure = M.exp * (1 + lit * lerp(.3, .6, u)); this.C.scene.environmentIntensity = M.sky * SHADE; const cp = Math.cos(this.pt); G.uHead.value.set(this.x + fx * .3, this.y + 1.7, this.z + fz * .3, lit > .3 && !u ? 1.25 * lit : 0); G.uHeadDir.value.set(fx * cp, Math.sin(this.pt) - .1, fz * cp).normalize(); }
  }
  // how far the camera can go back before something is in the way
  room(fx, fz, cp, D) { for (let d = .5; d < D; d += .2) { const x = this.x - fx * cp * d - fz * .42 * Math.min(1, d), z = this.z - fz * cp * d + fx * .42 * Math.min(1, d); if (this.ground.near(x, z).some((o) => touch(o, x, z, .2)) || this.solids.some((o) => (o.r === undefined || o.r > .1) && touch(o, x, z, .2))) { this.back = Math.min(this.back ?? D, d - .2); return Math.max(.35, d - .25); } } this.back = Math.min(D, (this.back ?? D) + .05); return this.back; }

  // ---- what is close, and where the rest is ------------------------------------------------------------------------------------
  reach() {
    let best = null, low = 9; const fx = Math.cos(this.ry), fz = -Math.sin(this.ry), at = (o, r, q, text) => { const dx = o.x - this.x, dz = o.z - this.z, d = hyp(dx, dz), c = d < .9 ? 1 : (dx * fx + dz * fz) / d; if (d > r || c < .45) return; const k = d + (1 - c) * 3; if (k < low) { low = k; best = { ...q, text }; } }; if (!this.with && !this.fall && !this.app.busy()) { for (const f of this.crew) if (f.at === this.area) at(f, 3.6, { f }, t('wk_talk', { n: f.name })); for (const s of SIGNS) if (s.at === this.area) at(s, 2.9, { s }, t('wk_read', { n: pick(s.n) })); for (const s of Object.values(STOPS)) if (s.at === this.area && s.bike) at(s.bike, 3.4, { o: s.bike }, t('wk_ride')); }
    if (best?.s && best.s === this.card) best.text = t('close'); this.goal = best; const b = $('#ask'), x = best?.text || ''; if (b && b.dataset.x !== x) { b.dataset.x = x; b.hidden = !x; if (x) b.lastElementChild.textContent = x; }
  }
  labels() {
    const root = $('#wt'); if (!root) return; root.innerHTML = ''; const p = this.app.p, add = (x, y, z, kind, html, far) => { const e = document.createElement('div'); e.className = 'wt ' + kind; e.innerHTML = `<div>${html}</div>`; root.append(e); return { x, y, z, e, far, kind, d: -1 }; };
    this.marks = [...this.crew.filter((f) => f.at === this.area).map((f) => add(f.x, 2.02, f.z, 'man', `<b>${esc(f.name)}</b><span>${esc(pick(f.tag))}</span><em></em>`, 400)), ...SIGNS.filter((s) => s.at === this.area).map((s) => add(s.x, 1.95, s.z, 'sgn' + (p.seen['s_' + s.k] ? ' old' : ''), 'i', 46)), ...Object.values(STOPS).filter((s) => s.at === this.area && s.bike).map((s) => add(s.bike.x, 2.02, s.bike.z, 'man oj', `<b>Ojek</b><em></em>`, 260))];
  }
  tags() {
    const V = this.v2 ??= new THREE.Vector3(), W = this.app.view.w, H = this.app.view.h, off = !!this.with; for (const m of this.marks || []) { const d = hyp(m.x - this.x, m.z - this.z); let show = !off && d < m.far; if (show) { V.set(m.x, m.y, m.z).project(this.cam); show = V.z < 1 && Math.abs(V.x) < 1.15 && Math.abs(V.y) < 1.1; } if (show !== m.on) { m.on = show; m.e.hidden = !show; } if (!show) continue; const s = m.kind.startsWith('sgn') ? clamp(9 / d, .55, 1) : clamp(14 / d, .74, 1); m.e.style.transform = `translate(${((V.x + 1) / 2 * W).toFixed(1)}px,${((1 - V.y) / 2 * H).toFixed(1)}px) scale(${s.toFixed(2)})`; const n = d < 12 ? 0 : Math.round(d / 5) * 5; if (n !== m.d) { m.d = n; const em = m.e.querySelector('em'); if (em) em.textContent = n ? n + ' m' : ''; } }
  }
  map() { const M = this.mini; if (!M?.c.offsetWidth) return; M.begin(); for (const p of this.trucks) if (p.at === this.area) M.dot(p.x, p.z, 2, '#14252b'); for (const s of SIGNS) if (s.at === this.area) M.dot(s.x, s.z, 2.4, this.app.p.seen['s_' + s.k] ? '#9aa9ac' : '#e5a50f'); for (const s of Object.values(STOPS)) if (s.at === this.area && s.bike) { M.dot(s.bike.x, s.bike.z, 4, '#fff'); M.dot(s.bike.x, s.bike.z, 3, '#1f8f4a'); } for (const f of this.crew) if (f.at === this.area) { M.dot(f.x, f.z, 4.6, '#fff'); M.dot(f.x, f.z, 3.4, '#0f6f7a'); } M.arrow(this.x, this.z, this.ry, '#d63c1f'); }
  resize() { const c = this.cam, v = this.app.view; if (!c) return; c.aspect = v.w / v.h; c.updateProjectionMatrix(); }
  leave() { this.gone = true; G.uLeaf.value.set(3, 5.5); this.app.hud.classList.remove('off'); ears.quiet(); this.loose(); removeEventListener('keydown', this.kd); document.removeEventListener('mousemove', this.mm); this.held?.dispose(); this.g?.dispose(); this.talk?.cut(); const C = this.C; if (this.posts) { C.scene.remove(this.posts); this.posts.geometry.dispose(); for (const p of this.trucks) { C.scene.remove(p.g); dropVehicle(p.g); } } this.flow?.dispose(); const M = this.app.engine.weather.M; if (M?.exp) { this.app.engine.stage.r.toneMappingExposure = M.exp; if (C) C.scene.environmentIntensity = M.sky; } G.uHead.value.w = 0; this.app.hud.innerHTML = ''; this.app.view.borrow(null); }
}
