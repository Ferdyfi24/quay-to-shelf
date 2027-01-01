// Starts the game, keeps the player's profile, and switches between the menu and the modes.
import { G } from './gfx/shared.js';
import { t, setLang, getLang } from './i18n.js';
import { $, $$, esc, icon } from './ui/dom.js';
import { mark } from './ui/brand.js';
import { sfx, wake, setSound } from './ui/sound.js';
import { ears } from './ui/hear.js';
import { music } from './ui/music.js';
import { Engine, guess } from './gfx/engine.js';
import { Pace } from './gfx/pace.js';
import { View } from './world/view.js';
import { Orbit, Spin } from './world/orbit.js';
import { Gestures } from './ui/input.js';
import { Flow } from './city/flow.js';
import v1 from './ai/model-v1.js';
import v2 from './ai/model-v2.js';
import { loadModel } from './ai/model.js';
import { LEVELS, dailyLevel } from './sim/levels.js';
import * as P from './profile.js';
import { DayClock } from './ui/day.js';
import { Jobs } from './ui/jobs.js';
import { Meter, bench } from './ui/meter.js';
import { CHAPTERS } from './story.js';
import { Talk } from './ui/talk.js';
import { Control } from './modes/control.js';
import { askName, door, enter } from './ui/lobby.js';
import { tag, readCode } from './net/names.js';

const MODES = { control: Control }, ON_PIER = new Set(['control', 'crane', 'fork']);                                // these use the working model on the pier
const LAZY = { drive: () => import('./modes/drive.js'), crane: () => import('./modes/crane.js'), fork: () => import('./modes/forklift.js'), harbour: () => import('./modes/harbour.js'), walk: () => import('./modes/walk.js'), tower: () => import('./modes/tower.js') };

// When you play freely, one job leads to the next: the box you lifted goes to the warehouse, from there onto a shelf, from there to a
// shop. way: the scene in between, see ways.js
const FORK = ['fork', { pallets: 6 }], CHAIN = {
  crane: { way: 'box', to: (b) => (b?.onto === 'fork' ? FORK : ['drive', { vehicle: 'trailer', start: 'port', orders: [{ outlet: 'dc', goods: ['electronics', 'shoes', 'clothing', 'toys'][Math.floor(Math.random() * 4)], cartons: 640, kg: 9200, m3: 29, due: 260, pay: 300 }] }]) },
  box: { way: 'shelf', to: () => FORK }, fork: { way: 'shops', to: () => ['drive', {}] }, drive: { way: 'desk', to: () => ['tower', {}] }, tower: { way: 'ship', to: () => ['crane', { boxes: 6 }] }, control: { way: 'shops', to: () => ['drive', {}] },
};

