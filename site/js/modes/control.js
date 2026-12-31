// Control room: one shift, seen from the tower. The simulation runs in fixed ticks; this file draws it and passes on what the player taps.
import { t, num, money } from '../i18n.js';
import { $, $$, esc, clock, icon, compass } from '../ui/dom.js';
import { MiniMap } from '../ui/minimap.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { Gestures, Edge, dial } from '../ui/input.js';
import { Spin, Slide } from '../world/orbit.js';
import { UNIT, PIER } from '../world/view.js';
import { Actors } from '../world/actors.js';
import { TAGS, FOCUS, SHOPS, CRANE } from '../world/layout.js';
import { TPS, MIN_PER_TICK, STATIONS, ST, SHIFT, MONEY, STORES } from '../sim/config.js';
import { Sim } from '../sim/engine.js';
import { LEVELS, dailyLevel, makeScenario, attachScans } from '../sim/levels.js';
import { suggest, donor, autoplay } from '../sim/planner.js';
import { report } from '../sim/report.js';
import { scan } from '../ai/model.js';
import { paint, toRGBA, W, H, COLS } from '../ai/xray.js';
import { CARGO } from '../ai/cargo.js';
import { showReport } from '../ui/report.js';
import { today } from '../profile.js';

const T0 = { morning: 360, noon: 600, dusk: 840, night: 1320, dawn: 240, storm: 480 };           // clock at the start, in minutes
const CARDS = ['quay', 'yard', 'scan', 'rail', 'dry', 'check', 'inbound', 'pick', 'van'];
export const goods = (k) => t(CARGO[k].id);
const clampX = (x) => Math.max(-84, Math.min(80, x)), clampZ = (z) => Math.max(-58, Math.min(50, z));                 // how far the middle of the picture may go

const MOVE = Object.fromEntries(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].map((k) => [k, 1]));
export class Control {
  constructor(app, { level = 'mon', story = null, upgrades } = {}) {
    this.app = app; this.story = story; const L = this.L = level === 'daily' ? dailyLevel(today()) : LEVELS.find((l) => l.id === level), i = LEVELS.indexOf(L);
    // jumping ahead in the week still gives you the improvements you would have had
    const own = app.p.upgrades || [], base = L.upgrades || upgrades || (i > 0 ? LEVELS.slice(0, i).map((l, k) => own[k] || l.offer[0]) : []); this.level = L;
    this.scn = attachScans(makeScenario(L, base), app.models, scan); this.sim = new Sim(this.scn); this.acc = 0; this.speed = 1; this.paused = true; this.tick = 0; this.lastDom = 0; this.shown = null; this.fx = []; this.sel = null; this.hints = new Set(app.p.seen.hints ? Object.keys(app.p.seen.hints) : []); this.ended = false;
  }
  enter() {
    const v = this.app.view; v.borrow(null); this.ownClock = true; v.setLight(T0[this.scn.light] / 60, { rate: 0, rain: this.scn.light === 'storm' ? 1 : 0 }); this.actors = new Actors(v, this.sim); this.build(); this.resize(); v.look(...this.home, true);
    // slide, turn and zoom at once, nothing to switch: drag the ground, turn with the right button, or push against the edge of the screen
    const S = this.spin = new Spin(), L = this.slide = new Slide(0, (x, z) => this.shift(x, z)); v.az = .2; v.el = .8; this.keys = {}; this.app.canvas.classList.add('slide'); this.edge = new Edge(this.app.canvas, () => this.app.busy()); dial($('#cmp'), S, () => this.act('home'));
    this.g = new Gestures(this.app.canvas, { down: () => { S.down(); L.down(); }, up: () => { S.up(); L.up(); }, drag: (dx, dy, e) => this.pan(dx, dy, e), both: (dx, dy, e) => this.pan(dx, dy, e), other: (dx, dy) => S.drag(dx, dy), twist: (a) => S.twist(a), zoom: (k, x, y) => this.zoomTo(k, x, y), dbl: (x, y) => this.zoomTo(.45, x, y), tap: (x, y) => this.pickBox(x, y) });
    this.mini = new MiniMap($('#mini'), { w: 212, h: 136, area: [-64, -48, 66], go: (x, z) => { const g = v.goal; L.down(); L.up(); v.goal = { ...g, x: clampX(x), z: clampZ(z) }; this.pop(null); } });
    this.kd = (e) => this.key(e); this.ku = (e) => { delete this.keys[e.code]; }; addEventListener('keydown', this.kd); addEventListener('keyup', this.ku); this.brief();
  }
  leave() { this.actors.dispose(); this.g.dispose(); this.edge.dispose(); this.app.canvas.classList.remove('slide'); removeEventListener('keydown', this.kd); removeEventListener('keyup', this.ku); this.app.hud.innerHTML = ''; this.app.hud.onclick = null; for (const f of this.fx) f.el.remove(); this.app.view.inset = { l: 0, r: 0, t: 0, b: 0 }; }
  resize() {
    const v = this.app.view, w = v.w, h = v.h, phone = w <= 620, strip = $('.strip'), b = strip ? strip.offsetHeight + 16 : 150; v.inset = { l: 0, r: phone || w < 1180 ? 0 : 230, t: phone ? 120 : 64, b: phone ? b + 40 : b - 10 }; this.phone = phone;
    const fh = h - v.inset.t - v.inset.b, fw = w - v.inset.r, need = Math.max(122, 70 * fw / Math.max(120, fh)); this.home = phone ? [-22, -4, 66] : [4, -7, Math.min(190, need)]; if (!phone) v.look(...this.home); const m = $('#mini'); if (m) m.style.bottom = b + 6 + 'px';
  }

