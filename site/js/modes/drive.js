// Deliveries: pick orders, pick a truck that may enter the site, load it, drive it. Also hosts the race.
import * as THREE from '../vendor/three.js';
import { t, num, money, getLang } from '../i18n.js';
import { $, $$, esc, icon, truckIcon, mmss } from '../ui/dom.js';
import { citySheet } from '../ui/minimap.js';
import { sfx } from '../ui/sound.js';
import { ears, hornOf } from '../ui/hear.js';
import { Cockpit } from '../city/cockpit.js';
import { Impact, scratches } from '../fx/impact.js';
import { Held, Gestures } from '../ui/input.js';
import { Spin, Slide, slip } from '../world/orbit.js';
import { G } from '../gfx/shared.js';
import { lerp, smooth } from '../world/path.js';
import { vehicle, poseVehicle, dropVehicle, PAINTS } from '../city/cars.js';
import { Flow } from '../city/flow.js';
import { Ground, Truck, autopilot, light } from '../city/physics.js';
import { nearest, route, lineFor } from '../city/net.js';
import { BUMPS } from '../city/plan.js';
import { CROSSINGS, closed } from '../city/rails.js';
import { GATES } from '../city/marks.js';
import { byId, DEPOT, PORT, FLEET, VEHICLES, makeOrders, check, trip, planTrip, metres, KM } from '../city/map.js';
import { hash } from '../sim/rng.js';
import { Race } from './race.js';
import { Accident } from './accident.js';
import { Handover } from './handover.js';
import { Talk } from '../ui/talk.js';

let ground = null;                                                    // built once, kept between trips
const PAINT_COST = 250, FINE = { red: 25, gate: 50, cart: 40, person: 0 }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const clampv = (x, m) => Math.max(-m, Math.min(m, x || 0));
export class Drive {
  constructor(app, opts = {}) { this.app = app; this.o = opts; this.story = opts.story; this.state = 'pick'; this.seed = opts.seed ?? hash(app.p.id + Math.floor(Date.now() / 6e5)); }
  async enter() {
    const app = this.app, E = app.engine; this.light = this.o.light; const city = this.city = await app.town(); if (this.gone) return; await E.mood(this.light); if (this.gone) return; this.ground = ground ??= new Ground(); city.low = true;
    this.cam = new THREE.PerspectiveCamera(52, 1, .3, 4200); app.view.borrow(city.scene, this.cam, () => (G.uWet.value ? { y: 0, hide: city.wetStuff } : null));
    this.held = new Held(document.body, (k) => this.press(k)); this.kd = (e) => { if (/INPUT/.test(e.target.tagName) || this.app.busy()) return; if (e.key === 'r') this.unstick(); else if (e.key === 'c') this.look3(); else if (e.key === 'h') this.honk(); else if (e.key === 'Escape') this.pause(); }; addEventListener('keydown', this.kd);
    // from above the street is a map: drag slides it away from the truck, the right button turns it. Behind the truck and in the cab every drag looks around
    const S = this.spin = new Spin({ near: .45, far: 3 }), A = this.away = new Slide(170), V = this.app.view, flat = () => this.view === 1 && this.state !== 'pick' && !this.acc, tug = (dx, dy, e) => { if (!flat()) return S.drag(dx, dy); const c = this.cam; A.by(...slip(c, V.w, V.h, e.clientX, e.clientY, dx, dy, 2 * (c.position.y / .7) * Math.tan(c.fov * Math.PI / 360) / V.h)); };
    this.g = new Gestures(this.app.canvas, { down: () => { S.down(); A.down(); }, up: () => { S.up(); A.up(); }, drag: tug, both: (dx, dy, e) => { if (flat()) tug(dx, dy, e); }, other: (dx, dy) => S.drag(dx, dy), twist: (a) => S.twist(a), zoom: (k) => S.zoom(k) });
    this.arrows = this.makeArrows(); this.view = this.app.p.view ?? 0; this.app.canvas.classList.toggle('slide', this.view === 1); this.time = 0; this.fly = 0; this.lastDom = 0; const d0 = (this.o.start === 'port' ? PORT : DEPOT).docks[2]; this.flow = new Flow(city, E.hi ? (this.o.race ? 40 : 64) : (this.o.race ? 16 : 24), { seed: this.seed ^ 91, x: d0.x, z: d0.z, radius: E.hi ? 240 : 170 }); city.rolling.on = this.flow.sim.trains = !this.o.race; // the trains wait while people race
    this.told = {}; this.place('cdd', DEPOT.docks[2]); this.resize(); city.life.people.solid = (x, z) => this.ground.near(x, z); this.fx = new Impact(app, city.scene, { amp: .55, size: .5, floor: () => .05 });
    if (this.o.race) { this.race = new Race(this); this.race.open(); } else if (this.o.orders) this.begin(this.o.vehicle, this.o.orders, this.o.start === 'port' ? PORT : DEPOT); else this.board(); this.ready = true;
  }
  // behind the truck, from above, from the driver's seat
  look3() { this.view = this.app.p.view = [2, 0, 1][this.view]; this.app.save(); this.spin.reset(); this.away.reset(); this.app.canvas.classList.toggle('slide', this.view === 1); }
  cockpit(on) { const m = this.mesh, was = !!this.cock?.on; if (on && (!this.cock || this.cock.type !== this.type)) { this.dropCab(); this.cock = new Cockpit(this.type, this.app.p.paint, this.city.hi); this.city.scene.add(this.cock.g); } if (this.cock) { this.cock.on = on; this.cock.g.visible = on; } if (on !== was || this.shown !== m) { this.shown = m; m.traverse((o) => o.layers.set(on ? 2 : 0)); on ? this.cam.layers.enable(1) : this.cam.layers.disable(1); } this.app.hud.classList.toggle('cab', on); }
  dropCab() { if (!this.cock) return; this.city.scene.remove(this.cock.g); this.cock.dispose(); this.cock = null; }
  // your own engine, and everything around it
  hear(dt, now, live) { const tr = this.truck; ears.begin(this.cam, { inside: this.view === 2 && live }); ears.street(this.city, this.flow.cars, this.app.day.ear(), now); if (this.race) for (const c of this.race.cars) if (!c.me) ears.src(c, 'truck', c.truck.x, 1, c.truck.z, Math.abs(c.truck.v), 1); if (live) ears.drive(this.type, tr.v, this.io?.gas, this.io?.brake, tr.f.top, dt, { cab: this.view === 2, jolt: tr.kick || 0 }); ears.end(now); }
  leave() { this.gone = true; ears.quiet(); this.app.hud.classList.remove('cab'); if (!this.held) return; this.race?.close(); this.acc?.leave(); this.acc = null; this.hand?.leave(); this.hand = null; this.chat?.cut(); document.querySelector('.dark')?.remove(); this.dropCab(); this.fx?.dispose(); this.held.dispose(); this.g.dispose(); removeEventListener('keydown', this.kd); const S = this.city.scene; S.remove(this.arrows); if (this.mesh) { S.remove(this.mesh); dropVehicle(this.mesh); } this.flow.dispose(); this.city.rolling.on = true; this.city.setGoal(null); G.uHead.value.w = 0; this.city.low = false; this.app.view.borrow(null); }
  resize() { if (!this.cam) return; this.cam.aspect = this.app.view.w / this.app.view.h; this.cam.fov = this.cam.aspect < .8 ? 62 : 52; this.cam.updateProjectionMatrix(); }