class App {
  constructor() {
    this.canvas = $('#c'); this.hud = $('#hud'); this.screen = $('#screen'); this.p = P.load(); this.q = new URLSearchParams(location.search);
    setLang(this.q.get('lang') || this.p.lang || (/^(id|ms)/i.test(navigator.language || '') ? 'id' : 'en')); setSound(this.p.sound); music.on = this.p.music !== false; this.veil(.02);
    addEventListener('pointerdown', wake); addEventListener('keydown', wake); this.screen.addEventListener('click', (e) => { const b = e.target.closest('[data-a]'); if (b && this.on && !b.disabled) this.on(b.dataset.a, b.dataset.v, b); });
  }
  veil(p, text = t('loading')) { const b = $('#boot'); if (p == null) { b.classList.add('gone'); return; } b.classList.remove('gone'); $('#bootmsg').textContent = text; b.style.setProperty('--p', Math.round(p * 100) + '%'); }
  async boot() {
    try {
      this.gfx = this.q.get('gfx') || this.p.gfx || guess(); const E = this.engine = new Engine(this.canvas, this.gfx, this.q.has('soft') ? this.q.get('soft') === '1' : null), v = this.view = new View(E), q = E.hi ? 'hi' : 'lo'; this.fixed = this.q.has('fix') && /^(127\.|localhost)/.test(location.hostname);
      // what is shown, and how much of it is really drawn: as much as this chip can do in time. Pictures a second count for more than sharpness in Standard
      this.top = Math.min(devicePixelRatio || 1, E.hi ? (E.soft ? 1.25 : 2) : 1.5); this.pace = new Pace({ goal: E.soft ? (E.hi ? 17 : 10.5) : 13.5, low: Math.min(this.top, .62), top: this.top, at: this.fixed ? this.top : this.p.res?.[q] ?? (E.soft ? this.top * .8 : this.top) }); this.dpr = this.pace.k; this.size(); addEventListener('resize', () => this.size()); this.veil(.04); const mood = this.q.has('at') ? +this.q.get('at') : hourNow();
      await E.load(mood, (p) => this.veil(.04 + p * .46)); this.models = { v1: loadModel(v1), v2: loadModel(v2) }; v.city = await E.city((p) => this.veil(.5 + p * .4)); await E.mood(mood); await v.city.warm(200, -640, async (p) => { this.veil(.9 + p * .1); await new Promise((r) => setTimeout(r, 0)); });
    } catch (e) { console.error(e); $('#bootmsg').textContent = t('nogl'); return; }
    this.meter = new Meter(this); if (this.p.fps || this.q.has('fps')) this.meter.toggle(true); addEventListener('keydown', (e) => { if (/INPUT/.test(e.target.tagName)) return; if (e.key === 'P' && e.shiftKey) bench(this); else if (e.key === 'F' && e.shiftKey) { this.p.fps = this.meter.toggle(); this.save(); } }); this.day = new DayClock(this); this.jobs = new Jobs(this); this.last = performance.now(); this.slow = .016; const loop = (n) => { requestAnimationFrame(loop); this.frame(n); }; requestAnimationFrame(loop);
    const m = this.q.get('mode'); if (m) await this.play(m, { level: this.q.get('level') || undefined, vehicle: this.q.get('v') || undefined, race: this.q.has('race'), light: this.q.get('light') || undefined }); else await this.menu(); setTimeout(() => this.veil(null), 80); if (m || this.q.has('fix')) return;
    // a friend's link goes straight to the room; whoever is new says their name first
    const c = readCode(this.q.get('room')); if (this.q.has('room')) { const u = new URL(location); u.searchParams.delete('room'); history.replaceState(null, '', u); } const go = () => (c ? enter(this, c) : this.mode?.reopen?.()); if (!this.p.name) askName(this, go); else if (c) go();
  }
  async town() { await this.view.stage(false); return this.view.city; }
  size() { this.view.size(innerWidth, innerHeight, this.dpr, this.top); this.mode?.resize?.(); }
  frame(n) {
    const dt = Math.min(.1, (n - this.last) / 1000); this.meter.frame(n - this.last); this.last = n; if (document.hidden) return; this.meter.begin();
    try { this.engine.weather.tick(dt); this.mode?.frame(dt, n / 1000); this.jobs.frame(dt); this.day.frame(dt); if (n > (this.beat || 0)) { this.beat = n + 260; music.feel(this.mode); music.duck(!!document.querySelector('.talk,.desk') || !!this.mode?.voice && !this.mode.voice.done || this.held); } } catch (e) { if (!this.oops) { this.oops = 1; console.error(e); } } this.meter.end();
    this.slow = this.slow * .95 + dt * .05; if (this.hold || this.fixed) return; const E = this.engine, M = this.meter, k = this.pace.step(M.fresh, n - (this.was ?? n)), q = E.hi ? 'hi' : 'lo'; this.was = n; this.pace.clock = !!M.ext; M.fresh = 0;
    if (k) { this.dpr = k; this.calm = k < (E.soft ? 1 : .8); this.size(); if (this.at) { (this.p.res ??= {})[q] = +k.toFixed(3); this.save(); } } else if (E.hi && E.soft && !this.told && this.pace.k <= this.pace.low && M.gpu > 48 && !this.busy()) { this.told = 1; this.toast(t('gfx_heavy'), '', [t('gfx_why'), () => this.heavy()]); }
  }
  heavy() { const m = this.mode; import('./ui/pages.js').then((p) => { if (this.mode === m && !this.busy()) { this.held = true; p.heavy(this, () => { this.held = false; this.closeSheet(); if (m.menu) m.draw(); }); } }); }
  save() { P.save(this.p); }
  busy() { return !!this.screen.innerHTML; }

