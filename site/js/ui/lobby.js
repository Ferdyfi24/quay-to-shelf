// The way into a room: a quick open game, a room of your own with a code for friends, or a friend's code.
// Also the card where players pick their name.
import { t, getLang } from '../i18n.js';
import { $, esc, icon } from './dom.js';
import { sfx } from './sound.js';
import { join } from '../net/room.js';
import { clean, nick, tag, newCode, readCode } from '../net/names.js';
import { SUPABASE_URL } from '../net/config.js';

const HOME = 'https://quay-to-shelf.pages.dev/', here = () => (/(^|\.)pages\.dev$|^localhost$|^127\./.test(location.hostname) ? location.origin + location.pathname : HOME);
const can = () => !!SUPABASE_URL || new URLSearchParams(location.search).has('tabs'), who = (p) => `${esc(p.name)} <small class="tg">#${tag(p.id)}</small>`;
const TITLE = { race: 'm_race', port: 'm_port' }, SEATS = { race: 4, port: 3 }, play = (app, kind, code) => (kind === 'race' ? app.play('drive', { race: true, code }) : app.play('crane', { boxes: 6, together: true, code }));
export const enter = (app, code) => play(app, code[0] === 'P' ? 'port' : 'race', code);

// ---- the name ----------------------------------------------------------------------------------
const A = [['Night', 'Quay', 'Captain', 'Diesel', 'Pallet', 'Harbour', 'Lucky', 'Rapid'], ['Sopir', 'Juragan', 'Kapten', 'Mandor', 'Raja', 'Jagoan', 'Bos', 'Anak']], B = [['Runner', 'Boss', 'Fox', 'Driver', 'Pilot', 'Tiger', 'Hauler', 'Otter'], ['Subuh', 'Priok', 'Dermaga', 'Palet', 'Kargo', 'Sunter', 'Solar', 'Ancol']];
const invent = () => { const L = getLang() === 'id' ? 1 : 0, r = (a) => a[Math.floor(Math.random() * a.length)]; return `${r(A[L])} ${r(B[L])}`; };
export function askName(app, done) {
  const p = app.p, first = !p.name; app.sheet(`<div class="top"><div><h2>${t(first ? 'nm_first' : 'nm_t')}</h2><p class="mut">${t('nm_s')}</p></div>${first ? '' : `<button class="x" data-a="x" aria-label="${t('close')}">${icon('cross')}</button>`}</div><form class="nm" id="nf"><label for="nn">${t('m_name')}</label><div class="fld"><input id="nn" maxlength="16" autocomplete="nickname" spellcheck="false" value="${esc(p.name || invent())}"><span class="tg">#${tag(p.id)}</span></div><p class="mut" id="ne">${t('nm_tag')}</p><div class="acts"><button type="button" class="btn" data-a="dice">${t('nm_dice')}</button><button class="btn p" id="ng">${t(first ? 'nm_go' : 'nm_save')}</button></div></form>`, (a) => { if (a === 'dice') { sfx.tap(); $('#nn').value = invent(); look(); } else if (a === 'x') done(); }, 'small');
  const n = $('#nn'), look = () => { const ok = !!clean(n.value); $('#ng').disabled = !ok; const e = $('#ne'); e.textContent = t(ok || !n.value.trim() ? 'nm_tag' : 'nm_bad'); e.classList.toggle('bad', !ok && !!n.value.trim()); return ok; };
  n.oninput = look; $('#nf').onsubmit = (e) => { e.preventDefault(); if (!look()) return; p.name = clean(n.value); app.save(); sfx.ok(); done(); }; if (matchMedia('(hover:hover)').matches) { n.focus(); n.select(); }
}

// ---- the door ----------------------------------------------------------------------------------
export function door(app, kind, back) {
  if (!app.p.name) return askName(app, () => door(app, kind, back)); const on = can();
  app.sheet(`<div class="top"><div><h2>${t(TITLE[kind])}</h2><p class="mut">${t(TITLE[kind] + '_s')}</p></div><button class="x" data-a="x" aria-label="${t('close')}">${icon('cross')}</button></div><div class="door"><button data-a="quick">${icon(kind)}<b>${t('x_quick')}</b><span>${t(on ? 'x_quick_s' : 'x_quick_b')}</span></button><button data-a="make" ${on ? '' : 'disabled'}>${icon('door')}<b>${t('x_make')}</b><span>${t('x_make_s', { n: SEATS[kind] })}</span></button></div><form class="nm" id="cf"><label for="cc">${t('x_code')}</label><div class="fld"><input id="cc" class="code" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="${kind === 'race' ? 'R' : 'P'}7K2M" ${on ? '' : 'disabled'}><button class="btn p" ${on ? '' : 'disabled'}>${t('x_enter')}</button></div><p class="mut" id="ce">${t(on ? 'x_code_s' : 'x_soon')}</p></form>`, (a) => { if (a === 'x') back(); else if (a === 'quick') play(app, kind); else if (a === 'make') play(app, kind, newCode(kind)); }, 'small');
  $('#cf').onsubmit = (e) => { e.preventDefault(); const c = readCode($('#cc').value), m = $('#ce'); if (c) enter(app, c); else { m.textContent = t('x_bad'); m.classList.add('bad'); sfx.bad(); } };
}

