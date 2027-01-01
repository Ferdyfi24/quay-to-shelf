// Quay crane, hands on. The box hangs on ropes, so it swings when the trolley changes speed, and it bounces, dents and scrapes
// when it meets something: the stacks, the ship's rail, the beam between the crane's legs, the truck.
import * as THREE from '../vendor/three.js';
import { t, num, getLang } from '../i18n.js';
import { $, icon, mmss, esc } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { Impact, face } from '../fx/impact.js';
import { DentBox } from '../fx/dent.js';
import { frame, block, Trail, Tags, GOLD, GREEN, RED } from '../fx/guide.js';
import { Held, Gestures } from '../ui/input.js';
import { Spin, Slide, slip } from '../world/orbit.js';
import * as G from '../world/gear.js';
import { CraneCab } from '../world/cranecab.js';
import { G as U } from '../gfx/shared.js';
import { rollWheels } from '../gfx/solid.js';
import { BOX_COLORS, DECOR, lerp, smooth, clamp01 } from '../world/palette.js';
import { SHIP, CRANE } from '../world/layout.js';
import { UNIT, PIER } from '../world/view.js';
import { Rng } from '../sim/rng.js';
import { containerNo } from '../sim/levels.js';
import { GOODS, manifest, hoist, hookLine, tender } from '../sim/goods.js';
import { pick } from '../ui/papers.js';
import { Lobby } from '../ui/lobby.js';

const TOP = 10.4, APRON = CRANE.x, DECK = .52, TIER = 1.03, H = Math.PI / 2, ROW = (r) => SHIP.x + (r - 1) * 1.16, BAY = (b) => SHIP.z + (b - 2.5) * CRANE.bay, REACH = [-55.2, -35.6], WIDE = .49, SPREAD = .46, LEAVE = 2.1, MS = UNIT / 4;            // MS: the clock runs fast here, so speeds are shown as they would be on a real crane
const W3 = (x, y, z) => [x * UNIT + PIER.x, y * UNIT + PIER.y, z * UNIT + PIER.z], CODE = ['GD', 'DT', 'HO'], PAY = 1.5;                     // damage codes as in ISO 9897: gouged, dented, holed
const FREE = { up: 1, go: 1 }, REEFER = '#e4e7e5', tons = (kg) => `${num(kg / 1000, 1)} t`, label = (o) => `<small>${esc(pick(GOODS[o.g].n))}, ${tons(o.kg)}</small>${GOODS[o.g].dg ? `<em class="dg">${GOODS[o.g].dg.cls}</em>` : ''}`;
const SEAT = [[2, 3], [0, 1], [4, 5]];                                 // bays each crane works when three players share a ship

export class Crane {
  constructor(app, { boxes = 6, wind = 0, light, story, together = false, code, seat = 0 } = {}) { this.app = app; this.inside = seat; this.code = code; this.n = boxes; this.wind = wind; this.light = light || (wind ? 'storm' : null); this.shared = together; this.story = story; this.together = together; this.seed = Math.floor(Math.random() * 1e9); }
  enter() {
    const v = this.app.view, S = this.g = new THREE.Group(); v.setLight(this.light); this.cam = new THREE.PerspectiveCamera(34, 1, 1, 1700); this.pipCam = new THREE.PerspectiveCamera(46, 1, .2, 60); v.scene.add(this.pipCam); v.borrow(v.scene, this.cam); v.scene.add(S);
    const ship = G.ship('#6d2430'); ship.position.set(SHIP.x, 0, SHIP.z); S.add(ship); this.ship = ship; this.boxes = G.containers(90); this.trucks = G.trucks(8); S.add(this.boxes, this.trucks);
    this.mark = frame(1.03, 1.07, 2.47, .075, GOLD); this.fill = block(1, 1.04, 2.44, GREEN, .22); this.beam = new THREE.Mesh(new THREE.BoxGeometry(.05, 1, .05), new THREE.MeshBasicMaterial({ color: RED, transparent: true, opacity: .75 })); this.foot = block(1, .04, 2.44, RED, .5); this.trail = new Trail(36, .12); S.add(this.mark, this.fill, this.beam, this.foot, this.trail.m); this.bent = new DentBox(v.city.mat, 1 / UNIT); S.add(this.bent.m);
    this.fx = new Impact(this.app, v.city.scene, { amp: 1.3, floor: (x) => { const u = (x - PIER.x) / UNIT; return (u > -41.4 ? .06 : Math.abs(u - SHIP.x) < 4.4 ? SHIP.deck : -.8) * UNIT + PIER.y; } }); this.sus = { y: 0, v: 0 }; this.roll = { a: 0, v: 0 }; this.nud = {}; this.frameJolt = 0; this.log = []; this.look = this.inside || this.app.p.cab ? 1 : 0;
    this.held = new Held(document.body, (k) => { if (k === 'act') this.act(); }); this.kd = (e) => { if (e.key === 'Escape') this.pause(); else if (e.key === 'h') this.honk(); else if (e.key === 'c') this.look3(); }; addEventListener('keydown', this.kd); this.sign = new Tags(document.body); const T = this.turn = new Spin({ lo: -.35, hi: 1.12, near: .3, far: 2.2 }); const A = this.away = new Slide(16); this.ges = new Gestures(this.app.canvas, { down: () => { T.down(); A.down(); }, up: () => { T.up(); A.up(); }, drag: (dx, dy) => T.drag(dx, dy), other: (dx, dy) => { const c = this.cam, k = 2 * this.D * T.z * Math.tan(c.fov * Math.PI / 360) / v.h, e = c.matrixWorld.elements, n = Math.hypot(e[0], e[2]) || 1; A.by(-dx * k * e[0] / n - dy * k * -e[2] / n, -dx * k * e[2] / n - dy * k * e[0] / n); }, twist: (a) => T.twist(a), zoom: (k) => T.zoom(k), dbl: () => { T.reset(); A.reset(); } }); this.seats = []; this.time = 0; this.on = false; this.last = 0; this.stow(); this.resize();
    if (this.together) this.lobby(); else { this.crew([0]); this.go(); }
  }
  // from the shore, or from the operator's seat up on the trolley
  look3() { this.look = 1 - this.look; this.app.p.cab = this.look; this.app.save(); this.turn.reset(); this.away.reset(); sfx.tap(); }
  leave() { ears.quiet(); if (this.cab) { this.app.view.scene.remove(this.cab.g); this.cab.dispose(); this.cab = null; } this.held.dispose(); this.ges.dispose(); this.fx.dispose(); this.sign.clear(); removeEventListener('keydown', this.kd); this.wait?.stop(); this.room?.close(); clearInterval(this.beat); this.app.view.scene.remove(this.g, this.pipCam); this.app.view.borrow(null); this.app.hud.innerHTML = ''; }
  resize() { const a = this.app.view.w / this.app.view.h; this.cam.aspect = a; this.phone = this.app.view.w <= 620; this.half = a < .7 ? 6.6 : 9.6; this.D = Math.max(21, this.half / (Math.tan(this.cam.fov * Math.PI / 360) * a)); this.cam.near = 2; this.cam.updateProjectionMatrix(); }