  // ---- windows -------------------------------------------------------------------------------
  sheet(html, on, size = '') { this.screen.innerHTML = `<div class="veil"><div class="card sheet ${size}" role="dialog" aria-modal="true">${html}</div></div>`; this.on = on; $('.sheet button:not([disabled])', this.screen)?.blur(); }
  closeSheet() { this.screen.innerHTML = ''; this.on = null; }
  toast(text, kind = '', act = null) { const b = $('#toast'), d = document.createElement('div'); d.className = kind; d.textContent = text; if (act) { const k = document.createElement('button'); k.textContent = act[0]; k.onclick = () => { d.remove(); act[1](); }; d.append(k); } b.append(d); while (b.children.length > 3) b.firstChild.remove(); setTimeout(() => d.remove(), act ? 12000 : Math.max(2400, 1000 + text.length * 52)); }
  // Standard or Max HD. The city is built differently for each, so the page starts again.
  graphics(q) { if ((q === 'hi') === this.engine.hi) return; this.p.gfx = q; this.save(); const u = new URL(location); u.searchParams.delete('gfx'); u.searchParams.delete('mode'); location.replace(u); }
  pauseSheet(resume) { if (this.jobs.next) return this.jobs.sheet(resume); this.held = true; this.sheet(`<h2>${t('paused')}</h2><div style="display:grid;gap:10px"><button class="btn p" data-a="r">${t('resume')}</button><button class="btn" data-a="j">${t('jb_h')}</button><button class="btn" data-a="s">${t('sound')}: ${t(this.p.sound ? 'on' : 'off')}</button><button class="btn" data-a="b">${t('music')}: ${t(this.p.music === false ? 'off' : 'on')}</button><button class="btn" data-a="g">${t('gfx_to', { a: t(this.engine.hi ? 'gfx_hi' : 'gfx_lo'), b: t(this.engine.hi ? 'gfx_lo' : 'gfx_hi') })}</button><button class="btn" data-a="q">${t('jb_menu')}</button></div>`, (a) => { if (a === 'j') { sfx.tap(); this.jobs.sheet(resume); } else if (a === 'r') { this.held = false; this.closeSheet(); resume(); } else if (a === 's') { this.flipSound(); this.pauseSheet(resume); } else if (a === 'b') { this.flipMusic(); this.pauseSheet(resume); } else if (a === 'g') this.graphics(this.engine.hi ? 'lo' : 'hi'); else this.menu(); }, 'small'); }
  flipMusic() { this.p.music = this.p.music === false; this.save(); sfx.tap(); music.set(this.p.music); }
  flipSound() { this.p.sound = !this.p.sound; setSound(this.p.sound); this.save(); sfx.tap(); }

  // ---- going places --------------------------------------------------------------------------
  drop() { this.held = false; this.words?.cut(); this.words = null; ears.quiet(); this.canvas.classList.remove('slide'); this.closeSheet(); this.mode?.leave?.(); this.mode = null; this.hud.innerHTML = ''; $('#toast').innerHTML = ''; }
  async play(name, opts = {}) {
    this.drop(); this.jobs?.away(); this.at = opts.race ? 'race' : name === 'crane' && opts.together ? 'port' : name; music.place(name === 'harbour' || name === 'walk' ? 'menu' : opts.race ? 'race' : name); const key = this.turn = (this.turn || 0) + 1, wait = setTimeout(() => this.veil(.6), 160); try { let M = MODES[name]; if (!M) { M = MODES[name] = Object.values(await LAZY[name]())[0]; } if (this.turn !== key) return; await this.view.stage(ON_PIER.has(name)); if (this.turn !== key) return; this.mode = new M(this, opts); await this.mode.enter(); } finally { clearTimeout(wait); if (this.turn === key) this.veil(null); }
  }
  async menu() { this.drop(); this.jobs?.home(); this.at = null; music.place('menu'); this.turn = (this.turn || 0) + 1; this.mode = new Menu(this); await this.mode.enter(); }