  // ---- dispatch board ------------------------------------------------------------------------
  board() {
    this.state = 'pick'; this.orders = makeOrders(this.seed); this.sel = []; this.veh = 'cde'; this.drawBoard();
  }
  drawBoard() {
    const p = this.app.p, list = this.sel.map((i) => this.orders[i]), c = check(this.veh, list), e = trip(this.veh, list), pay = list.reduce((a, o) => a + o.pay, 0), v = FLEET[this.veh], over = c.kg > v.kg || c.m3 > v.m3, big = c.tooBig[0], open = $('.sheet')?.scrollTop || 0;
    const msg = !list.length ? t('o_empty') : big ? t('o_big', { v: t(this.veh), o: byId[big].name }) : over ? t('o_over') : t('o_est', { km: num(e.km, 1), c: money(e.cost), p: money(pay) });
    this.app.sheet(`<div class="top"><div><h2>${t('o_title')}</h2><p class="mut">${t('o_sub')}</p></div><button class="x" data-a="menu" aria-label="${t('close')}">${icon('cross')}</button></div>
      <div class="ords">${this.orders.map((o, i) => { const u = byId[o.outlet], n = this.sel.indexOf(i), no = u.max < v.cls; return `<button class="ord ${no ? 'no-go' : ''}" data-a="ord" data-v="${i}" aria-pressed="${n >= 0}"><b>${esc(u.name)}</b>${n >= 0 ? `<span class="no">${n + 1}</span>` : ''}<span>${t(o.goods)}, ${t('o_cartons', { n: o.cartons })}</span><span class="meta"><span>${num(o.m3, 1)} m³</span><span>${num(o.kg)} kg</span><span>${t('o_due', { n: o.due })}</span><span>${money(o.pay)}</span></span><small><span class="${o.stock < 15 ? 'low' : ''}">${t('o_stock', { n: o.stock })}</span>, ${t('o_max', { v: t(VEHICLES[u.max - 1]) })}</small></button>`; }).join('')}</div>
      <div class="vehs">${VEHICLES.filter((k) => k !== 'trailer').map((k) => `<button class="veh" data-a="veh" data-v="${k}" aria-pressed="${k === this.veh}">${truckIcon(k)}<b>${t(k)}</b><span>${num(FLEET[k].kg / 1000, 1)} t, ${num(FLEET[k].m3)} m³</span></button>`).join('')}</div>
      <div><div class="row sp" style="font-weight:600"><span>${t('o_fill', { n: Math.round(c.fill * 100) })}${list.length ? ', ' + t(c.byWeight ? 'o_byw' : 'o_byv') : ''}</span><span style="text-align:right;${big || over ? 'color:var(--stop)' : ''}">${msg}</span></div><div class="fill ${over ? 'over' : ''}" style="margin-top:8px"><i style="width:${Math.min(100, c.fill * 100)}%"></i></div></div>
      <div class="row" style="flex-wrap:wrap"><span class="mut">${t('o_paint')}</span><div class="paints">${Object.keys(PAINTS).map((k) => `<button data-a="paint" data-v="${k}" style="background:${PAINTS[k]}" aria-pressed="${p.paint === k}" aria-label="${k}">${p.paints.includes(k) ? '' : PAINT_COST}</button>`).join('')}</div></div>
      <div class="acts"><button class="btn" data-a="new">${t('o_new')}</button><button class="btn t" data-a="plan">${t('o_plan')}</button><button class="btn p" data-a="go" ${c.ok ? '' : 'disabled'}>${t('o_go')}</button></div>`, (a, x) => this.pickAct(a, x), 'right'); const s = $('.sheet'); if (s) s.scrollTop = open;
  }
  pickAct(a, x) {
    const p = this.app.p; sfx.tap(); if (a === 'menu') return this.app.menu(); if (a === 'ord') { const i = +x, n = this.sel.indexOf(i); if (n >= 0) this.sel.splice(n, 1); else if (this.sel.length < 4) this.sel.push(i); } else if (a === 'veh') { this.veh = x; this.place(x, DEPOT.docks[2]); }
    else if (a === 'plan') { const b = planTrip(this.orders); this.veh = b.vehicle; this.sel = b.orders.map((o) => this.orders.indexOf(o)); this.place(this.veh, DEPOT.docks[2]); } else if (a === 'new') { this.seed = (this.seed * 31 + 7) >>> 0; return this.board(); }
    else if (a === 'paint') { if (!p.paints.includes(x)) { if (p.coins < PAINT_COST) { this.app.toast(`${PAINT_COST} ${t('coins')}`, 'bad'); return; } p.coins -= PAINT_COST; p.paints.push(x); sfx.coin(); } p.paint = x; this.app.save(); this.place(this.veh, DEPOT.docks[2]); }
    else if (a === 'go') return this.begin(this.veh, this.sel.map((i) => this.orders[i]), DEPOT); this.drawBoard();
  }