  // Grey boxes stay on board. The coloured ones on top are yours, in a fixed order.
  stow() {
    const r = new Rng(this.seed); this.cols = []; for (let b = 0; b < 6; b++) { this.cols[b] = []; for (let w = 0; w < 3; w++) { const s = []; for (let k = r.int(0, 1); k >= 0; k--) s.push({ c: r.pick(DECOR) }); this.cols[b][w] = s; } }
    this.plan = SEAT.map((bays, s) => { const M = manifest(new Rng(this.seed + 31 * s + 7), this.n), list = [], here = this.together ? bays : [1, 2, 3, 4]; let last = -1; for (let i = 0; i < this.n; i++) { let b, w, k; do { b = here[Math.floor(i / 2) % here.length]; w = r.int(0, 2); k = b * 3 + w; } while (k === last); last = k; const c = r.pick(BOX_COLORS); list.push({ b, w, ...M[i], c: GOODS[M[i].g].cold === undefined ? c : REEFER, no: containerNo('QTSU', 270000 + (this.seed + (s * 100 + i) * 7919) % 9999) }); } return list; });
    const mine = this.together ? this.plan : [this.plan[0]]; for (const p of mine) for (const o of p.slice().reverse()) this.cols[o.b][o.w].push({ c: o.c, o });      // stacked in reverse, so the first one is on top
  }
  seat(i, who) { const c = G.quayCrane(); this.g.add(c); const s = { i, c, who, tx: APRON - 6, sy: 8, th: 0, om: 0, v: 0, hv: 0, z: BAY(this.plan[i][0].b), k: 0, hold: null, tr: 0, moved: 0, perfect: 0, wait: 0, bot: who?.bot, knocks: {} }; this.seats[i] = s; c.position.set(APRON, 0, s.z); return s; }
  crew(list) { for (const i of list) if (!this.seats[i]) this.seat(i, this.who?.[i]); this.me = this.seats[this.mine ?? list[0]]; for (let i = 0; i < 3; i++) if (!this.together && i) { const c = G.quayCrane(); c.position.set(APRON, 0, 11 + i * 6); this.g.add(c); } }

  hud() {
    const u = matchMedia('(hover:hover) and (pointer:fine)').matches; this.app.hud.innerHTML = `<div class="hudtop"><div class="card kpis"><div><b id="cb">0</b><span>${t('c_boxes')}</span></div><div><b id="ct">0:00</b><span>${t('c_time')}</span></div><div id="cq"><b id="cp">100%</b><span>${t('c_cond')}</span></div>${this.together ? `<div><b id="cm">0</b><span>${t('x_team')}</span></div>` : ''}<div><span>${t('c_sway')}</span><div class="sway" style="margin-top:7px"><i id="sw" style="left:50%"></i></div></div></div><div class="card ctl"><button data-a="cam" aria-label="${t('v_cam')}" title="${t('c_cab')}">${icon('cam')}</button><button data-a="horn" aria-label="${t('v_horn')}">${icon('horn')}</button><button data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button></div></div><div class="pip"></div><div class="say steps" id="sy"><ol>${[1, 2, 3, 4].map((i) => `<li>${t('c_s' + i)}</li>`).join('')}</ol><p></p></div>
      <div class="pad l touch"><div class="cross"><span></span><button data-k="up" aria-label="↑">${icon('up')}</button><span></span><button data-k="left" aria-label="←">${icon('left')}</button><button data-k="down" aria-label="↓">${icon('down')}</button><button data-k="right" aria-label="→">${icon('right')}</button></div></div><div class="pad r touch"><button class="round" data-k="act" id="gb">${t('c_grab')}</button></div><div id="names"></div>`;
    this.app.hud.onclick = (e) => { if (e.target.closest('[data-a=menu]')) this.pause(); else if (e.target.closest('[data-a=horn]')) this.honk(); else if (e.target.closest('[data-a=cam]')) this.look3(); }; const k = u ? 'c_keys' : 'c_touch'; if (!this.app.p.seen[k]) { this.app.p.seen[k] = 1; this.app.save(); this.app.toast(t(k)); }
  }
  go() { this.hud(); this.on = true; this.time = 0; this.hint = null; sfx.start(); }
  pause() { if (this.app.busy()) return; const o = this.on; this.on = this.together ? o : false; this.app.pauseSheet(() => { this.on = o; }); }

  // ---- three cranes, one ship ----------------------------------------------------------------
  lobby() {
    this.who = {}; this.wait = new Lobby(this.app, 'port', { code: this.code, seed: this.seed, launch: (d) => this.launch(d), state: (id, d) => { const s = this.seats.find((x) => x && x.who?.id === id); if (s) s.net = d; } }); this.room = this.wait.room;
  }
  launch(d) {
    this.seed = d.seed; this.app.view.setLight(6 + (d.seed % 120) / 10, { seed: d.seed }); this.stow(); this.who = d.who.slice(0, 3); for (let i = 0; i < 3; i++) this.who[i] ??= { id: 'bot' + i, name: t('bot') + ' ' + (i + 1), bot: true }; this.mine = Math.max(0, this.who.findIndex((w) => w.id === this.app.p.id)); this.crew([0, 1, 2]); this.app.closeSheet(); this.go();
    const tell = () => { const s = this.me; this.room.send({ x: +s.tx.toFixed(2), y: +s.sy.toFixed(2), a: +s.th.toFixed(3), z: +s.z.toFixed(2), h: s.hold ? 1 : 0, m: s.moved, tr: +s.tr.toFixed(2) }); this.beat = setTimeout(tell, this.room.pace()); }; tell();
  }