  // ---- progress ------------------------------------------------------------------------------
  finished(stats, xp, coins) { P.count(this.p, stats); this.gain(xp, coins); }
  gain(xp, coins) { if (P.reward(this.p, xp, coins)) { this.toast(t('level', { n: P.levelOf(this.p.xp) }), 'up'); sfx.levelup(); } this.save(); }
  // black for a moment, between two places. The conversation stays on top of it.
  dip(on, ms = 260) { const d = $('#dip'); d.style.transitionDuration = ms + 'ms'; d.classList.toggle('on', on); return new Promise((ok) => setTimeout(ok, ms + 20)); }
  // A chapter begins with the way to it. link: straight from the last one, so the trip there is part of it. to: what comes after the scene
  async way(id, { link = false, title = '', no = '', foot = '', to }) {
    await this.dip(true, 220); this.drop(); this.jobs.away(); this.at = null; music.place('way'); const key = this.turn = (this.turn || 0) + 1, wait = setTimeout(() => { if (this.turn === key) this.veil(.6); }, 900); try { const [{ Bridge }, { WAYS }] = await Promise.all([import('./modes/bridge.js'), import('./ways.js')]); if (this.turn !== key) return; this.mode = new Bridge(this, { way: WAYS[id], link, title, no, foot, to: async (match, b) => { if (!match) await this.dip(true, 260); await to(match, b); this.dip(false, 420); } }); await this.mode.enter(); } catch (e) { console.error(e); if (this.turn === key) { await to(false); } } finally { clearTimeout(wait); if (this.turn === key) this.veil(null); this.dip(false, 300); }
  }
  startChapter(i, link = false) { const c = CHAPTERS[i], k = getLang() === 'id' ? 1 : 0; LAZY[c.mode]?.(); return this.way(c.id, { link, title: c.title[k], no: t('st_ch', { n: i + 1 }), foot: `${t('st_goal')}: ${c.goal[k]}`, to: (match) => this.play(c.mode, { ...c.opts, story: { i, c }, match }) }); }
  // the button for the next job, and what it does
  onward(k, main = true, story = null) { if (story) return this.p.chapter > story.i ? `<button class="btn p" data-a="on">${t('st_on')}</button>` : ''; return `<button class="btn ${main ? 'p' : ''}" data-a="on">${t('on_' + CHAIN[k].way)}</button>`; }
  follow(k, story = null) { sfx.tap(); if (story) return this.nextChapter(story.i); const c = CHAIN[k]; return this.way(c.way, { to: (match, b) => { const [m, o] = c.to(b); return this.play(m, { ...o, match }); } }); }
  nextChapter(i) { return i + 1 < CHAPTERS.length ? this.startChapter(i + 1, true) : this.way('end', { title: t('st_head'), no: t('title'), to: () => this.menu() }); }
  // The job is done. Somebody says so while the place is still on the screen, then it is up to you: on, once more, or a look at the numbers.
  async chapterEnd({ i, c }, result, more) {
    const ok = c.test(result), k = getLang() === 'id' ? 1 : 0, first = ok && this.p.chapter <= i, mode = this.mode; if (first) { this.p.chapter = i + 1; this.gain(c.xp, c.coins); } this.save(); ok ? sfx.win() : sfx.bad();
    const on = (a) => { sfx.tap(); if (a === 'm') this.menu(); else if (a === 'n') this.nextChapter(i); else if (a === 'a') this.startChapter(i); else if (a === 'r') more(); };
    if (!ok) return this.sheet(`<h2>${t('st_fail')}</h2><p class="mut">${t('st_goal')}: ${c.goal[k]}</p><div class="acts"><button class="btn" data-a="m">${t('menu')}</button>${more ? `<button class="btn" data-a="r">${t('st_more')}</button>` : ''}<button class="btn p" data-a="a">${t('again')}</button></div>`, on, 'small');
    const [who, en, id] = c.end, T = this.words = new Talk(this, { auto: true }); await T.run([{ who, say: [en, id], via: 'radio' }]); T.quiet(); if (this.mode !== mode) return; this.words = null;
    this.screen.innerHTML = `<div class="card endbar"><i>${icon('check')}</i><div><b>${t('st_done')}</b><span>${c.goal[k]}${first ? `. ${t('st_reward', { x: c.xp, c: c.coins })}` : ''}</span></div><div class="acts"><button class="btn" data-a="m">${t('menu')}</button>${more ? `<button class="btn" data-a="r">${t('st_more')}</button>` : ''}<button class="btn p" data-a="n">${t('st_on')}</button></div></div>`; this.on = on;
  }
  async sendScore(s) { this.lastScore = s; try { const { cloud } = await import('./net/cloud.js'); const r = await cloud.sendDaily(this.p, s); if (r?.rank) this.toast(t('sc_rank', { a: r.rank, b: r.of }), 'good'); } catch {} }
}