  // ---- screen --------------------------------------------------------------------------------
  build() {
    const L = this.level, s = this.sim, len = this.scn.length, hud = this.app.hud;
    const cell = (c) => { const n = ST[c]; if (c === 'scan') return `<div class="card st" data-c="scan"><button class="nm" data-a="focus" data-v="scan">${t('scan')}</button><div class="q"><b>0</b><span></span></div><div class="pips"></div><button class="one" data-a="desk">${t('s_open')}</button></div>`; if (c === 'rail') return `<div class="card st" data-c="rail"><button class="nm" data-a="focus" data-v="rail">${t('rail')}</button><div class="q"><b>0</b><span></span></div><div class="wag"></div><button class="one" data-a="send">${t('send')}</button></div>`;
      return `<div class="card st" data-c="${c}"><button class="nm" data-a="focus" data-v="${c}">${t(c)}</button><div class="q"><b>0</b><span>${t('waiting')}</span></div><div class="pips" aria-hidden="true"></div><div class="pm"><button data-a="less" data-v="${n}" aria-label="${t('less', { s: t(c) })}">−</button><button data-a="more" data-v="${n}" aria-label="${t('more', { s: t(c) })}">+</button></div></div>`; };
    hud.innerHTML = `<div class="hudtop"><div class="card clock"><div class="row sp"><b class="n" id="ck">00:00</b><span>${t('d_' + L.id)}. ${t('l_' + L.id)}</span></div><div class="line" id="ln">${(this.scn.timetable || []).map((x) => `<s style="left:${x / len * 100}%"></s>`).join('')}${this.scn.boxes.map((b, i) => `<i data-i="${i}" style="left:${b.due / len * 100}%"></i>`).join('')}<u></u></div></div>
      <div class="card kpis"><div><b id="k1">0/${this.scn.boxes.length}</b><span>${t('shelf')}</span></div><div id="ky"><b id="k2">0%</b><span>${t('yard_full')}</span></div></div>
      <div class="card ctl"><button data-a="pause" aria-label="${t('paused')}">${icon('pause')}</button>${[1, 2, 4].map((n) => `<button data-a="speed" data-v="${n}" aria-pressed="${n === 1}">${n}×</button>`).join('')}<span class="sep"></span><button id="cmp" aria-label="${t('v_dial')}" title="${t('v_dial')}">${compass()}</button><button data-a="menu" aria-label="${t('menu')}">${icon('menu')}</button></div></div>
      <section class="card scan" id="scan"><div class="row sp"><h3>${t('s_title')}</h3><span class="tagv" id="mv"></span><span class="mut" id="dq" style="margin-left:auto"></span></div><div><div class="pic"><canvas id="xr" width="${W * 2}" height="${H * 2}"></canvas><div id="odds"></div></div><div class="cols" id="cols">${'<i></i>'.repeat(COLS)}</div></div><div id="say" class="mut">${t('s_idle')}</div><dl id="dl"></dl><div class="two" id="two" hidden><button class="btn go" data-a="go">${t('s_go')}</button><button class="btn stop" data-a="inspect">${t('s_check')}</button></div><label class="thr"><span>${t('s_auto')}</span><input type="range" id="thr" min="30" max="99" value="${s.threshold}"><b id="thv">${s.threshold}%</b></label><div id="rt"></div></section>
      <div class="strip">${CARDS.map(cell).join('')}</div><div class="card" id="mini" title="${t('v_mini')}"></div><div id="pins"></div><div id="extra"></div>`;
    hud.onclick = (e) => { const b = e.target.closest('[data-a]'); if (b) this.act(b.dataset.a, b.dataset.v, b); }; $('#thr').oninput = (e) => { this.sim.act({ a: 'thr', v: +e.target.value }); $('#thv').textContent = this.sim.threshold + '%'; };
    this.cells = Object.fromEntries($$('.st').map((e) => [e.dataset.c, { el: e, q: $('.q b', e), s: $('.q span', e), p: $('.pips,.wag', e), more: $('[data-a=more]', e), less: $('[data-a=less]', e), one: $('.one', e) }]));
    this.dots = $$('#ln i'); this.now = $('#ln u'); this.pins = {}; if (!this.phone) for (const c of CARDS) { const d = document.createElement('div'); d.className = 'pin'; d.innerHTML = `${t(c)}<b></b>`; $('#pins').append(d); this.pins[c] = d; }
    $('#scan').addEventListener('click', (e) => { if (!e.target.closest('button,input')) $('#scan').classList.toggle('open'); }); this.xr = $('#xr').getContext('2d'); this.draw(true);
  }
  brief() {
    const L = this.level, g = L.goal, st = this.story, up = this.scn.upgrades;
    this.app.sheet(`<div class="top"><div><h2>${t('l_' + L.id)}</h2><div class="chips" style="margin-top:8px"><span class="chip a">${t('d_' + L.id)} ${clock(T0[L.light])}</span><span class="chip">${t('b_boxes', { n: L.boxes })}</span><span class="chip">${t('b_crew', { n: L.crew.reduce((a, b) => a + b, 0) })}</span></div></div><button class="x" data-a="quit" aria-label="${t('close')}">${icon('cross')}</button></div><p>${t('l_' + L.id + '_d')}</p><div class="two"><div><h3>${t('b_goal')}</h3><ul class="goals" style="margin-top:8px"><li><i></i>${t('g_otif', { n: g.otif })}</li><li><i></i>${t('g_safe')}</li><li><i></i>${t('g_dwell', { n: num(g.dwell, 1) })}</li></ul></div><div><h3>${t('b_inst')}</h3><div class="chips" style="margin-top:8px">${up.length ? up.map((u) => `<span class="chip">${t('u_' + u)}</span>`).join('') : `<span class="mut">${t('b_none')}</span>`}</div></div></div><div class="acts"><button class="btn p" data-a="begin">${t('b_start')}</button></div>`, (a) => { if (a === 'begin') { this.app.closeSheet(); this.paused = false; if (!this.app.p.seen.slide) { this.app.p.seen.slide = 1; this.app.save(); this.app.toast(t(matchMedia('(hover:hover) and (pointer:fine)').matches ? 'v_free' : 'v_freet')); } ears.horn('ship', ...this.actors.spot('ship')); if (L.id === 'mon') this.hint('h1', '.strip', true); } else if (a === 'quit') this.app.menu(); }, 'small');
  }