// ---- the lobby ---------------------------------------------------------------------------------
// Open rooms count down by themselves. In a room with a code the first person in decides when to start.
export class Lobby {
  constructor(app, kind, { code = null, seats = SEATS[kind], v, state, event, leave, launch, seed }) {
    Object.assign(this, { app, kind, code, seats, launch, seed, left: 15, note: '' }); const p = app.p;
    this.room = join(kind, { id: p.id, name: nick(p.name, p.id), v }, { full: seats, code, state, leave, event: (k, d, f) => { if (k === 'start') { if (!this.shut) this.start(d); } else event?.(k, d, f); }, offline: () => { this.left = Math.min(this.left, 4); }, crowded: () => { this.note = 'x_full'; this.draw(); }, join: () => { if (!this.shut) { sfx.tap(); this.draw(); } } });
    if (!this.room.online && !code) this.left = 5; this.draw(); this.beat = setInterval(() => this.tick(), 1000);
  }
  ready() { return this.room.people().filter((p) => !p.busy).slice(0, this.seats); }
  tick() {
    if (this.shut) return; const R = this.room; if (this.code) return this.draw(); this.left--; if (this.left < -3 && !R.host()) { R.move(); this.left = 12; }
    if (this.left <= 0 && R.host()) this.fire(); else this.draw();
  }
  fire() { const d = { seed: this.seed ?? Math.floor(Math.random() * 1e6), who: this.ready().map(({ id, name, v }) => ({ id, name, v })) }; this.room.event('start', d); this.start(d); }
  start(d) { if (this.shut) return; if (!d.who.some((w) => w.id === this.app.p.id)) { if (this.code) { this.note = 'x_full'; return this.draw(); } this.room.move(); this.left = 12; return; } this.stop(); this.room.set({ busy: true }); this.launch(d); }   // no seat left for us
  stop() { this.shut = true; clearInterval(this.beat); }
  link() { return here() + '?room=' + this.code; }
  async share() { const url = this.link(); try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ title: t('title'), text: t('x_invite', { c: this.code }), url }); return; } await navigator.clipboard.writeText(url); this.app.toast(t('x_copied'), 'good'); } catch (e) { if (e?.name !== 'AbortError') this.app.toast(url); } }
  draw() {
    if (this.shut) return; const R = this.room, me = this.app.p.id, all = R.people(), P = this.ready(), away = all.filter((p) => p.busy), host = R.host(), H = P[0], c = this.code;
    const seat = (p, i) => `<li class="${p?.id === me ? 'me' : ''}"><b>${i + 1}</b><span>${p ? who(p) : t(c && this.live() ? 'x_empty' : 'bot')}</span><span>${p && c && i === 0 ? `<small>${t('x_host')}</small>` : ''}</span></li>`;
    const html = `<div class="lob"><h2>${t(TITLE[this.kind])}</h2>${c ? `<div class="big-code" aria-label="${t('x_code')}">${[...c].map((x) => `<i>${x}</i>`).join('')}</div><p class="mut">${t(this.live() ? 'x_private' : 'x_fail')}</p>` : `<p class="mut">${t(R.online ? 'x_open' : R.ready ? 'x_fail' : 'x_off')}</p>`}<ul class="rank">${Array.from({ length: this.seats }, (_, i) => seat(P[i], i)).join('')}${away.map((p) => `<li class="off"><b>·</b><span>${who(p)}</span><span><small>${t('x_busy')}</small></span></li>`).join('')}</ul>${this.note ? `<h3 class="bad">${t(this.note)}</h3>` : c ? `<h3>${host ? t('x_yours') : t('x_waith', { n: esc(H?.name || '') })}</h3>` : `<h3>${t('x_start', { n: Math.max(0, Math.ceil(this.left)) })}</h3>`}<div class="acts"><button class="btn" data-a="q">${t('menu')}</button>${c ? `<button class="btn" data-a="share">${t('x_share')}</button>` : ''}${!c || host ? `<button class="btn p" data-a="s">${t(c ? 'start' : 'x_now')}</button>` : ''}</div></div>`;
    if (html === this.was) return; this.was = html; this.app.sheet(html, (a) => { if (a === 'q') this.app.menu(); else if (a === 'share') this.share(); else if (a === 's') { if (c) this.fire(); else this.left = 0; } }, 'small');
  }
  live() { return this.room.online; }
}