// The harbour itself, behind the menu and the story.
class Backdrop {
  constructor(app, light) { this.app = app; this.light = light; }
  async enter() {
    const app = this.app, v = app.view, E = app.engine, C = v.city; this.o = new Orbit({ fov: 40, at: { x: 168, y: 14, z: -775, d: 262 }, az: Math.PI + .5, el: .2 }); v.stage(false); const S = this.spin = new Spin(); this.hand = new Gestures(app.canvas, { down: () => S.down(), up: () => S.up(), drag: (dx, dy) => S.drag(dx, dy), twist: (a) => S.twist(a), zoom: (k) => S.zoom(k) }); this.flow = new Flow(C, E.hi ? 34 : 10, { x: 200, z: -590, radius: 215, seed: 5 }); v.borrow(C.scene, this.o.cam, () => (E.hi && !app.calm ? (G.uWet.value ? { y: 0, hide: C.wetStuff } : { y: -1.3, hide: [C.water] }) : null)); this.resize(); await E.mood(this.light);
  }
  resize() { const v = this.app.view, phone = v.w <= 620; if (!this.o) return; this.o.size(v.w, v.h); this.o.inset = phone ? { l: 0, r: 0, t: 0, b: this.menu ? v.h * .5 : 180 } : { l: this.menu ? Math.min(540, v.w * .55) * .8 : 0, r: 0, t: 0, b: this.menu ? 0 : 130 }; }
  frame(dt, now) { if (!this.o) return; const v = this.app.view, C = v.city, o = this.o; const S = this.spin.step(dt); o.az = Math.PI + .42 + Math.sin(now * .045) * .34 - S.y; o.el = Math.max(.03, Math.min(1.45, .17 + Math.sin(now * .031) * .05 + S.t)); if (S.idle > 9) S.home(dt, .8); this.far ??= o.goal.d; o.goal.d = this.far * S.z; o.update(dt); this.flow.step(dt, [], 200, -590, o.at); const p = o.cam.position; this.flow.draw(p.x, p.z); C.update(200, -640, p); C.flush(); v.render(now); ears.begin(o.cam, { focus: o.at, k: .55, vol: .45 }); ears.street(C, this.flow.cars, this.app.day.ear(), now); ears.end(now); }
  leave() { this.hand?.dispose(); this.flow?.dispose(); this.app.view.borrow(null); }
}
const hourNow = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };

class Menu extends Backdrop {
  constructor(app) { super(app, null); this.menu = true; }
  enter() { this.draw(); return super.enter(); }
  draw() {
    const { p } = this.app, lv = P.levelOf(p.xp), a = P.levelAt(lv), b = P.levelAt(lv + 1), n = p.chapter, all = n >= CHAPTERS.length, L = getLang() === 'id' ? 1 : 0, ready = P.ready(p);
    const mode = (k, ic) => `<button data-a="${k}">${icon(ic)}<b>${t('m_' + k)}</b><span>${t('m_' + k + '_s')}</span></button>`;
    this.app.screen.innerHTML = `<div class="menu"><header><div class="brand">${mark(104, { bg: null })}<div><h1>${t('title').replace(' ', '<br>')}</h1></div></div><div style="display:grid;gap:10px;justify-items:end"><div class="seg" role="group" aria-label="Language"><button data-a="lang" data-v="en" aria-pressed="${!L}">EN</button><button data-a="lang" data-v="id" aria-pressed="${!!L}">ID</button></div><div class="seg" role="group" aria-label="${t('gfx')}"><button data-a="gfx" data-v="lo" aria-pressed="${!this.app.engine.hi}">${t('gfx_lo')}</button><button data-a="gfx" data-v="hi" aria-pressed="${this.app.engine.hi}">${t('gfx_hi')}</button></div></div></header>
      <p class="pitch"><b>${t('tagline')}.</b> ${t('pitch')}</p>
      <div class="pl"><span class="lv">${t('level', { n: lv })}</span><div style="flex:1;display:grid;gap:6px;min-width:0"><button class="who" data-a="name">${p.name ? `<b>${esc(p.name)}</b><span class="tg">#${tag(p.id)}</span>` : `<b>${t('m_name')}</b>`}${icon('pen')}</button><div class="bar"><i style="width:${Math.round((p.xp - a) / (b - a) * 100)}%"></i></div></div><div style="text-align:right"><b class="disp" style="font-size:22px">${p.coins}</b><div style="font-size:14px;opacity:.85">${t('coins')}</div></div></div>
      <button class="big" data-a="${all ? 'chapters' : 'story'}"><b>${all ? t('m_story_done') : CHAPTERS[n].title[L]}</b><span>${all ? t('m_story') : t('m_story_s', { n: n + 1, m: CHAPTERS.length })}</span>${icon('arrow')}</button>
      <div class="modes">${mode('tower', 'tower').replace('<button', '<button class="hot"')}${mode('walk', 'walk').replace('<button', '<button class="hot"')}${mode('control', 'control')}${mode('drive', 'drive')}${mode('crane', 'crane')}${mode('fork', 'fork')}${mode('race', 'race')}${mode('port', 'port')}</div>
      <footer><button data-a="tasks">${t('m_tasks')}${ready ? `<span class="dot">${ready}</span>` : ''}</button><button data-a="chapters">${t('m_story')}</button><button data-a="harbour">${t('m_view')}</button><button data-a="board">${t('m_board')}</button><button data-a="about">${t('m_about')}</button><button data-a="music" aria-label="${t('music')}" title="${t('music')}" ${p.music === false ? 'class="off"' : ''}>${icon('note')}</button><button data-a="sound" aria-label="${t('sound')}" title="${t('sound')}">${icon(p.sound ? 'sound' : 'mute')}</button></footer></div>`;
    this.app.on = (x, v) => this.act(x, v);
  }
  async act(a, v) {
    const app = this.app; sfx.tap(); if (a === 'lang') { setLang(v); app.p.lang = v; app.save(); this.draw(); } else if (a === 'sound') { app.flipSound(); this.draw(); } else if (a === 'music') { app.flipMusic(); this.draw(); }
    else if (a === 'gfx') app.graphics(v);
    else if (a === 'story') app.startChapter(app.p.chapter); else if (a === 'tower' || a === 'walk') app.play(a); else if (a === 'control') this.week(); else if (a === 'drive') app.play('drive'); else if (a === 'crane') app.play('crane', { boxes: 6 }); else if (a === 'fork') app.play('fork', { pallets: 6 }); else if (a === 'race' || a === 'port') door(app, a, () => this.reopen()); else if (a === 'name') askName(app, () => this.reopen()); else if (a === 'harbour') app.play('harbour'); else if (a === 'tasks') this.tasks('day'); else if (a === 'chapters') this.chapters(); else if (a === 'about' || a === 'board') { const m = await import('./ui/pages.js'); a === 'about' ? m.about(app, () => this.reopen()) : m.board(app, () => this.reopen()); }
  }
  reopen() { this.app.closeSheet(); this.draw(); }
  week() {
    const p = this.app.p, card = (l) => { const s = p.stars[l.id] || 0; return `<button class="chap" data-a="lv" data-v="${l.id}"><span class="no" style="width:54px;font-size:19px">${t('d_' + l.id)}</span><span><b>${t('l_' + l.id)}</b><p>${t('l_' + l.id + '_n')}</p></span><span class="disp" style="font-size:20px;letter-spacing:2px;color:${s ? '#a86400' : '#b9c7c7'}">${'★'.repeat(s)}${'☆'.repeat(3 - s)}</span></button>`; };
    this.app.sheet(`<div class="top"><div><h2>${t('m_control')}</h2><p class="mut">${t('m_control_s')}</p></div><button class="x" data-a="x" aria-label="${t('close')}">${icon('cross')}</button></div><div>${card(dailyLevel(P.today()))}${LEVELS.map(card).join('')}</div>`, (a, v) => { if (a === 'x') this.reopen(); else this.app.play('control', { level: v }); });
  }
  chapters() {
    const n = this.app.p.chapter, L = getLang() === 'id' ? 1 : 0; this.app.sheet(`<div class="top"><h2>${t('m_story')}</h2><button class="x" data-a="x" aria-label="${t('close')}">${icon('cross')}</button></div><div>${CHAPTERS.map((c, i) => `<button class="chap ${i < n ? 'ok' : i === n ? 'now' : ''}" data-a="c" data-v="${i}" ${i > n ? 'disabled' : ''}><span class="no">${i + 1}</span><span><b>${c.title[L]}</b><p>${i > n ? t('st_locked') : c.goal[L]}</p></span><span class="mut">${i > n ? icon('lock') : i < n ? t('st_replay') : t('st_begin')}</span></button>`).join('')}</div>`, (a, v) => { if (a === 'x') this.reopen(); else this.app.startChapter(+v); });
  }
  tasks(span) {
    const p = this.app.p, all = P.tasks(p), s = all[span], h = P.leftIn(span), left = h < 48 ? t('k_left_h', { n: Math.max(1, Math.floor(h)) }) : t('k_left_d', { n: Math.floor(h / 24) });
    this.app.sheet(`<div class="top"><div><h2>${t('m_tasks')}</h2><p class="mut">${t('k_yours')}</p></div><button class="x" data-a="x" aria-label="${t('close')}">${icon('cross')}</button></div><div class="row sp"><div class="tabs">${['day', 'week', 'month'].map((k) => `<button data-a="tab" data-v="${k}" aria-pressed="${k === span}">${t('k_' + k)}</button>`).join('')}</div><span class="mut">${left}</span></div><div>${s.list.map((k, i) => { const n = P.progress(p, k), ok = n >= k.goal; return `<div class="task ${ok ? 'ok' : ''}"><div style="font-weight:600">${t(k.text, { n: k.goal })}</div><div style="grid-row:1/4;grid-column:2;display:grid;justify-items:end;gap:6px"><small>${t('st_reward', { x: k.xp, c: k.coins })}</small>${k.got ? `<span class="mut">${t('claimed')}</span>` : `<button class="btn ${ok ? 'p' : ''}" data-a="get" data-v="${i}" ${ok ? '' : 'disabled'}>${t('claim')}</button>`}</div><div class="bar"><i style="width:${n / k.goal * 100}%"></i></div><small>${n} / ${k.goal}</small></div>`; }).join('')}</div>`, (a, v) => { if (a === 'x') this.reopen(); else if (a === 'tab') this.tasks(v); else if (a === 'get') { const k = s.list[+v]; if (!k.got && P.progress(p, k) >= k.goal) { k.got = true; this.app.gain(k.xp, k.coins); sfx.coin(); } this.tasks(span); } });
    this.app.save();
  }
}

const app = new App(); window.game = app; requestAnimationFrame(() => setTimeout(() => app.boot(), 30));