  // ---- input ---------------------------------------------------------------------------------
  act(a, v, el) {
    const s = this.sim;
    if (a === 'more' || a === 'less') {
      const n = +v, m = a === 'more' ? { a: 'crew', from: donor(s, n), to: n } : { a: 'crew', from: n, to: -1 };
      if (m.from != null && s.act(m)) { sfx.hop(); this.app.toast(t('moved', { a: m.from < 0 ? t('standby') : t(STATIONS[m.from]), b: m.to < 0 ? t('standby') : t(STATIONS[m.to]) })); if (this.phone && a === 'more') this.focus(STATIONS[n]); } else if (a === 'more') this.app.toast(t('full_eq', { s: t(STATIONS[n]) }));
      if (a === 'more') this.clearHint('h2'); this.clearHint('h4'); this.draw(true);
    } else if (a === 'focus') { sfx.tap(); this.focus(v); } else if (a === 'home') { sfx.tap(); this.app.view.look(...this.home); this.back = 1; this.slide.reset(); }
    else if (a === 'send') { if (s.act({ a: 'send' })) ears.horn('loco', ...this.actors.spot('train')); }
    else if (a === 'pause') { this.paused = !this.paused; sfx.tap(); this.draw(true); }
    else if (a === 'speed') { this.speed = +v; this.paused = false; for (const b of $$('[data-a=speed]')) b.setAttribute('aria-pressed', b === el); this.draw(true); }
    else if (a === 'go' || a === 'inspect') this.decide(a === 'go' ? 1 : 2);
    else if (a === 'desk') { this.focus('scan'); $('#scan').classList.toggle('open'); }
    else if (a === 'retrain') { if (s.act({ a: 'retrain' })) sfx.ok(); this.draw(true); }
    else if (a === 'prio') { const b = s.boxes[+v]; if (s.act({ a: 'prio', id: b.id })) sfx.tap(); else this.app.toast(t('first_max')); this.pop(null); }
    else if (a === 'popx') this.pop(null); else if (a === 'hint') this.clearHint(v, true);
    else if (a === 'menu') { this.paused = true; this.app.pauseSheet(() => { this.paused = false; }); }
  }
  key(e) { if (this.app.busy() || /INPUT/.test(e.target.tagName)) return; if (MOVE[e.code]) { e.preventDefault(); this.keys[e.code] = 1; return; } const n = '1234567'.indexOf(e.key); if (n >= 0) this.act(e.shiftKey ? 'less' : 'more', n); else if (e.code === 'Space') { e.preventDefault(); this.act('pause'); } else if (e.key === 't') this.act('send'); else if (e.key === 'g') this.decide(1); else if (e.key === 'r') this.decide(2); else if (e.key === 'Escape') this.act('menu'); }
  decide(v) { const b = this.desk(); if (!b || !this.sim.act({ a: 'desk', id: b.id, v })) return; v === 1 ? sfx.ok() : sfx.clunk(); this.shown = null; this.clearHint('h3'); this.draw(true); }
  desk() { let n = null; for (const b of this.sim.boxes) if (b.st === 'hold' && !b.decided && (!n || b.t0 < n.t0)) n = b; return n; }
  focus(c) { const f = FOCUS[c]; if (!f) return; const w = this.phone ? f[2] * .92 : Math.max(70, f[2] * 1.7); this.app.view.look(f[0], f[1], w); }
  // The ground sticks to the finger. Close to the horizon that would mean kilometres, so there it moves by the size of the picture.
  pan(dx, dy, e) {
    const v = this.app.view, a = v.ground(e.clientX - dx, e.clientY - dy), b = v.ground(e.clientX, e.clientY), k = v.at.wide / Math.max(80, v.w); let mx = a.x - b.x, mz = a.z - b.z; if (!(Math.hypot(mx, mz) < Math.hypot(dx, dy) * k * 4)) { const c = Math.cos(v.az), s = Math.sin(v.az), p = -dx * k, q = -dy * k * 2.2; mx = p * c + q * s; mz = -p * s + q * c; }
    this.slide.by(mx, mz); this.pop(null);
  }
  shift(mx, mz) { const v = this.app.view, g = v.goal, x = clampX(g.x + mx), z = clampZ(g.z + mz); v.at.x += x - g.x; v.at.z += z - g.z; v.goal = { ...g, x, z }; }
  // towards what is under the pointer
  zoomTo(k, px, py) { const v = this.app.view, g = v.goal, w = Math.max(7, Math.min(this.home[2] * 1.3, g.wide * k)), q = w / g.wide, p = v.ground(px, py), near = Math.hypot(p.x - g.x, p.z - g.z) < g.wide * .7; v.look(near ? clampX(p.x + (g.x - p.x) * q) : g.x, near ? clampZ(p.z + (g.z - p.z) * q) : g.z, w); this.pop(null); }
  // what the hands, the keys and the edge of the screen do to the view, every frame
  steer(dt) {
    const v = this.app.view, S = this.spin.step(dt), K = this.keys, on = (a, b) => (K[a] || K[b] ? 1 : 0), E = this.edge.step(dt) || [0, 0], x = on('KeyD', 'ArrowRight') - on('KeyA', 'ArrowLeft') + E[0], y = on('KeyS', 'ArrowDown') - on('KeyW', 'ArrowUp') + E[1], q = (K.KeyE ? 1 : 0) - (K.KeyQ ? 1 : 0), c = Math.cos(v.az), s = Math.sin(v.az), r = v.at.wide * .75 * dt; if (q) S.gy -= q * dt * 1.7;
    if (x || y) { this.shift((x * c + y * s) * r, (-x * s + y * c) * r); this.slide.reset(); if (this.popped) this.pop(null); } else this.slide.step(dt, v.at.wide * .004);
    v.az -= S.a; v.el = Math.max(.045, Math.min(1.52, v.el + S.b)); if (S.on || q) this.back = 0; if (this.back) { const k = 1 - Math.exp(-dt * 5), d = Math.atan2(Math.sin(.2 - v.az), Math.cos(.2 - v.az)); v.az += d * k; v.el += (.8 - v.el) * k; S.vy = S.vt = 0; if (Math.abs(d) < .004 && Math.abs(v.el - .8) < .004) this.back = 0; }
    const n = $('#needle'); if (n && Math.abs(v.az - (this.shownAz ?? 9)) > .01) { this.shownAz = v.az; n.style.transform = `rotate(${(v.az * 57.2958).toFixed(1)}deg)`; }
  }
  pickBox(x, y) { let best = null, d = 30; for (const b of this.sim.boxes) { const w = this.actors.where[b.id]; if (!w.on || b.out) continue; const p = this.app.view.project(w.x, w.y + .5, w.z), e = Math.hypot(p.x - x, p.y - y); if (e < d) { d = e; best = b; } } this.pop(best, x, y); }
  pop(b, x, y) {
    const e = $('#extra'); if (!e) return; this.popped = !!b; if (!b) { e.innerHTML = ''; return; } const T = T0[this.scn.light], v = this.app.view; sfx.tap();
    e.innerHTML = `<div class="card pop" style="left:${Math.max(8, Math.min(v.w - 258, x + 14))}px;top:${Math.max(80, Math.min(v.h - 240, y - 60))}px"><div class="row sp"><b>${esc(b.no)}</b><button class="x" style="width:36px;height:36px" data-a="popx" aria-label="${t('close')}">${icon('cross')}</button></div><div>${goods(b.declared)}, ${num(b.declaredKg / 1000, 1)} t</div><div class="mut">${t('due', { t: clock(T + b.due * MIN_PER_TICK) })}</div>${['pick', 'stage', 'van', 'gone'].includes(b.st) ? '' : `<button class="btn t" data-a="prio" data-v="${b.id}">${t(b.prio ? 'unfirst' : 'first')}</button>`}</div>`;
  }