  // ---- physics -------------------------------------------------------------------------------
  // Everything the load can meet at this bay, seen from the side: middle, half width, height.
  solids(s, bay) {
    const L = [{ k: 'quay', x: -33, hw: 8.4, top: .06 }, { k: 'deck', x: SHIP.x, hw: 4.35, top: SHIP.deck }, { k: 'rail', x: SHIP.x - 4.28, hw: .1, top: 2.2 }, { k: 'rail', x: SHIP.x + 4.28, hw: .1, top: 2.2 }, { k: 'beam', x: APRON - 3.5, hw: .2, top: 4.62 }];
    for (let w = 0; w < 3; w++) { const n = this.cols[bay]?.[w].length; if (n) L.push({ k: 'stack', x: ROW(w), hw: WIDE, top: SHIP.deck + n * TIER, w }); } if (s.tr === 0) L.push({ k: 'truck', x: APRON, hw: .5, top: DECK }); return L;
  }
  under(L, x, hw) { let q = null; for (const o of L) if (Math.abs(x - o.x) < o.hw + hw - .004 && (!q || o.top > q.top)) q = o; return q; }
  floor(x, bay, s) { return this.under(this.solids(s, bay), x, s.hold ? WIDE : SPREAD)?.top ?? -.8; }
  target(s) { return this.plan[s.i][s.k]; }
  step(s, dt, ix, iy) {
    const o = this.target(s); if (!o && !s.hold) return; const zt = BAY((s.hold ? s.hold : o).b); if (Math.abs(s.z - zt) > .02) { s.z += Math.max(-3.4 * dt, Math.min(3.4 * dt, zt - s.z)); } const bay = Math.round((s.z - SHIP.z) / CRANE.bay + 2.5);
    const load = s.hold?.kg ? hoist(s.hold.kg) : FREE, v0 = s.v, hw = s.hold ? WIDE : SPREAD, S = this.solids(s, bay), x0 = s.sx ?? s.tx, low = s.sy - (s.hold ? 1 : 0), L = Math.max(1.4, TOP - s.sy); s.v += Math.max(-11 * dt * load.go, Math.min(11 * dt * load.go, ix * 6.6 * (.5 + load.go / 2) - s.v)); let nx = Math.max(REACH[0], Math.min(REACH[1], s.tx + s.v * dt)); if (nx === REACH[0] || nx === REACH[1]) s.v = 0;
    const a = (s.v - v0) / dt, w = this.wind ? this.wind * (Math.sin(this.time * .8) + .7 * Math.sin(this.time * 2.1 + 1)) * 2.4 : 0; s.om += (-24 / L * Math.sin(s.th) - a / L * .8 * Math.cos(s.th) + w / L - s.om * (s.rest ? 9 : .75)) * dt; s.th = Math.max(-.7, Math.min(.7, s.th + s.om * dt)); let x = nx + L * Math.sin(s.th), rub = null;
    // sideways: the load stops at the wall it meets, gives some of the speed back, and the ropes swing
    for (const q of S) {
      const R = q.hw + hw; if (low > q.top - .05 || Math.abs(x - q.x) >= R) continue; const side = Math.abs(x0 - q.x) >= R - .003 ? Math.sign(x0 - q.x) : q.top - low < .2 ? 0 : Math.sign(x - q.x) || 1; if (!side) continue;
      const vi = Math.max(0, -side * (x - x0) / dt); x = q.x + side * R; s.th = Math.asin(Math.max(-.6, Math.min(.6, (x - nx) / L))); nx = Math.max(REACH[0], Math.min(REACH[1], x - L * Math.sin(s.th))); s.om = ((vi > .7 ? side * vi * .42 : 0) - s.v) / (L * Math.cos(s.th)); rub = q; if (Math.abs(s.th) > .59) s.v = 0; if (vi > .85) this.knock(s, q, vi, side, x);
    }
    s.tx = nx; if (s.tr > 0) s.tr = Math.max(0, s.tr - dt);
    // up and down: the hoist slows down by itself just above whatever is below, as real ones do
    const q = this.under(S, x, hw), min = (q?.top ?? -.8) + (s.hold ? 1 : 0), gap = s.sy - min; let want = iy * (s.hold ? 4.4 * (iy > 0 ? load.up : 1) : 5.4); if (want < 0) want = Math.max(want, -1.3 - Math.max(0, gap) * 3.4); s.hv += Math.max(-24 * dt, Math.min(24 * dt, want - s.hv)); const y = Math.min(9.3, s.sy + s.hv * dt), down = y <= min; if (down && !s.rest) this.touch(s, q, Math.max(0, -s.hv), x); s.sy = down ? min : y; s.rest = down; if (down || y >= 9.3) s.hv = down ? Math.max(0, s.hv) : Math.min(0, s.hv);
    if (s === this.me && (rub && Math.abs(s.hv) > .8 || down && s.hold && Math.abs(x - x0) / dt > .9)) this.grind(s, rub || q, rub ? Math.sign(x - rub.x) : 0, x); s.sx = x; s.bay = bay;
  }
  // ---- when something is hit -----------------------------------------------------------------
  // The box is worse off, the thing it hit moves too, and you are told exactly what happened.
  knock(s, q, vi, side, x, top = false) {
    const id = q.k + (q.w ?? ''), was = s.knocks[id]; s.knocks[id] = this.time; if (s !== this.me || this.time - (was ?? -9) < .4) return; const v = clamp01((vi - .6) / 5.2), sev = vi < 1.6 ? 0 : vi < 3.9 ? 1 : 2, b = s.hold, low = s.sy - (b ? 1 : 0), hw = b ? WIDE : SPREAD, u = this.app.view, z = s.z - .98;
    const cx = top ? Math.max(q.x - q.hw, Math.min(q.x + q.hw, x)) : x - side * hw, cy = top ? q.top : Math.max(low + .06, Math.min(low + (b ? .94 : .12), q.k === 'beam' ? Math.min(low + .9, 4.45) : (low + q.top) / 2)), hurt = !b ? 0 : (top ? 2 + v * 16 : 3 + v * 36) * (b.g ? tender(GOODS[b.g]) : 1), from = b?.cond ?? 100, to = Math.max(0, Math.round(from - hurt)), pay = Math.round((from - to) * PAY);
    const part = !b ? 'hp_sp' : top ? 'hp_b' : side < 0 ? 'hp_l' : 'hp_r', what = t(top ? 'hc_on_' + q.k : 'hc_' + q.k, { p: t(part), n: (q.w ?? 0) + 1 }); if (b) { b.cond = to; b.hits.push({ face: top ? 'base' : 'side', u: .84, v: top ? .5 + (cx - x) : 1 - (cy - low), sev, what, part, lost: from - to }); if (sev || top) this.bent.dent([.98, cy - low, top ? cx - x : -side * WIDE], top ? [0, 1, 0] : [0, 0, side], .7 + v * 1.2, .07 + v * .36); }
    if (q.k === 'stack') { this.nud[s.bay * 3 + q.w] = { x: 0, v: top ? 0 : -side * vi * .5 }; this.roll.v += (top ? 0 : -side) * vi * .006; } else if (q.k === 'rail' || q.k === 'deck') this.roll.v += -side * vi * .008; else if (q.k === 'truck') { this.sus.v -= top ? vi * .5 : .2; } else if (q.k === 'beam') this.frameJolt = 1;
    const hue = q.k === 'stack' ? this.cols[s.bay][q.w].at(-1)?.c : q.k === 'beam' ? '#a92a1b' : q.k === 'truck' ? '#d99a12' : null; this.fx.hit({ at: W3(cx, cy, z), n: top ? [0, 1, -.3] : [side, .3, -.5], v, kind: q.k === 'quay' ? 'stone' : 'metal', color: hue, scar: top ? null : [side, 0, 0], quick: !b && v < .3, say: { sev, title: t('h_s' + sev), code: CODE[sev], what, speed: vi * MS, from: b ? from : null, to, pay, face: b ? (top ? 'base' : 'side') : 'top', u: b ? .84 : .5, v: top ? .5 : b ? 1 - (cy - low) : .5 } });
    q.k === 'quay' ? sfx.stone(v) : q.k === 'beam' ? (sfx.post(v), sfx.steel(v)) : sfx.steel(v); if (b) this.log.push(to); if (v > .1 && u.w > 0) this.close = { t: 2.5, x: cx, y: cy, z, side: side || (cx > x ? -1 : 1) };
  }
  // Meets something from above. On the box it came for, or on the truck, that is how it should be.
  touch(s, q, vy, x) {
    const k = clamp01(vy / 5), me = s === this.me; if (!q) { if (!me) return; const b = s.hold, from = b?.cond, to = b ? Math.max(0, from - 14) : null; if (b) b.cond = to; this.fx.hit({ at: W3(x, -.7, s.z), v: .3, kind: 'water', quick: true, say: { sev: 1, title: t('hc_wet'), code: '', what: t('hc_sea', { p: t(b ? 'hp_b' : 'hp_sp') }), from, to, pay: b ? Math.round((from - to) * PAY) : 0, face: b ? 'base' : 'top', u: .5, v: .5 } }); sfx.splash(.8); return; }
    const o = this.target(s), good = s.hold ? q.k === 'truck' && Math.abs(x - APRON) < .46 : q.k === 'stack' && o && q.w === o.w; if (good) { if (s.hold && s.tr === 0 && me) { this.sus.v -= .5 + vy * .45; this.fx.land(...W3(x, DECK, s.z), 1.3, 2.7, k); this.fx.jolt(.12 + k * .2); } if (me) sfx.setdown(s.hold ? .45 + k * .5 : .15 + k * .3); return; }
    if (vy > .5) this.knock(s, q, 1 + vy * .55, 0, x, true); else if (me) sfx.setdown(.2);
  }
  // Steel along steel.
  grind(s, q, side, x) { if (this.time - (this.ground || -9) < .16) return; this.ground = this.time; const low = s.sy - (s.hold ? 1 : 0), hw = s.hold ? WIDE : SPREAD; this.fx.burst(W3(side ? x - side * hw : x, side ? Math.min(q.top, low + .5) : q.top, s.z - .98), [side, .2, -.4], .06, 'metal'); this.fx.jolt(.05); if (this.time - (this.gs || -9) > .3) { this.gs = this.time; sfx.scrape(.35); } if (s.hold) s.hold.cond = Math.max(0, s.hold.cond - .12); }
  tryAct(s) { // returns a text key when it did not work
    const x = s.sx ?? s.tx; if (!s.hold) { for (let w = 0; w < 3; w++) { const c = this.cols[s.bay][w], top = SHIP.deck + c.length * TIER; if (!c.length || Math.abs(x - ROW(w)) > .34 || s.sy - top > .2) continue; const b = c.at(-1); if (b.o !== this.target(s)) return 'c_wrong'; c.pop(); s.hold = { ...b.o, cond: 100, hits: [] }; if (s === this.me) this.bent.fresh(); return null; } return 'c_miss'; }
    if (Math.abs(x - APRON) > .46 || s.sy - 1 - DECK > .2 || s.tr > 0) return 'c_miss'; const off = Math.abs(x - APRON); s.gone = { c: s.hold.c, z: s.z, off: x - APRON }; (s.done ??= []).push(s.hold); s.hold = null; s.k++; s.moved++; s.tr = LEAVE; const q = off < .12 ? 'c_perfect' : off < .28 ? 'c_good' : 'c_rough'; if (q === 'c_perfect') s.perfect++; s.q = q; return null;
  }
  act() { const s = this.me; if (!this.on || !s) return; const had = !!s.hold, e = this.tryAct(s); if (e) { this.app.toast(t(e)); sfx.tap(); $('#sy')?.classList.remove('no'); void $('#sy')?.offsetWidth; $('#sy')?.classList.add('no'); return; } if (had) { sfx.unlock(); sfx.coin(); setTimeout(() => sfx.psst(.8), 260); this.sus.v += .35; s.hv = 2.2; this.app.toast(t(s.q), s.q === 'c_rough' ? '' : 'good'); if (!this.target(s)) this.finish(); } else { sfx.lock(); this.fx.jolt(.1); const b = s.hold; if (b.g) this.app.toast(`${pick(GOODS[b.g].n)}, ${tons(b.kg)}. ${hookLine(b.g, getLang() === 'id' ? 1 : 0)}`); } }
  warn(k) { if (this.time - (this.wt || -9) < 2.5) return; this.wt = this.time; this.app.toast(t(k)); }
  bot(s, dt) { // unhurried but tidy
    const o = this.target(s); if (!o && !s.hold) return [0, 0]; const goal = s.hold ? APRON : ROW(o.w), dx = goal - s.tx, off = goal - (s.sx ?? s.tx), slack = s.slack = Math.min(1, s.slack || 0), near = Math.abs(off) < .12 + slack * .15 && Math.abs(dx) < .12 && Math.abs(s.om) < .06 + slack * .5, high = s.sy > 7; if (Math.abs(dx) < .12 && !near) s.slack += dt * .09; else if (Math.abs(dx) > .5) s.slack = 0;                    // in the wind it never hangs quite still, so patience runs out and a good moment will do
    if (s.hold ? s.tr > 0 && Math.abs(dx) < 2 : false) return [0, 0]; if (Math.abs(dx) > .9 && !high) return [0, 1]; if (!near) return [Math.max(-.62, Math.min(.62, dx * .9)), Math.abs(dx) < .9 ? 0 : high ? 0 : 1];
    const f = this.floor(s.sx ?? s.tx, s.bay ?? 0, s) + (s.hold ? 1 : 0); if (s.sy - f > .06) return [0, -.8]; if (Math.abs(s.z - BAY((s.hold || o).b)) < .05) this.tryAct(s); return [0, 0];
  }