  // ---- on the road ---------------------------------------------------------------------------
  place(type, d) { const C = this.city; if (this.mesh) { C.scene.remove(this.mesh); dropVehicle(this.mesh); } this.truck = new Truck(type, d.x, d.z, d.ry); this.mesh = vehicle(type, this.app.p.paint, '#176a78', C.mat, C.signs[0]); C.scene.add(this.mesh); poseVehicle(this.mesh, this.truck, 0, false); this.cry = null; }
  begin(type, orders, start) {
    this.app.closeSheet(); this.type = type; this.start = start; this.stops = orders.map((o) => ({ ...o, u: byId[o.outlet], done: null })); this.fill = check(type, orders.filter((o) => o.outlet !== 'dc')).fill || .88; this.place(type, start.docks[start === PORT ? 1 : 2]); this.state = 'drive'; this.time = 0; this.unl = 0; this.auto = null; this.tickets = {}; this.fix = 0; this.told = {}; this.hurt = 0; this.claims = 0; this.held4 = 0; this.fly = 1; this.hud(); this.path(true); sfx.start(); if (!this.race) this.city.folk?.faces(); const k = matchMedia('(hover:hover) and (pointer:fine)').matches ? 'v_keys' : 'v_touch'; if (!this.app.p.seen[k]) { this.app.p.seen[k] = 1; this.app.save(); this.app.toast(t(k)); }
  }
  get stop() { return this.stops?.find((s) => !s.done); }
  hud() {
    const stops = this.race ? '' : `<div class="card stops"><div id="cur"></div><ol id="stl"></ol></div>`;
    this.app.hud.innerHTML = `<div class="hudtop">${stops}<div id="rk"></div><div class="card map"><canvas id="mm" width="344" height="344"></canvas><small>© OpenStreetMap</small></div></div><div class="side"><button class="card x" style="background:#fff" data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button><button class="card x" style="background:#fff" data-a="cam" aria-label="${t('v_cam')}">${icon('cam')}</button><button class="card x" style="background:#fff" data-a="reset" aria-label="${t('v_reset')}">${icon('reset')}</button><button class="card x" style="background:#fff" data-a="horn" aria-label="${t('v_horn')}">${icon('horn')}</button></div>
      <div class="card dash"><div><b id="kmh">0</b> <span>${t('v_kmh')}</span></div><div class="g" id="cg"><span>${t('v_cargo')} <b id="cp" style="font-size:18px">100%</b></span><div class="bar"><i style="width:100%"></i></div></div>${this.race ? '' : `<button class="btn" id="au" data-a="auto" style="min-height:40px;padding:0 12px">${t('v_auto')}</button>`}</div><div class="say" id="sy" hidden></div>
      <div class="pad l touch" style="grid-auto-flow:column"><button data-k="left" aria-label="←">${icon('left')}</button><button data-k="right" aria-label="→">${icon('right')}</button></div><div class="pad r touch" style="grid-auto-flow:column"><button data-k="down" aria-label="↓">${icon('down')}</button><button data-k="up" aria-label="↑">${icon('up')}</button></div><div id="names"></div>`;
    this.app.hud.onclick = (e) => { const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a; b.blur(); if (a === 'menu') this.pause(); else if (a === 'cam') this.look3(); else if (a === 'reset') this.unstick(); else if (a === 'horn') this.honk(); else if (a === 'auto' && !this.acc) { this.auto = this.auto ? null : { s: this.lineS || 0 }; b.textContent = t(this.auto ? 'v_manual' : 'v_auto'); } }; this.mm = $('#mm').getContext('2d'); this.baked = citySheet();
  }
  pause() { if (this.app.busy()) return; const s = this.state; this.state = this.race ? s : 'hold'; this.app.pauseSheet(() => { this.state = s; }); }
  press(k) { if (k === 'act') return; if (this.auto && (k === 'left' || k === 'right' || k === 'up' || k === 'down')) { this.auto = null; const b = $('#au'); if (b) b.textContent = t('v_auto'); } }
  target() { return this.race ? this.race.target() : this.stop?.u; }
  // which way the truck faces along the street it is on
  here() { const tr = this.truck, n = nearest(tr.x, tr.z), q = n.e.at(n.s), c = q.dx * tr.fx + q.dz * tr.fz; return { n, dir: Math.abs(c) < .25 ? 0 : c > 0 ? 1 : -1 }; }
  unstick() { const tr = this.truck, { n } = this.here(), goal = this.target(); let dir = 1; if (goal) { const r = route({ e: n.e, s: n.s }, goal.bay ? goal : goal.gate, 0); if (r) dir = r.legs[0].to >= r.legs[0].from ? 1 : -1; } let s = n.s; for (const c of n.e.xings || []) { const m = c.r + tr.f.len / 2 + 5; if (Math.abs(s - c.s) < m) s = c.s - dir * m; } const q = n.e.at(Math.max(n.e.ta + 6, Math.min(n.e.L - n.e.tb - 6, s)), -dir * n.e.lane(0)); tr.x = q.x; tr.z = q.z; tr.ry = Math.atan2(-q.dz * dir, q.dx * dir); tr.v = 0; if (tr.tow) tr.tow.ry = tr.ry; this.path(true); }