  // ---- hints ---------------------------------------------------------------------------------
  hint(k, anchor, stop) { if (this.hints.has(k) || $('.hint')) return; this.hints.add(k); (this.app.p.seen.hints ??= {})[k] = 1; this.app.save(); if (stop) { this.paused = true; this.held = true; } const d = document.createElement('div'); d.className = 'hint'; d.dataset.h = k; d.innerHTML = `<div>${t(k)}</div><button class="btn" data-a="hint" data-v="${k}">${t('ok')}</button>`; this.app.hud.append(d); }
  clearHint(k, force) { const h = $('.hint'); if (!h || (h.dataset.h !== k && !force)) return; h.remove(); if (this.held) { this.held = false; this.paused = false; } }
  coach() {
    if (!['mon', 'tue'].includes(this.level.id)) return; const s = this.sim, q = s.queues(); this.tip = s.t % 6 ? this.tip : suggest(s)?.to ?? -1;
    if (s.t > 130 && q[ST.yard] >= 2) this.hint('h2', '.strip'); if (this.desk()) this.hint('h3', '.scan', true); if (s.ships[0].st === 'out' && s.crew[0] > 0) this.hint('h4', '.strip'); if (s.t > 420 && s.loading()?.cars.filter((x) => x !== null).length >= 2) this.hint('h5', '.strip');
  }