  frame(real, now) {
    const v = this.app.view, me = this.me, X = this.fx, dt = this.on ? X.time(real) : real; if (this.on) this.time += dt; if (me && this.on) { let left = dt; while (left > 1e-5) { const h = Math.min(.012, left); left -= h; this.step(me, h, -this.held.x, this.held.y); } }
    for (const s of this.seats) if (s && s !== me && this.on) { if (s.bot) { const [x, y] = this.bot(s, dt); for (let i = 0; i < 2; i++) this.step(s, dt / 2, x, y); } else if (s.net) this.follow(s, dt); }
    this.springs(dt); X.step(dt); this.draw(now); const c = this.cam, seat = this.look === 1 && !!me; if (seat) this.sit(c, v, me, real, now); else this.aim(c, v, me, real); if (this.cab) this.cab.g.visible = seat; X.shake(c, now); if (me && $('.pip')) this.pip(v, real, now); if (me && this.on) this.guide(me, now, v); else { this.sign.sweep(); this.trail.hide(); } v.render(now); this.hear(now, real);
    if (this.on && now - this.last > .09) { this.last = now; $('#cb').textContent = this.n - me.moved; $('#ct').textContent = mmss(this.time); const q = me.hold ? me.hold.cond : 100; $('#cp').textContent = Math.round(q) + '%'; $('#cq').className = q < 70 ? 'hot' : ''; if (this.together) $('#cm').textContent = this.seats.reduce((a, s) => a + s.moved, 0); $('#sw').style.left = Math.max(2, Math.min(98, 50 - me.th * 150)) + '%'; const g = $('#gb'); if (g) g.textContent = t(me.hold ? 'c_drop' : 'c_grab'); if (this.together) this.tags(); }
  }
  // Your own trolley and ropes, the trucks that come and go below, the other cranes on the ship.
  hear(now, dt) {
    const v = this.app.view, me = this.me, C = v.city, at = (id, k, x, y, z, s, l) => ears.src(id, k, ...W3(x, y, z), s, l); ears.begin(this.cam, { focus: me ? v.w3(me.sx ?? me.tx, me.sy, me.z) : undefined, k: .35, inside: this.look === 1 }); if (C && v.flow) ears.street(C, v.flow.cars, this.app.day.ear(), now); at('ship', 'ship', SHIP.x, 4, SHIP.z + 17, 0, .4);
    for (const s of this.seats) { if (!s) continue; const moving = Math.abs(s.z - (s.lz ?? s.z)) > .003; s.lz = s.z; if (s === me) ears.motor('crane', this.on ? s.v / 6.6 : 0, this.on ? s.hv / 5 : 0, dt, { back: moving && this.on }); else at('q' + s.i, 'crane', APRON, 10, s.z, (Math.abs(s.v) + Math.abs(s.hv)) * 1.6, .5);
      if (s.tr > 0) { const p = 1 - s.tr / LEAVE; if (p < .66 && s.gone) at('o' + s.i + s.moved, 'tug', APRON, .5, s.gone.z + (p / .66) ** 2 * 27, undefined, 1); if (p > .42) at('i' + s.i + s.moved, 'tug', APRON, .5, s.z - (1 - smooth((p - .42) / .58)) * 25, undefined, .5); } else at('i' + s.i + s.moved, 'tug', APRON, .5, s.z, 0, 0); } ears.end(now);
  }
  honk() { if (this.on && this.me) ears.horn('crane', ...W3(APRON, 9, this.me.z), 1, true); }
  // The things that give a little: truck springs, the ship on the water, stacks that were hit, the crane itself.
  springs(dt) {
    let left = Math.min(dt, .1); while (left > 1e-5) { const h = Math.min(.016, left), S = this.sus, R = this.roll; left -= h; S.v += (-S.y * 210 - S.v * 8) * h; S.y += S.v * h; R.v += (-R.a * 7 - R.v * .7) * h; R.a += R.v * h; for (const [k, n] of Object.entries(this.nud)) { n.v += (-n.x * 260 - n.v * 9) * h; n.x += n.v * h; if (Math.abs(n.x) + Math.abs(n.v) < .002) delete this.nud[k]; } } this.frameJolt *= Math.exp(-dt * 3.4);
  }
  // From the bow, a little above the deck and on the shore side, so the stack, the box and the truck are all in view.
  aim(c, v, me, dt, small = false) {
    const z = me ? me.z : -3, L = [-45.2 - (9.6 - this.half) - 1.4, -42.6 + (9.6 - this.half)], x = me ? me.sx ?? me.tx : -45, goal = me ? (me.hold ? APRON : this.target(me) ? ROW(this.target(me).w) : APRON) : -45, w = this.half < 9 ? Math.max(L[0], Math.min(L[1], (x * 1.5 + goal) / 2.5)) : -44.3; this.cx = this.cx == null || small ? w : lerp(this.cx, w, 1 - Math.exp(-dt * 2.4)); this.cz = this.cz == null || small ? z : lerp(this.cz, z, 1 - Math.exp(-dt * 4)); if (!small && c.near !== 2) { c.near = 2; c.fov = 34; c.updateProjectionMatrix(); } const T = small ? { y: 0, t: 0, z: 1 } : this.turn.step(dt), A = this.away; A.step(dt); if (me && A.idle > 2 && Math.abs(me.v) + Math.abs(me.hv) > .3) A.home(dt); const D = this.D * T.z, y = this.phone ? 3.4 : 4.9, yaw = .14 + T.y, el = .37 + T.t, ce = Math.cos(el);
    c.position.set(this.cx + A.x + D * Math.sin(yaw) * ce, Math.max(.6, y + D * Math.sin(el)), this.cz + A.z - D * Math.cos(yaw) * ce); c.lookAt(v.w3(this.cx + A.x, y - (this.phone ? 1.6 : 0), this.cz + A.z));
  }