  // The line to follow, worked out again when the truck has left it.
  path(force) {
    const goal = this.target(); if (!goal) { this.line = null; return; } if (!force && this.line && this.lineFor === goal && this.off < 15) return; if (!force && this.now - (this.lastPath || -9) < 1.2) return; this.lastPath = this.now || 0; const { n, dir } = this.here(), tr = this.truck, r = route({ e: n.e, s: n.s }, goal.bay ? goal : goal.gate, dir); if (!r) return; this.legs = r.legs; this.len = r.len; this.line = lineFor(r.legs, tr, goal.bay ? goal : null); this.lineS = 0; this.lineFor = goal; this.off = 0; if (this.auto) this.auto = { s: 0 }; this.lights = []; let at = 0;
    this.humps = []; const first = tr.f.len / 2 - .6, size = tr.f.len + (tr.tow ? 9.5 : 0);
    r.legs.forEach((g, i) => {
      const nx = r.legs[i + 1], d = g.to >= g.from ? 1 : -1, n = d > 0 ? g.e.b : g.e.a, on = (s) => (s - g.from) * d > 0 && (g.to - s) * d > 0, put = (s) => { const q = g.e.at(s, -d * g.e.lane(0)), p = this.line.near(q.x, q.z, at, 900); return p.d < 9 ? p.s : -1; }; for (const b of g.e.bumps || []) if (on(b.s)) { const k = put(b.s); if (k > 0) this.humps.push(k); }
      if (this.race) return; for (const x of (g.e.xings || []).filter((c) => on(c.s)).sort((a, b) => (a.s - b.s) * d)) {
        // no room between the last junction and the barrier: then the place to wait is before that junction
        if (i && (x.s - (d > 0 ? g.e.ta : g.e.L - g.e.tb)) * d - x.r - 3.4 < size + 3) { const w = this.lights.at(-1), h = r.legs[i - 1], c = h.to >= h.from ? 1 : -1; if (w && w.leg === i - 1) { w.bar = x; continue; } const q = h.e.at(c > 0 ? h.e.L - h.e.tb - 4.6 : h.e.ta + 4.6, -c * h.e.lane(0)), p = this.line.near(q.x, q.z, 0, 900); if (p.d < 9 && p.s > first) { this.lights.push({ x, s: p.s, end: put(x.s + d * (x.r + 2)) }); continue; } }
        const G = GATES.find((q) => q.c === x && q.d === d), k = put(G.s - d * 1.8), b = put(x.s + d * (x.r + 2)); if (k > first && b > k) { at = k; this.lights.push({ x, s: k, end: b }); } } if (!nx || !n.signal) return; const q = g.e.at(d > 0 ? g.e.L - g.e.tb - 4.6 : g.e.ta + 4.6, -d * g.e.lane(0)), p = this.line.near(q.x, q.z, at, 900); if (p.d < 9 && p.s > first) { at = p.s; this.lights.push({ n, leg: i, arm: n.A.find((a) => a.e === g.e), s: p.s }); }
    }); this.humps.sort((a, b) => a - b);
  }
  // What a stop line says right now. A level crossing also means wait when the far side has no room for the whole truck.
  lamp(g) {
    const T = this.flow.sim.t; if (!g.x) return g.bar && (closed(g.bar, T) || closed(g.bar, T + 2) || this.city.rolling.up[CROSSINGS.indexOf(g.bar)] < .8) ? 'r' : light(g.n, g.arm, T); if (closed(g.x, T) || this.city.rolling.up[CROSSINGS.indexOf(g.x)] < .8) return 'r'; const tr = this.truck, len = tr.f.len + (tr.tow ? 9.5 : 0), q = this.line.at(g.end + len / 2 + 2, {}); if (this.flow.cars.some((c) => !c.off && c.v < 1.5 && c.fx * Math.cos(q.ry) - c.fz * Math.sin(q.ry) > .5 && Math.hypot(c.x - q.x, c.z - q.z) < len / 2 + 2)) return 'r'; const nx = this.lights[this.lights.indexOf(g) + 1]; return nx && nx.s - g.end < len + 3 && this.lamp(nx) !== 'g' ? 'r' : 'g';
  }
  tell(k, kind = '') { if (this.told[k]) return; this.told[k] = 1; this.app.toast(t(k), kind); }
  ticket(k, say) { this.tickets[k] = (this.tickets[k] || 0) + 1; this.app.toast(t(say, { m: money(FINE[k]) }), 'bad'); }
  get fines() { return Object.entries(this.tickets || {}).reduce((a, [k, n]) => a + n * FINE[k], 0) + (this.fix || 0) + (this.claims || 0); }
  // ---- when something is hit -----------------------------------------------------------------
  // Which corner of the truck met what, how fast, what it costs, and a scratch that stays on the truck for the rest of the trip.
  knocked(K, from) {
    const tr = this.truck, v = Math.max(0, Math.min(1, (K.v - 1.2) / 12)); if (this.now - (this.kt ?? -9) < .5 && v < (this.kv || 0) + .2) return; this.kt = this.now; this.kv = v; const L = tr.f.len / 2, W = tr.f.wide / 2, dx = K.x - tr.x, dz = K.z - tr.z, a = dx * tr.fx + dz * tr.fz, b = dz * tr.fx - dx * tr.fz, side = b > W * .4 ? 'r' : b < -W * .4 ? 'l' : '', end = a > L * .78 ? 'f' : a < -L * .78 ? 'k' : '', part = 'hp_' + (end + side || 'f'), sev = K.v < 4.2 ? 0 : K.v < 8.5 ? 1 : 2, w = K.what, y = w === 'fence' ? .7 : w === 'bike' ? .75 : 1, hue = K.o?.kind < 3 ? null : { bike: '#23292d', bus: '#1c4f9c', box: '#1d6f7c', fence: '#8e9597' }[w];
    const pay = this.race || v < .04 ? 0 : Math.round(3 + v * v * 90 + v * 14); if (pay) this.fix = (this.fix || 0) + pay; this.fx.hit({ at: [K.x, y, K.z], n: [K.nx, .35, K.nz], v, kind: { wall: 'stone', pier: 'stone', tree: 'wood' }[w] || 'metal', color: hue, quick: !!this.race || this.view === 2 && v < .3, say: v < .05 ? null : { sev, title: t('hv_s' + sev), what: t('h_hit', { p: t(part), o: t('ho_' + w) }), speed: K.v * 3.6, unit: t('v_kmh'), from, to: tr.care, label: 'h_cargo', pay, cash: true, face: 'truck', u: Math.max(.02, Math.min(.98, a / L / 2 + .5)), v: Math.max(.05, Math.min(.95, b / W / 2 + .5)) } });
    if (w === 'tree') this.fx.burst([K.x, 3.4, K.z], [0, -.4, 0], v * .8, 'leaf'); else if (v > .35 && (w === 'car' || w === 'bus' || w === 'truck' || end === 'f')) this.fx.burst([K.x, 1.5, K.z], [K.nx, .5, K.nz], v * .7, 'glass'); if (sev && this.cock?.on && end === 'f') this.cock.crack(v, b / W);
    ({ pole: () => { sfx.post(v); sfx.body(v * .6); }, tree: () => { sfx.wood(v); sfx.body(v * .55); }, wall: () => { sfx.stone(v); sfx.body(v * .7); }, pier: () => { sfx.stone(v); sfx.body(v * .8); }, fence: () => { sfx.rattle(.4 + v); sfx.body(v * .5); }, box: () => sfx.steel(v) }[w] || (() => { sfx.body(v); if (w === 'bike') sfx.rattle(v); }))(); if (K.o && w !== 'train' && w !== 'bike') setTimeout(() => { if (!this.gone) ears.horn(w === 'bus' ? 'bus' : w === 'truck' ? 'truck' : 'car', K.x, 1, K.z); }, 500);
    tr.kick = (tr.kick || 0) + .3 + v * 1.1; tr.nod = (tr.nod || 0) + (end === 'k' ? .12 : -.12) * (1 + v * 3); if (Math.abs(a) <= L + .4) this.scar(a, y, b, L, W, .7 + v * 1.3);
  }
  // scratches ride along with the body
  scar(a, y, b, L, W, size) {
    let D = this.marks; if (!D || D.on !== this.mesh) { D = this.marks = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: scratches(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 12); D.frustumCulled = false; D.count = 0; D.on = this.mesh; D.i = 0; this.mesh.userData.body.add(D); }
    const o = new THREE.Object3D(), end = Math.abs(a) / L > Math.abs(b) / W; o.position.set(end ? Math.sign(a) * (L + .03) : a, y + .1, end ? Math.max(-W * .8, Math.min(W * .8, b)) : Math.sign(b) * (W + .025)); o.rotation.y = end ? Math.sign(a) * Math.PI / 2 : b > 0 ? 0 : Math.PI; o.scale.set(size * 1.3, size * .6, 1); o.updateMatrix(); D.setMatrixAt(D.i++ % 12, o.matrix); D.count = Math.min(12, D.i); D.instanceMatrix.needsUpdate = true;
  }
  // metal along a wall
  grind(R) { if (this.now - (this.gt ?? -9) < .12) return; this.gt = this.now; this.fx.burst([R.x, .9, R.z], [R.nx, .2, R.nz], .05, R.what === 'wall' || R.what === 'pier' ? 'stone' : 'metal'); this.fx.jolt(.04); if (this.now - (this.gs ?? -9) > .28) { this.gs = this.now; sfx.scrape(Math.min(.7, R.v / 18)); } }
  honk() { if (this.state !== 'drive' && this.state !== 'race' || this.now - (this.tooted || -9) < .7) return; this.tooted = this.now; const k = this.truck; ears.horn(hornOf(this.type), k.x, 1, k.z, 1, true); this.flow.honk(k); }
  // Stop lines: the self-driving truck keeps to them, and a person who does not gets a ticket.
  rules() { const tr = this.truck; for (const g of this.lights || []) { if (g.x || g.done || this.lineS + tr.f.len / 2 < g.s + 1.2) continue; g.done = true; if (!this.auto && this.off < 7 && tr.v > 2.5 && light(g.n, g.arm, this.flow.sim.t) === 'r') { this.ticket('red', 'v_red'); sfx.bad(); } } }
  // Level crossings: the bell, the barrier across your lane, and the train itself.
  rails(dt) {
    const tr = this.truck, R = this.city.rolling; if (!R.on) return;
    const h = tr.f.len / 2, x = tr.x + tr.fx * h, z = tr.z + tr.fz * h; for (const q of GATES) { const dx = x - q.x, dz = z - q.z; if (Math.abs(dx) > 16 || Math.abs(dz) > 16) { q.a = undefined; continue; } const cs = Math.cos(q.ry), sn = Math.sin(q.ry), a = dx * cs - dz * sn, b = dx * sn + dz * cs, was = q.a; q.a = a; if (was === undefined || was > 0 || a <= 0 || b < -.4 || b > q.l || R.up[CROSSINGS.indexOf(q.c)] > (q.c.shut ? .4 : .15)) continue; this.ticket('gate', 'v_gate'); sfx.crash(); this.jolt = .5; tr.care = Math.max(0, tr.care - 3); }
    this.hurt = Math.max(0, this.hurt - dt); if (tr.rail) { if (!this.hurt) { this.hurt = 7; tr.care = Math.max(0, tr.care - 45); this.app.toast(t('v_train'), 'bad'); sfx.crash(); ears.horn('emu', tr.x, 3, tr.z); this.jolt = 1; clearTimeout(this.lift); this.lift = setTimeout(() => { if (!this.gone && this.state === 'drive') this.unstick(); }, 1700); } tr.rail = 0; }
  }
  // What the wheels go over: speed bumps, kerbs, rough ground. The cargo feels it as well.
  feel() {
    const tr = this.truck, v = Math.abs(tr.v), L = tr.f.len * .33, off = tr.grip < 1; for (const b of BUMPS) { if (Math.abs(b.x - tr.x) > 14 || Math.abs(b.z - tr.z) > 14) { b.f = b.r = undefined; continue; } for (const [k, o] of [['f', L], ['r', -L]]) { const x = tr.x + tr.fx * o - b.x, z = tr.z + tr.fz * o - b.z, a = x * b.dx + z * b.dz, was = b[k]; b[k] = a; if (was === undefined || was * a > 0 || Math.abs(x * b.dz - z * b.dx) > b.w) continue; tr.kick = (tr.kick || 0) + Math.min(1.7, .2 + v * .12); tr.nod = (tr.nod || 0) + (k === 'f' ? 1 : -1) * Math.min(.55, .05 + v * .045); sfx.thud(v / 12); if (k === 'f' && v > 5.4) { tr.care = Math.max(0, tr.care - (v - 5.4) * .6); this.jolt = Math.min(.6, v / 24); this.tell('v_bump'); } } }
    if (off !== this.wasOff) { if (this.wasOff !== undefined && v > 1.5) { tr.kick = (tr.kick || 0) + Math.min(1.2, v * .1); tr.nod = (tr.nod || 0) + Math.min(.3, v * .02); sfx.thud(v / 16); if (v > 8) tr.care = Math.max(0, tr.care - (v - 8) * .25); } this.wasOff = off; } if (off && v > 1) tr.kick = (tr.kick || 0) + (Math.random() - .5) * Math.min(.5, v * .05);
  }
  // Somebody was hit. In a race the truck is held for a while; on a delivery you stop and help.
  struck(F) { if (this.race) { this.held4 = 4; this.tell('ac_race', 'bad'); sfx.fall(Math.min(1, F.v / 12)); this.fx.jolt(.3); return; } if (this.acc) this.acc.add(F); else this.acc = new Accident(this, F); }
  // What the pavement thinks of your driving.
  street() { const L = this.city.life; for (const F of L.people.falls) if (!F.by) this.struck(F); for (const [k, v] of L.hits) { sfx.clatter(v / 14, k === 'cart' || k === 'bin'); this.jolt = Math.max(this.jolt || 0, k === 'cart' ? .5 : .1); if (k === 'cart') this.race ? this.tell('v_mess', 'bad') : this.ticket('cart', 'v_cart'); else this.tell('v_mess'); } if (L.scared && !this.auto) this.tell('v_people', 'bad'); }
  makeArrows() { const s = new THREE.Shape([[-.9, -1.5], [.35, -1.5], [1.5, 0], [.35, 1.5], [-.9, 1.5], [.2, 0]].map(([x, y]) => new THREE.Vector2(x, y))), g = new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: '#ffb21a', transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), 16); m.frustumCulled = false; m.renderOrder = 3; this.city.scene.add(m); return m; }
  drawArrows(now) {
    const m = this.arrows; if (!this.line || this.state === 'pick' || this.state === 'end') { m.count = 0; return; } const L = this.line, q = {}, o = this.tmp ??= new THREE.Object3D(), tr = this.truck, p = L.near(tr.x, tr.z, Math.max(0, this.lineS - 12), 60); this.lineS = p.s; this.off = p.d; const big = 1 + G.uLamp.value * 1.1; this.arrows.material.color.setRGB(big, big * .45, big * .02);
    let n = 0; const gap = 10, off = (now * 9) % gap, start = tr.f.len / 2 + 5; for (let i = 0; i < 15; i++) { const s = p.s + start + i * gap + off; if (s > L.length - 3) break; L.at(s, q); o.position.set(q.x, .03, q.z); o.rotation.set(0, q.ry, 0); o.scale.setScalar(.8 * Math.min(1, (15 - i) / 5, .35 + (i * gap + off) / 9)); o.updateMatrix(); m.setMatrixAt(n++, o.matrix); } m.count = n; m.instanceMatrix.needsUpdate = true;
  }

  input() {
    if (this.auto && this.line) { const tr = this.truck, A = this.auto; let halt = null, node = null; if ((A.s || 0) > (A.far ?? -9) + 1.5) { A.far = A.s; A.at = this.now; } else if (this.now - A.at > 34) { this.unstick(); this.auto = { s: 0 }; } for (const g of this.lights) { const d = g.s - (A.s || 0) - tr.f.len / 2; if (d < -1.5) continue; const c = d < 60 ? this.lamp(g) : 'g'; if (g.x) { if (c === 'g') continue; } else node = d; if (d < 60 && (c === 'r' || (c === 'y' && d > tr.v * tr.v / 9))) halt = d; break; }
      const hump = this.humps.find((h) => h - (A.s || 0) > -tr.f.len / 2 - 1.5); const io = autopilot(tr, this.line, this.auto, .016, { pace: .84, halt, node, slow: hump === undefined ? null : hump - (A.s || 0) - tr.f.len / 2 - 1, people: this.city.life.people.A, cars: this.race ? [...this.flow.cars, ...this.race.trucks().filter((k) => k !== this.truck)] : this.flow.cars }); if (io.horn) this.honk(); return io; }
    const h = this.held, a = h.s.act; return { gas: h.s.up ? 1 : 0, brake: h.s.down || a ? 1 : 0, steer: h.x };
  }
  frame(dt, now) {
    if (!this.ready) return; const real = dt; if (!this.race) dt = this.fx.time(dt); const tr = this.truck, live = this.state === 'drive' || this.state === 'race', C = this.city, care = tr.care; this.now = now;
    if (live) {
      let left = dt; const others = this.race ? [...this.flow.cars, ...this.race.solid()] : C.rolling.solids(tr.x, tr.z, [...this.flow.cars]), own = this.state === 'race' && !this.race.running ? { gas: 0, brake: 1, steer: 0, hold: true } : this.input(), io = this.held4 > 0 ? { gas: 0, brake: 1, steer: 0, hold: Math.abs(tr.v) < .3 } : this.acc ? this.acc.drive(own) : own; this.io = io; this.held4 = Math.max(0, (this.held4 || 0) - dt); while (left > 0) { const h = Math.min(.025, left); left -= h; tr.step(h, io, this.ground, others); } tr.crash = 0; if (tr.knock) { this.knocked(tr.knock, care); tr.knock = null; } else if (tr.rub) this.grind(tr.rub); tr.rub = null;
      this.feel(); if (this.state === 'drive') { if (!this.acc) { this.time += dt; this.arrive(dt); } this.rules(); this.rails(dt); }
    }
    this.ground.wet = G.uWet.value; if (G.uRain.value > .3 && live) this.tell('t_slip'); this.flow.step(dt, this.race ? this.race.trucks() : [tr], tr.x, tr.z); if (live) this.street(); this.acc?.step(dt, real); this.race?.frame(dt, now); poseVehicle(this.mesh, tr, dt, (this.io?.brake || 0) > 0 && live, G.uLamp.value); if (live) this.path(); this.drawArrows(now); this.fx.step(dt); this.camera(real, now); this.acc?.eye(this.cam, real); if (this.hand) { this.hand.step(dt, real); this.hand.eye(this.cam, real); } this.fx.shake(this.cam, now); this.flow.draw(this.cam.position.x, this.cam.position.z); this.acc?.draw(now, dt); if (this.hand) { this.hand.draw(now, dt); if (this.hand.gone && !this.hand.k) { this.hand.leave(); this.hand = null; } }
    const hd = G.uHead.value, hl = tr.f.len / 2, lit = G.uLamp.value; hd.set(tr.x + tr.fx * hl, 1.1, tr.z + tr.fz * hl, lit > .3 ? 2.6 * lit : 0); G.uHeadDir.value.set(tr.fx, -.13, tr.fz).normalize(); if (lit > .3) for (const s of [-1, 1]) { const w = tr.f.wide * .38; C.dot(tr.x + tr.fx * hl - tr.fz * w * s, .8, tr.z + tr.fz * hl + tr.fx * w * s, 1, .95, .82, 1.3); }
    const goal = this.race ? this.race.finalBay() : this.stop?.u.bay; C.setGoal(live ? goal : null, goal && tr.parked(goal).in, now); C.update(tr.x + tr.fx * 40 + this.away.x, tr.z + tr.fz * 40 + this.away.z, this.cam.position); C.flush(); this.app.view.render(now); this.hand?.after(); this.hear(dt, now, live);
    if (live && now - this.lastDom > .08) { this.lastDom = now; this.draw(); }
  }
  clear(ax, az, bx, bz) { // how far towards b the view is free of buildings
    let t = 1; const n = 12; for (let i = 2; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; for (const o of this.ground.near(x, z)) if (o.r === undefined) { const dx = x - o.x, dz = z - o.z, u = dx * o.c - dz * o.s, v = dx * o.s + dz * o.c; if (o.a > 2.6 && Math.abs(u) < o.a + .4 && Math.abs(v) < o.b + .4) { t = Math.min(t, (i - 1) / n); } } if (t < 1) break; } return t;
  }
  camera(dt, now) {
    const tr = this.truck, c = this.cam, big = tr.f.len + (tr.tow ? 11 : 0), k = 1 - Math.exp(-dt * 5); const S = this.spin; S.lo = this.view === 2 ? -1.1 : -1.6; S.hi = this.view === 2 ? .9 : 1.5; S.step(dt); const A = this.away; A.step(dt, .1); if (Math.min(S.idle, A.idle) > 2.6 && Math.abs(tr.v) > 1.2) { S.home(dt); A.home(dt); } this.look = this.view === 2 ? S.y : -S.y; this.tilt = S.t; this.dist = S.z; const inside = this.view === 2 && this.state !== 'pick' && !(this.acc?.k > .01) && !this.hand; this.cockpit(inside); c.fov = inside ? Math.min(88, (c.aspect < 1 ? 80 : 66) * Math.max(.45, Math.min(1.25, this.dist || 1))) : 52; c.near = inside ? .12 : .3; this.jolt = (this.jolt || 0) * Math.exp(-dt * 6);
    if (this.state === 'pick') { // the truck turns slowly beside the order board, always seen from the yard side
      const V = this.app.view, wide = V.w >= 1080 && !this.race, S = this.spin, a = -tr.ry + Math.sin(now * .16) * 1.15 + S.y, R = (6.4 + big * .95) * S.z, e = Math.max(.03, Math.min(1.4, .11 + S.t)); if (S.idle > 6) S.home(dt, 1); c.position.set(tr.x + Math.cos(a) * R * Math.cos(e), 1.5 + Math.sin(e) * R, tr.z + Math.sin(a) * R * Math.cos(e)); c.lookAt(tr.x, 1.5, tr.z); if (wide) c.setViewOffset(V.w, V.h, V.w * .24, 0, V.w, V.h); else if (V.w <= 620) c.setViewOffset(V.w, V.h, 0, V.h * .3, V.w, V.h); this.shifted = true; return;
    } if (this.shifted) { this.shifted = false; c.clearViewOffset(); }
    const D = (this.view === 1 ? 30 + big : 6 + big * 1.02) * (this.dist || 1), H = this.view === 1 ? 44 : 2.5 + big * .23, a = tr.ry; this.cry = this.cry == null || this.fly > .95 ? a : this.cry + wrap(a - this.cry) * k; const az = this.cry + this.look; const M = this.o.match; this.fly = Math.max(0, this.fly - dt * (M ? .42 : .7)); if (M && this.fly && !inside) c.fov = lerp(52, M.fov, smooth(this.fly)); c.updateProjectionMatrix();
    if (inside) { const K = this.cock, u = this.mesh.userData, M = this.app.engine.weather.M || {}, E = ears.me || {}; K.pose(this.mesh); K.update(dt, { v: tr.v, rpm: E.rpm || 0, gear: (E.g || 0) + 1, steer: tr.steer, brake: this.io?.brake, gas: this.io?.gas, acc: clampv(tr.acc, 9), lat: clampv(tr.lat, 7), care: tr.care, night: G.uLamp.value, rain: M.rain || 0 }, $('#mm')); K.glow(this.app.engine.stage.r.toneMappingExposure); K.eye(c, u, this.look || 0, this.tilt || 0, tr); c.position.y += Math.sin(now * 60) * this.jolt * .06; c.rotation.z += Math.sin(now * 53) * this.jolt * .02; c.updateMatrixWorld(); K.mirrors(this.app.engine.stage, this.city.scene); return; }
    const e0 = Math.atan2(H - 1.7, D), far = Math.hypot(D, H - 1.7), el = Math.max(-.05, Math.min(1.42, e0 + (this.tilt || 0))), Dh = far * Math.cos(el), Hh = 1.7 + far * Math.sin(el), use = Math.max(0, 1 - Math.abs(wrap(this.look)) * 1.1 - Math.abs(this.tilt || 0) * 1.3); let px = tr.x - Math.cos(az) * Dh, pz = tr.z + Math.sin(az) * Dh; const t = this.view === 1 ? 1 : this.clear(tr.x, tr.z, px, pz); this.pull = lerp(this.pull ?? 1, t, 1 - Math.exp(-dt * (t < (this.pull ?? 1) ? 14 : 2.5))); px = lerp(tr.x, px, this.pull); pz = lerp(tr.z, pz, this.pull);
    const u = smooth(this.fly), hh = Hh + (1 - this.pull) * 3; const ix = tr.x + tr.fx * (tr.f.len * .5 + 3) - tr.fz * -5.5, iz = tr.z + tr.fz * (tr.f.len * .5 + 3) + tr.fx * -5.5; c.position.set(lerp(px, ix, u) + A.x, lerp(hh, 2.4, u) + Math.sin(now * 60) * this.jolt * .3, lerp(pz, iz, u) + A.z); const ah = (this.view === 1 ? 14 : 6 + Math.abs(tr.v) * .3) * use; if (M && this.fly > 0) { // the scene before ended in front of the truck: swing round it and carry on
      const at = (x, z) => [Math.atan2(-(x - tr.x) * tr.fz + (z - tr.z) * tr.fx, (x - tr.x) * tr.fx + (z - tr.z) * tr.fz), Math.hypot(x - tr.x, z - tr.z)], [a0, r0] = at(M.p[0], M.p[2]); let [a1, r1] = at(px, pz); if (a0 > 0 && a1 < 0) a1 += Math.PI * 2; else if (a0 < 0 && a1 > 0) a1 -= Math.PI * 2; const q = lerp(a1, a0, u), R = lerp(r1, r0, u), x = Math.cos(q) * R, z = Math.sin(q) * R; c.position.set(tr.x + tr.fx * x - tr.fz * z, lerp(hh, M.p[1], u), tr.z + tr.fz * x + tr.fx * z); return c.lookAt(lerp(tr.x + tr.fx * ah, M.l[0], u), lerp(this.view === 1 ? 0 : 1.7, M.l[1], u), lerp(tr.z + tr.fz * ah, M.l[2], u));
    } c.lookAt(tr.x + tr.fx * ah + A.x, this.view === 1 ? 0 : 1.7, tr.z + tr.fz * ah + A.z);
  }

  arrive(dt) {
    const s = this.stop, tr = this.truck; if (!s) return; const p = tr.parked(s.u.bay); this.near = Math.hypot(tr.x - s.u.bay.x, tr.z - s.u.bay.z) < 34; this.pk = p;
    if (p.in && p.straight && p.still) { this.unl += dt; if (this.unl > .5) { this.unl = 0; this.hand?.leave(); this.hand = new Handover(this, s); this.state = 'hand'; tr.v = 0; } } else this.unl = 0;
  }
  // The papers are signed (or the yard has them back): on to the next stop, home with the originals, or done.
  handed(s) {
    this.state = 'drive'; this.line = null; if (!s.back) this.app.toast(`${s.u.name}: ${t(s.done === 'late' ? 'v_late' : 'v_ontime')}`, s.done === 'late' ? 'bad' : 'good'); if (this.stop) return this.path(true); if (s.back || this.story) { this.state = 'hold'; setTimeout(() => { if (this.gone) return; this.state = 'drive'; this.finish(); }, 600); } else this.homeward(s);
  }
  async homeward(s) {
    this.state = 'hold'; const n = this.stops.length, T = this.chat = new Talk(this.app), ok = await T.run([{ who: 'dimas', via: 'radio', say: n > 1 ? [`All ${n} PODs are in. You still have the signed originals. Bring the truck back to the yard?`, `POD-nya udah masuk semua, ${n} dari ${n}. Surat jalan aslinya masih di kamu. Truknya dibawa balik ke pool?`] : ['The POD is in. You still have the signed original. Bring the truck back to the yard?', 'POD-nya udah masuk. Surat jalan aslinya masih di kamu. Truknya dibawa balik ke pool?'], pick: [{ say: ['On my way back', 'Siap, balik ke pool'] }, { say: ['I stop here', 'Selesai di sini aja'] }] }]); T.close(); this.chat = null; if (this.gone) return; this.state = 'drive';
    if (!ok || T.chose) return this.finish(); this.stops.push({ id: 'back', outlet: 'dc', back: true, cartons: 0, kg: 0, m3: 0, pay: 0, due: this.time + 70 + metres(s.u, DEPOT) * .2, u: DEPOT, done: null }); this.path(true);
  }
  draw() {
    const tr = this.truck, k = $('#kmh'); if (!k) return; k.textContent = Math.round(Math.abs(tr.v) * 3.6); $('#cp').textContent = Math.round(tr.care) + '%'; const g = $('#cg'); $('.bar i', g).style.width = tr.care + '%'; g.className = 'g' + (tr.care < 60 ? ' low' : tr.care < 85 ? ' mid' : '');
    if (!this.race) { const s = this.stop, sy = $('#sy'); if (s) { const left = s.due - this.time; $('#cur').innerHTML = `<div class="mut" style="font-size:14px">${t('v_stop')}</div><div class="cur">${s.back ? t('v_pool') : esc(s.u.name)}</div><div class="cd ${left < 12 ? 'low' : ''}">${left < 0 ? '−' : ''}${mmss(Math.abs(left))}</div>`; } $('#stl').innerHTML = this.stops.length > 1 ? this.stops.map((x) => `<li class="${x.done === 'ok' ? 'ok' : x.done || ''}"><span>${x.back ? t('v_pool') : esc(x.u.name)}</span><span>${x.done ? t(x.done === 'ok' ? 'v_ontime' : 'v_late') : mmss(Math.max(0, x.due - this.time))}</span></li>`).join('') : '';
      const p = this.pk, m = !s ? t('v_all') : p && p.in && p.straight && !p.still ? t('v_slow') : p && p.in && !p.straight ? t('v_straight') : p && p.in ? t('v_slow') : this.near ? t('v_bay') : ''; sy.hidden = !m || !!this.acc; sy.textContent = m; }
    this.minimap();
  }
  minimap() {
    const x = this.mm, S = 344, Z = .92, T = this.truck, B = this.baked, px = (a) => (a - T.x) * Z, pz = (b) => (b - T.z) * Z; x.save(); x.fillStyle = '#9cc7d3'; x.fillRect(0, 0, S, S); x.translate(S / 2, S / 2); x.drawImage(B.c, px(B.x0), pz(B.z0), B.c.width / B.k * Z, B.c.height / B.k * Z);
    if (this.line) { x.strokeStyle = '#ffb21a'; x.lineWidth = 9; x.lineJoin = x.lineCap = 'round'; x.beginPath(); x.moveTo(0, 0); const L = this.line, P = L.P, S0 = L.S; let on = false; for (let i = 0; i < P.length; i += 2) if (S0[i] > this.lineS + 4) { x.lineTo(px(P[i][0]), pz(P[i][1])); on = true; } if (on) x.stroke(); }
    const dot = (a, b, r, c) => { let u = px(a), v = pz(b); const l = Math.hypot(u, v), M = S / 2 - 16; if (l > M) { u *= M / l; v *= M / l; } x.beginPath(); x.arc(u, v, r, 0, 7); x.fillStyle = c; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); }; if (!this.race) for (const s of this.stops) dot(s.u.bay.x, s.u.bay.z, 9, s.done ? '#1b7f47' : s === this.stop ? '#d63c1f' : '#566a71'); this.race?.dots(dot);
    x.rotate(-T.ry); x.beginPath(); x.moveTo(16, 0); x.lineTo(-11, 11); x.lineTo(-5, 0); x.lineTo(-11, -11); x.closePath(); x.fillStyle = '#d63c1f'; x.fill(); x.lineWidth = 3; x.strokeStyle = '#fff'; x.stroke(); x.restore();
  }
  finish() {
    if (this.state !== 'drive') return; this.state = 'end'; ears.stop(); const L = this.stops.filter((s) => !s.back), home = this.stops.some((s) => s.back && s.done), n = L.length, ok = L.filter((s) => s.done === 'ok').length, otif = L.filter((s) => s.done === 'ok' && (!s.q || s.q.k === 'over' || s.q.k === 'seal')).length, claims = L.reduce((a, s) => a + (s.claim || 0), 0), cuts = L.reduce((a, s) => a + (s.cut || 0), 0), care = Math.round(this.truck.care), km = Math.round(this.truck.dist * KM * 10) / 10, v = FLEET[this.type], cost = Math.round(v.fixed + km * v.cost * 4), gross = L.reduce((a, s) => a + s.pay * (s.done === 'ok' ? 1 : .5), 0) * (.5 + care / 200), bonus = home ? Math.round(gross * .08) + 6 : 0, pay = Math.round(gross) + bonus - cuts - claims - this.fines, r = { drops: n, ontime: ok, otif, care, km, cost, pay, fill: this.fill };
    this.app.finished({ drops: n, ontime: ok, km, clean: care >= 95 ? 1 : 0, full: this.fill >= .8 ? 1 : 0, resto: this.stops.filter((s) => s.u.kind === 'resto').length, mall: this.stops.filter((s) => s.u.kind === 'mall').length }, 20 + n * 14 + ok * 16, 14 + Math.round(pay / 14)); sfx.win();
    const next = this.o.start === 'port' && this.type === 'trailer' ? 'box' : 'drive', show = () => this.app.sheet(`<h2>${t('dr_head', { a: ok, b: n })}</h2><div class="res"><div><b>${otif}/${n}</b><span>OTIF</span></div><div><b>${Math.round(this.fill * 100)}%</b><span>${t('dr_fill')}</span></div><div><b>${care}%</b><span>${t('dr_care')}</span></div><div><b>${money(cost / n)}</b><span>${t('dr_cpd')}</span></div><div><b>${num(km, 1)} km</b><span>${t('dr_km')}</span></div><div><b>${money(pay)}</b><span>${t('dr_pay')}</span></div></div><ul class="goals">${L.map((s) => `<li class="${s.done === 'ok' ? 'y' : 'n'}"><i>${s.done === 'ok' ? '✓' : '×'}</i><span>${esc(s.u.name)}, ${mmss(s.at)}${s.q ? `<small>${t('dh_' + s.q.k, { n: s.q.n })}, ${t('dh_' + s.how)}${s.claim ? `, −${money(s.claim)}` : s.cut > 0 ? `, −${money(s.cut)}` : s.cut < 0 ? `, +${money(-s.cut)}` : ''}</small>` : ''}</span></li>`).join('')}${home ? `<li class="y"><i>✓</i>${t('dh_home', { m: money(bonus) })}</li>` : ''}${this.fines ? `<li class="n"><i>×</i>${t('dr_fines', { m: money(this.fines), w: [...Object.entries(this.tickets), ...(this.fix ? [['fix', 1]] : [])].map(([k, n]) => `${t('fi_' + k)}${n > 1 ? ' ×' + n : ''}`).join(', ') })}</li>` : ''}</ul><div class="acts"><button class="btn" data-a="menu">${t('menu')}</button>${this.story ? '' : `<button class="btn" data-a="more">${t('o_new')}</button>`}${this.app.onward(next, true, this.story)}</div>`, (a) => { if (a === 'menu') this.app.menu(); else if (a === 'on') this.app.follow(next, this.story); else { this.seed = (this.seed * 31 + 7) >>> 0; this.app.hud.innerHTML = ''; this.place('cde', DEPOT.docks[2]); this.board(); } }, 'small');
    if (this.story) this.app.chapterEnd(this.story, r, show); else show();
  }
}