  // ---- loop ----------------------------------------------------------------------------------
  frame(dt, now) {
    const s = this.sim, v = this.app.view;
    if (!this.paused && !s.over) { this.acc += dt * TPS * this.speed; let n = 0; while (this.acc >= 1 && n++ < 16 && !s.over) { s.step(); this.acc -= 1; this.coach(); } if (n > 15) this.acc = 0; this.news(); }
    this.app.engine.weather.hour = ((T0[this.scn.light] + (s.t + Math.min(1, this.acc)) * MIN_PER_TICK) / 60) % 24; this.steer(dt); v.update(dt); this.actors.update(this.paused ? this.acc : Math.min(.999, this.acc), now, dt * (this.paused ? .4 : this.speed)); v.render(now); this.actors.hear(now, this.paused);
    if (now - this.lastDom > .1) { this.lastDom = now; this.draw(); } if (now - (this.lastMap || 0) > .05) { this.lastMap = now; this.radar(now); }
    for (const c in this.pins) { const p = v.project(...TAGS[c]), e = this.pins[c], off = !p.on; if (off !== !!e.off) { e.off = off; e.style.visibility = off ? 'hidden' : ''; } e.style.left = p.x + 'px'; e.style.top = p.y + 'px'; }
    if (s.over && !this.ended) { this.ended = true; setTimeout(() => this.finish(), 900); }
  }
  // the small map: ships, cranes, every container on its way, a ring where work piles up, and the piece you are looking at
  radar(now) {
    if (this.phone || !this.mini.c.offsetWidth) return; const v = this.app.view, m = this.mini.begin(), A = this.actors, beat = (now * 1.4) % 1; for (const s of A.ships) if (s.visible) m.hull(s.position.x, s.position.z, 8.6, 58, '#7a2c36'); for (const c of A.cranes) m.box(CRANE.x - 6, c.position.z, 24, 1.5, '#c8402f');
    for (const b of this.sim.boxes) { const w = A.where[b.id]; if (!w.on || b.out) continue; const ask = b.st === 'hold' && !b.decided; m.dot(w.x, w.z, ask ? 2.6 : 1.9, ask ? '#d63c1f' : b.prio ? '#ffb21a' : '#14252b'); } for (const c in this.cells) { const k = this.cells[c].el.className, hot = k.includes('h2') ? '#d63c1f' : k.includes('h1') ? '#e79a12' : ''; if (hot) m.dot(TAGS[c][0], TAGS[c][2], 4 + beat * 6, hot, 1.8 * (1 - beat) + .4); }
    m.view(v.cam, v.w, v.h, v.inset, { unit: UNIT, ox: PIER.x, oz: PIER.z, y: PIER.y });
  }
  news() {
    const s = this.sim, a = this.app, A = this.scn.stops || []; for (const x of A) { const on = s.closed(x.s, s.t); if (on !== !!x.on) { x.on = on; a.toast(on ? t(x.s === 'quay' ? 'ev_stopq' : 'ev_stops') : t('ev_go'), on ? 'bad' : 'good'); if (on) sfx.alarm(); } }
    if (s.yor() > s.cfg.crowded && s.cfg.reshuffle > 1 && !this.warned) { this.warned = true; a.toast(t('ev_yard'), 'bad'); }
    for (const e of s.events.splice(0)) {
      const b = e.id != null ? s.boxes[e.id] : null, shop = b && [SHOPS[b.store], 7.5, 12];
      if (e.type === 'ontime') { this.pay(shop, '+' + money(MONEY.onTime)); sfx.coin(); this.dot(b, 'ok'); } else if (e.type === 'late') { this.pay(shop, t('late') + ' +' + money(MONEY.late), 'mid'); this.dot(b, 'late'); }
      else if (e.type === 'missed') { a.toast(t('ev_missed', { m: money(MONEY.fine) }), 'bad'); this.pay(shop, money(-MONEY.fine), 'bad'); sfx.bad(); this.dot(b, 'bad'); } else if (e.type === 'spoiled') { a.toast(t('ev_spoiled'), 'bad'); sfx.bad(); this.dot(b, 'bad'); }
      else if (e.type === 'seized') { a.toast(b.hidden != null ? t('ev_seized', { x: goods(b.hidden), y: goods(b.main) }) : t('ev_seized2', { x: goods(b.main), y: goods(b.declared) }), 'good'); this.pay([51, 6, -14], '+' + money(MONEY.seized)); sfx.win(); this.dot(b, 'ok'); }
      else if (e.type === 'cleared') a.toast(t('ev_cleared')); else if (e.type === 'scanned') { sfx.beep(); this.look(b); } else if (e.type === 'trainOut') ears.horn('loco', ...this.actors.spot('train')); else if (e.type === 'sail' || e.type === 'berth' && e.ship) ears.horn('ship', ...this.actors.spot('ship')); else if (e.type === 'v2') { a.toast(t('s_v2'), 'good'); sfx.levelup(); }
    }
  }
  dot(b, c) { this.dots[b.id].className = c; }
  pay(at, text, c = '') { const p = this.app.view.project(...at); if (p.x < 0 || p.x > this.app.view.w || p.y < 60) return; const d = document.createElement('div'); d.className = 'fx ' + c; d.textContent = text; d.style.left = p.x + 'px'; d.style.top = p.y + 'px'; document.body.append(d); const f = { el: d }; this.fx.push(f); setTimeout(() => { d.remove(); this.fx.splice(this.fx.indexOf(f), 1); }, 1800); }