  // Up there you look past your own knees at the lid of the box. The small picture shows it from the side instead.
  sit(c, v, s, dt, now) {
    this.cab ??= (() => { const q = new CraneCab(); q.g.scale.setScalar(1 / UNIT); v.scene.add(q.g); return q; })(); const S = this.turn.step(dt), E = this.eye ??= new THREE.Vector3(), hold = s.hold, x = s.sx ?? s.tx, moving = Math.abs(s.v) + Math.abs(s.hv) > .3; if (S.idle > 1.4 && moving) S.home(dt, 1.6); E.set(s.tx + (x - s.tx) * .35, 10, s.z - 1.2); const low = s.sy - (hold ? .5 : 0), want = Math.atan2(lerp(low, this.floor(x, s.bay ?? 2, s), .35) - E.y, 1.34); this.pit = this.pit === undefined ? want : lerp(this.pit, want, 1 - Math.exp(-dt * 4));
    const jolt = this.frameJolt + Math.min(1, Math.abs(s.v) / 9) * .05, M = this.app.engine.weather.M; c.up.set(0, 1, 0); c.position.copy(E); c.position.y += Math.sin(now * 41) * jolt * .008; c.rotation.set(Math.max(-1.56, this.pit + S.t), Math.PI + S.y, 0, 'YXZ'); c.fov = (this.phone ? 76 : 58) * Math.max(.5, Math.min(1.3, S.z)); c.near = .045; c.updateProjectionMatrix();
    this.cab.update(dt, E, -Math.PI / 2, { sx: this.held.x, sy: this.held.y, sway: s.om, jolt, load: hold ? 9 + ((s.k * 37 + hold.b * 11 + hold.w * 53) % 150) / 10 : 0, high: Math.max(0, low - (hold ? .5 : 0)) * UNIT, out: Math.max(0, (APRON - s.tx) * UNIT), wind: 4 + Math.abs(this.wind * (Math.sin(this.time * .8) + .7 * Math.sin(this.time * 2.1 + 1))) * 11, dark: U.uLamp.value > .4 }, M?.exp || 1);
  }