  // Shows a scan: the picture sweeps in, then the model's reading on top of it.
  look(b) { if (this.shown && this.shown.ask && !this.shown.b.decided) return; this.show(b, !b.decided); }
  show(b, ask) {
    if (this.shown?.b === b && this.shown.ask === ask) return; const again = this.shown?.b === b; this.shown = { b, ask };
    if (!again) { const p = paint(b.spec, 2), im = this.xr.createImageData(W * 2, H * 2); toRGBA(p, im.data); this.xr.putImageData(im, 0, 0); const cv = this.xr.canvas; cv.style.animation = 'none'; cv.animate?.([{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 420, easing: 'linear' }); }
    const v = b.ai[b.model]; $('#odds').innerHTML = v.odd.filter((o) => o.c1 - o.c0 > 1 || o.p > 60).map((o) => `<div class="odd${o.c0 > 9 ? ' r' : ''}" style="left:${o.c0 / 16 * 100}%;width:${(o.c1 - o.c0) / 16 * 100}%"><span>${goods(o.cls)} ${o.p}%</span></div>`).join('');
    $$('#cols i').forEach((e, i) => { const c = v.cols[i]; e.className = c.cls === 0 ? '' : c.cls === b.declared ? 'y' : 'n'; });
    const off = Math.round((b.kg / b.declaredKg - 1) * 100), top = v.odd.slice().sort((x, y) => (y.c1 - y.c0) - (x.c1 - x.c0))[0];
    $('#say').innerHTML = `<b class="disp" style="font-size:18px;color:var(--ink)">${esc(b.no)}</b> ${t('s_match', { n: b.match })}. ${ask ? `<b style="color:var(--stop)">${t('s_yours')}</b>` : `<b style="color:var(--go)">${t('s_released')}</b>`}`;
    $('#dl').innerHTML = `<div><dt>${t('s_papers')}</dt><dd>${goods(b.declared)}</dd></div><div><dt>${t('s_sees')}</dt><dd class="${top ? 'bad' : ''}">${top ? goods(top.cls) : t('s_as')}</dd></div><div><dt>${t('s_weight')}</dt><dd class="${Math.abs(off) > 4 ? 'bad' : ''}">${num(b.kg / 1000, 1)} t (${off > 0 ? '+' : ''}${off}%)</dd></div>`;
    $('#two').hidden = !ask; $('#scan').classList.toggle('ask', ask);
  }

  draw(force) {
    const s = this.sim, C = this.cells, T = T0[this.scn.light], q = s.queues(), f = this.scn.length; if (!C) return;
    $('#ck').textContent = clock(T + s.t * MIN_PER_TICK); this.now.style.left = Math.min(100, s.t / f * 100) + '%'; const done = s.boxes.filter((b) => b.out === 'ontime' || b.out === 'late').length; $('#k1').textContent = `${done}/${s.boxes.length}`; const y = Math.round(s.yor() * 100); $('#k2').textContent = y + '%'; $('#ky').classList.toggle('hot', y > 65);
    STATIONS.forEach((n, i) => {
      const c = C[n], w = s.active(i), here = s.crew[i], come = s.coming(i), cap = s.cfg.max[i], load = q[i] / Math.max(.6, here); if (c.q.textContent !== String(q[i])) c.q.textContent = q[i]; c.el.className = 'card st' + (q[i] >= 3 && load >= 3 ? ' h2' : q[i] >= 2 && load >= 1.6 ? ' h1' : '');
      const key = w + '/' + here + '/' + come; if (c.key !== key) { c.key = key; let h = ''; for (let k = 0; k < cap; k++) h += `<i class="${k < w ? 'w' : k < here ? 'f' : k < here + come ? 'c' : ''}"></i>`; c.p.innerHTML = h; } c.more.disabled = s.planned(i) >= cap; c.less.disabled = s.staying(i) <= 0; c.more.classList.toggle('tip', this.tip === i && !this.paused);
    });
    const ask = s.boxes.filter((b) => b.st === 'hold' && !b.decided), d = this.desk(), sc = C.scan; sc.q.textContent = s.lane.filter((x) => x !== null).length + s.portal.filter((x) => x !== null).length + ask.length; sc.s.textContent = t('waiting'); sc.one.textContent = ask.length ? t('desk_n', { n: ask.length }) : t('desk_0'); sc.one.classList.toggle('on', ask.length > 0); sc.el.classList.toggle('h2', ask.length > 1); $('#dq').textContent = ask.length ? t('s_queue', { n: ask.length }) : '';
    if (d && (!this.shown || !this.shown.ask || this.shown.b.decided)) this.show(d, true); if (!d && this.shown?.ask) { const b = this.shown.b; this.shown = null; if (b.match != null) { $('#two').hidden = true; $('#scan').classList.remove('ask'); } }
    const n = s.loading(), on = n ? n.cars.filter((x) => x !== null).length : 0, r = C.rail; r.q.textContent = s.boxes.filter((b) => b.st === 'hold' && b.decided).length; r.s.textContent = t('waiting'); r.p.innerHTML = Array.from({ length: s.cfg.wagons }, (_, i) => `<i class="${i < on ? 'y' : ''}"></i>`).join(''); const nx = this.scn.timetable?.find((x) => x > s.t); r.one.textContent = !n ? t('train_away') : this.scn.timetable && nx ? t('next_train', { t: clock(T + nx * MIN_PER_TICK) }) : t('send'); r.one.disabled = !n || !on || n.go;
    const mv = $('#mv'); mv.textContent = t('s_model', { v: s.model }); mv.classList.toggle('new', s.model === 'v2' && this.scn.retrain);
    if (this.scn.retrain) { const left = s.retrainAt ? Math.ceil((s.retrainAt - s.t) / TPS) : 0, h = s.model === 'v2' ? '' : s.retrainAt ? `<div class="mut">${t('s_training', { n: left })}</div>` : s.labels >= s.cfg.labels ? `<button class="btn t w" data-a="retrain">${t('s_retrain')}</button>` : `<div class="mut">${t('s_labels', { a: s.labels, b: s.cfg.labels })}</div>`; const e = $('#rt'); if (this.rt !== h) e.innerHTML = this.rt = h; }
    if (!this.phone) for (const c of CARDS) { const v = c === 'scan' ? +sc.q.textContent : c === 'rail' ? on : q[ST[c]], e = $('b', this.pins[c]), x = v ? String(v) : ''; if (e.textContent !== x) e.textContent = x; }
    const pb = $('[data-a=pause]'); if (force && pb) pb.setAttribute('aria-pressed', this.paused);
  }

  finish() {
    const r = report(this.sim); r.retrained = this.sim.model === 'v2' && this.scn.retrain; const planner = report(autoplay(new Sim(this.scn))); sfx.win();
    this.app.finished({ shifts: 1, shelf: r.count.ontime, caught: r.count.seized }, 60 + r.stars.filter(Boolean).length * 30, 40 + r.stars.filter(Boolean).length * 20);
    if (this.story) return this.app.chapterEnd(this.story, r, () => showReport(this, r, planner)); showReport(this, r, planner);
  }
}