  // ---- where to go next ----------------------------------------------------------------------
  // The highest thing between here and there, so nobody has to find out the hard way.
  way(s, x, goal) { const hw = (s.hold ? WIDE : SPREAD) + .02, a = Math.min(x, goal) - hw, b = Math.max(x, goal) + hw; let q = null; for (const o of this.solids(s, s.bay ?? 2)) if (o.x + o.hw > a && o.x - o.hw < b && (!q || o.top > q.top) && !(o.k === 'truck' && s.hold)) q = o; return q; }
  guide(s, now, v) {
    const o = this.target(s), hold = s.hold, x = s.sx ?? s.tx, low = s.sy - (hold ? 1 : 0), goal = hold ? APRON : o ? ROW(o.w) : APRON, z = s.z, dx = goal - x, far = Math.abs(dx), way = this.way(s, x, goal), top = hold ? DECK : SHIP.deck + (o ? this.cols[o.b][o.w].length : 0) * TIER, close = far < (hold ? .3 : .2), gap = low - top, side = t(dx > 0 ? 'd_left' : 'd_right'), m = Math.max(1, Math.round(far * UNIT)), clear = way && !close ? way.top + .16 : 0; let i, say, key;
    if (!hold) { i = 0; if (!o) return this.trail.hide(); if (!close && low < clear) { say = t('cg_up', { w: t('w_' + way.k) }); key = 'up'; } else if (!close) { say = t('cg_go', { n: m, d: side }); key = dx > 0 ? 'left' : 'right'; } else if (gap > .1) { say = t('cg_low'); key = 'down'; } else { say = t('cg_lock'); key = 'act'; } }
    else if (!close && low < clear) { i = 1; say = t('cg_lift', { w: t('w_' + way.k) }); key = 'up'; } else if (!close) { i = 2; say = t('cg_carry', { n: m, d: side }); key = dx > 0 ? 'left' : 'right'; } else if (s.tr > 0) { i = 3; say = t('cg_wait'); } else if (gap > .1) { i = 3; say = t('cg_set'); key = 'down'; } else { i = 3; say = t('cg_free'); key = 'act'; }
    const hint = i + say + key; if (hint !== this.hint) { this.hint = hint; const e = $('#sy'); if (e) { e.querySelectorAll('li').forEach((l, k) => { l.className = k < i ? 'ok' : k === i ? 'now' : ''; }); const p = e.querySelector('p'); p.innerHTML = `${esc(say)}${key ? `<kbd>${key === 'act' ? t('c_space') : { left: '←', right: '→', up: '↑', down: '↓' }[key]}</kbd>` : ''}`; } for (const b of this.app.hud.querySelectorAll('.pad [data-k]')) b.classList.toggle('tip', b.dataset.k === key); }
    // frame, trail and label
    const pulse = .72 + Math.sin(now * 6) * .28, F = this.mark, color = hold ? GREEN : GOLD, py = top + (hold ? .52 : -.51); F.material.color.set(color); F.material.opacity = hold && s.tr > 0 ? .3 : pulse; F.position.set(goal, py, z); this.fill.position.copy(F.position); this.fill.material.color.set(color); this.fill.material.opacity = .16 + pulse * .14; F.visible = this.fill.visible = true; const y0 = low + .5, safe = Math.max(y0, close ? 0 : clear + .9), P = [[x, y0, z - .2]]; if (safe > y0 + .3) P.push([x, safe - .5, z - .2], [x + Math.sign(dx) * .5, safe, z - .2]); if (!close) P.push([goal - Math.sign(dx) * .5, safe, z - .2]); P.push([goal, Math.max(top + 1, close ? y0 : safe - .5), z - .2], [goal, top + (hold ? .6 : .1), z - .2]); this.trail.draw(this.look === 1 ? P.slice(-2) : P, now, color, .62, 2.6);
    const W = v.w, Hh = v.h, pad = this.phone ? { l: 8, r: 8, t: 150, b: 250, pic: this.pic } : { l: 16, r: 16, t: 90, b: 170, pic: this.pic }; this.sign.put('goal', v.project(goal, hold ? top + 1.3 : top + .25, z), `<b>${t(hold ? 'ct_put' : 'ct_take')}</b>${close ? '' : `<span>${m} m</span>`}${(hold || o)?.g ? label(hold || o) : ''}`, hold ? 'go' : 'get', W, Hh, pad); if (!hold && !s.moved && s.tr === 0) this.sign.put('later', v.project(APRON, DECK + 1.3, z), `<b>${t('ct_goal')}</b>`, 'dim', W, Hh, pad); this.sign.sweep();
  }
  follow(s, dt) { const d = s.net, k = 1 - Math.exp(-dt * 8); s.tx = lerp(s.tx, d.x, k); s.sy = lerp(s.sy, d.y, k); s.th = lerp(s.th, d.a, k); s.z = lerp(s.z, d.z, k); s.sx = s.tx + Math.max(1.4, TOP - s.sy) * Math.sin(s.th); s.tr = d.tr; while (s.k < d.m + d.h) { const o = this.plan[s.i][s.k]; if (!o) break; const col = this.cols[o.b][o.w], i = col.findIndex((x) => x.o === o); if (i >= 0) col.splice(i, 1); s.k++; s.hold = o; } if (!d.h) s.hold = null; if (d.m > s.moved) { s.moved = d.m; s.gone = { c: this.plan[s.i][d.m - 1].c, z: s.z, off: 0 }; } }
  tags() { const n = $('#names'); if (!n) return; n.innerHTML = this.seats.map((s) => { if (!s || s === this.me) return ''; const p = this.app.view.project(APRON, 13.6, s.z); return p.on ? `<span class="name3" style="left:${p.x}px;top:${p.y}px">${esc(s.who.name)} ${s.moved}</span>` : ''; }).join(''); }
  draw(now) {
    const o = this.o ??= new THREE.Object3D(), cl = this.cl ??= new THREE.Color(), B = this.boxes, T = this.trucks, N = this.nud, sway = Math.sin(now * .8) * .05, ra = Math.sin(now * .53) * .0035 + this.roll.a, me = this.me; let n = 0, m = 0; const set = (x, y, z, rz) => { o.position.set(x, y, z); o.rotation.set(0, H, 0); if (rz) { o.rotation.set(0, 0, 0); o.rotateZ(rz); o.rotateY(H); } o.scale.setScalar(1); o.updateMatrix(); }, put = (x, y, z, c, rz = 0) => { set(x, y, z, rz); B.setMatrixAt(n, o.matrix); B.setColorAt(n++, cl.set(c)); }, truck = (z, y = 0) => { set(APRON, .06 + y, z, y * .5); T.setMatrixAt(m++, o.matrix); }, on = (x) => sway - (x - SHIP.x) * ra;
    this.ship.position.y = sway; this.ship.rotation.z = -ra; this.cols.forEach((row, b) => row.forEach((s, w) => { const q = N[b * 3 + w], X = ROW(w); s.forEach((e, k) => { const u = q ? q.x * (k + 1) / s.length : 0; put(X + u, SHIP.deck + k * TIER + on(X), BAY(b), e.c, u * -.35 - ra); }); })); for (let b = -3; b < 9; b++) if (b < 0 || b > 5 && b < 7) for (let w = 0; w < 3; w++) for (let k = 0; k < 2; k++) put(ROW(w), SHIP.deck + k * TIER + on(ROW(w)), BAY(b) - (b < 0 ? .4 : -.4), DECOR[(b * 3 + w + k + 12) % 6], -ra); this.bent.hide();
    for (const s of this.seats) {
      if (!s) continue; const u = s.c.userData, L = Math.max(1.4, TOP - s.sy), x = s.tx + L * Math.sin(s.th), jx = s === me ? Math.sin(now * 47) * this.frameJolt * .05 : 0, sy = s === me ? this.sus.y : 0; s.c.position.set(APRON + jx, 0, s.z); u.trolley.position.x = s.tx - APRON; u.spreader.position.set(x - APRON, s.sy, 0); u.spreader.rotation.z = s.th * .7; u.cable.position.set(x - APRON, s.sy + .15, 0); u.cable.scale.y = Math.max(.1, TOP + .2 - s.sy); u.cable.rotation.z = Math.atan2(x - s.tx, TOP - s.sy);
      const box = (X, y, z, c, rz) => { if (s !== me) return put(X, y, z, c, rz); set(X, y, z, rz); this.bent.put(o.matrix, cl.set(c)); }; if (s.hold) box(x, s.sy - 1 + (s.rest && s.tr === 0 && Math.abs(x - APRON) < .6 ? sy : 0), s.z, s.hold.c, s.rest ? 0 : s.th * .7);
      if (s.tr > 0) { const p = 1 - s.tr / LEAVE; if (s.gone && p < .66) { const q = p / .66, z = s.gone.z + q * q * 27; truck(z, sy); box(APRON + s.gone.off, DECK + sy, z, s.gone.c, 0); } if (p > .42) truck(s.z - (1 - smooth((p - .42) / .58)) * 25); } else truck(s.z, sy);
    }
    B.count = n; T.count = m; rollWheels(T, m, 1.6); for (const x of [B, T]) { x.instanceMatrix.needsUpdate = true; if (x.instanceColor) x.instanceColor.needsUpdate = true; }
    // a line and a footprint show where the load would come down right now
    const s = me; this.beam.visible = this.foot.visible = false; if (!s || !this.on) { this.mark.visible = this.fill.visible = false; return; } const x = s.sx ?? s.tx, y0 = this.floor(x, s.bay ?? 2, s), y1 = s.sy - (s.hold ? 1 : 0), a = this.target(s), ok = s.hold ? Math.abs(x - APRON) < .3 : a && Math.abs(x - ROW(a.w)) < .3; if (y1 - y0 > .12) { this.beam.visible = this.foot.visible = true; this.beam.position.set(x, (y0 + y1) / 2, s.z); this.beam.scale.y = y1 - y0; this.foot.position.set(x, y0 + .05, s.z); for (const q of [this.beam, this.foot]) q.material.color.set(ok ? GREEN : RED); }
  }
  // Small picture from a camera on the trolley, looking straight down. After a knock it shows that instead, from close by.
  pip(v, dt, now) {
    const el = $('.pip'), c = this.pipCam, s = this.me, x = s.sx ?? s.tx, K = this.close; if (K && (K.t -= dt) <= 0) this.close = null; if (!!this.close !== el.classList.contains('hit')) { el.classList.toggle('hit', !!this.close); el.dataset.t = this.close ? t('h_detail') : ''; } const e = el.getBoundingClientRect(); this.pic = { x: e.left - 8, y: e.bottom + 8 }; c.aspect = (e.width - 8) / (e.height - 8);
    if (this.close) { const a = Math.sin(now * 1.1) * .25; c.up.set(0, 1, 0); c.position.set(K.x + K.side * 1.15 + a, K.y + 1.75, K.z - 2.7); c.fov = 40; c.lookAt(v.w3(K.x + K.side * .15, K.y + .05, K.z + .35)); } else if (this.look === 1) { const h = this.half, D = this.D; c.up.set(0, 1, 0); c.fov = 46; this.half = 9.6; this.D = 9.8 / (Math.tan(c.fov * Math.PI / 360) * c.aspect); this.aim(c, v, s, 0, true); this.half = h; this.D = D; } else { c.up.set(0, 0, 1); c.position.set(x, Math.min(s.sy + 5.4, 10), s.z); c.fov = 46 + Math.max(0, s.sy + 5.4 - 10) * 9; c.lookAt(v.w3(x, 0, s.z)); } c.updateProjectionMatrix(); v.e.stage.pip = { cam: c, x: e.left + 4, y: v.h - e.bottom + 4, w: e.width - 8, h: e.height - 8 };
  }

  finish() {
    this.on = false; clearInterval(this.beat); const s = this.me, done = s.done || [], cond = done.length ? done.reduce((a, b) => a + b.cond, 0) / done.length : 100, claim = Math.round(done.reduce((a, b) => a + 100 - b.cond, 0) * PAY), r = { moved: s.moved, perfect: s.perfect, time: this.time, cond }, cph = Math.round(s.moved / this.time * 3600), coins = 10 + s.moved * 6 + s.perfect * 5; if (this.together) this.room.send({ x: s.tx, y: s.sy, a: 0, z: s.z, h: 0, m: s.moved, tr: 0 }); this.app.finished({ lifts: s.moved, perfect: s.perfect }, 16 + s.moved * 9 + s.perfect * 6, Math.max(5, coins - Math.min(claim, coins))); sfx.win(); const key = 'crane' + this.n, best = this.app.p.best[key], isBest = !best || cph > best; if (isBest) { this.app.p.best[key] = cph; this.app.save(); }
    // what the tally clerk writes down when each box leaves the quay
    const slips = done.filter((b) => b.hits.length).map((b) => `<li><div>${b.hits.slice(-2).map((h) => face(h.face, h.u, h.v, h.sev)).join('')}</div><div><b>${b.no}</b><em>${esc(pick(GOODS[b.g].n))}</em><span>${b.hits.map((h) => `${CODE[h.sev]} ${esc(h.what)}`).join('<br>')}</span></div><strong class="${b.cond < 70 ? 'no' : ''}">${Math.round(b.cond)}%</strong></li>`).join('');
    const team = this.together ? `<ul class="rank">${this.seats.map((x) => `<li class="${x === s ? 'me' : ''}"><b>${x.i + 1}</b><span>${esc(x === s ? t('you') : x.who.name)}</span><b>${x.moved}</b></li>`).join('')}</ul>` : '', show = () => this.app.sheet(`<div class="top"><h2>${t('c_done', { n: s.moved })}</h2>${isBest ? `<span class="chip a">${t('r_best')}</span>` : ''}</div><div class="res"><div><b>${mmss(this.time)}</b><span>${t('c_time')}</span></div><div><b>${s.perfect}/${s.moved}</b><span>${t('c_acc')}</span></div><div><b>${cph}</b><span>${t('c_cph')}</span></div><div><b>${Math.round(cond)}%</b><span>${t('c_cond')}</span></div></div>${slips ? `<div><h3>${t('c_eir')}</h3><p class="mut">${t('c_claim', { m: claim })}</p><ul class="slips">${slips}</ul></div>` : `<p class="mut">${t('c_clean')}</p>`}${team}<div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn ${this.together ? 'p' : ''}" data-a="again">${t('again')}</button>${this.together ? '' : this.app.onward('crane', true, this.story)}</div>`, (a) => { if (a === 'menu') this.app.menu(); else if (a === 'on') this.app.follow('crane', this.story); else this.app.play('crane', { boxes: this.n, wind: this.wind, together: this.together, story: this.story, code: this.code }); }, 'small');
    setTimeout(() => (this.story ? this.app.chapterEnd(this.story, r, show) : show()), 900);
  }
}
