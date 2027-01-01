// The container side of the order board: contracts between the terminal and the warehouses, and the sheet at the end of one. The rules
// are in sim/haul.js, what happens at the gates in handover.js.
import { t, num, money, getLang } from '../i18n.js';
import { $, esc, icon, mmss } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { pick } from '../ui/papers.js';
import { rebox } from '../city/cars.js';
import { backed } from '../city/convoy.js';
import { byId, spot, metres, DEPOT, PORT, KM } from '../city/map.js';
import { GOODS, PACK, advice, low } from '../sim/goods.js';
import { makeHauls, best, sumUp } from '../sim/haul.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
export class Hauls {
  constructor(D) { this.D = D; }
  make(seed) { this.list = makeHauls(seed, (a, b) => metres(a === 'port' ? PORT : byId[a], spot(b))); this.n = 0; }
  get h() { return this.list[this.n]; }
  // the trailer with the chosen box stands in our own yard while you look through the contracts
  show() { const D = this.D; D.place('trailer', backed(DEPOT.docks[2], 'trailer'), this.h); }
  tabs() { const D = this.D; return `<div class="tabs">${[['shop', 'o_shop'], ['box', 'o_box']].map(([k, w]) => `<button data-a="tab" data-v="${k}" aria-pressed="${(D.tab || 'shop') === k}">${t(w)}</button>`).join('')}</div>`; }
  goods(h) { return [...new Set(h.stops.map((s) => s.good).filter(Boolean))]; }
  name(h) { const [a, b] = this.goods(h).map((k) => pick(GOODS[k].n)); return b ? t('h_then', { a, b: low(b) }) : a; }
  // one leg a line: thick when the box is full, dotted when it is empty
  legs(h) { return `<ol class="legs">${h.stops.map((s) => `<li class="${s.inside ? 'full' : ''}"><i></i><span>${esc(spot(s.outlet).name)}</span><em>${s.inside ? `${num(s.inside / 1000, 1)} t` : t('h_empty')}</em><time>${mmss(s.due)}</time></li>`).join('')}</ol>`; }
  card(h, i) { const tags = [h.cold !== undefined ? `<u class="cold">${String(h.cold).replace('-', '−')}°C</u>` : '', h.dg ? `<u class="dg">${t('h_dg', { c: h.dg.cls })}</u>` : ''].join(''); return `<button class="ord haul" data-a="haul" data-v="${i}" aria-pressed="${i === this.n}"><span class="k"><u class="t-${h.kind}">${t('hk_' + h.kind)}</u>${tags}</span><b>${esc(this.name(h))}</b>${this.legs(h)}<span class="meta"><span>${num(h.km, 1)} km</span><span>${t('h_bare', { n: Math.round(h.bare * 100) })}</span><span>${money(h.pay)}</span></span></button>`; }
  draw() {
    const D = this.D, h = this.h, L = getLang() === 'id' ? 1 : 0, open = $('.sheet')?.scrollTop || 0, K = this.goods(h);
    D.app.sheet(`<div class="top"><div><h2>${t('h_title')}</h2><p class="mut">${t('h_sub')}</p></div><button class="x" data-a="menu" aria-label="${t('close')}">${icon('cross')}</button></div>${this.tabs()}
      <div class="ords">${this.list.map((q, i) => this.card(q, i)).join('')}</div>
      <div class="hbox"><b>${esc(h.box)}</b>${K.map((k) => { const s = h.stops.find((q) => q.good === k), g = GOODS[k]; return `<p><strong>${esc(pick(g.n))}</strong>, ${g.pack === 'flexi' ? pick(PACK.flexi) : `${num(s.n)} ${pick(PACK[g.pack])}`}, ${num(s.kg / 1000, 1)} t, HS ${g.hs}${g.dg ? `, UN ${g.dg.un}` : ''}. ${advice(g, L)}.</p>`; }).join('')}<p class="mut">${t('h_' + h.kind)}</p><p class="est">${t('o_est', { km: num(h.km, 1), c: money(h.cost), p: money(h.pay) })}</p></div>
      <div class="acts stick"><button class="btn" data-a="new">${t('o_new')}</button><button class="btn t" data-a="plan">${t('o_plan')}</button><button class="btn p" data-a="go">${t('h_go')}</button></div>`, (a, x) => D.pickAct(a, x), 'right'); const s = $('.sheet'); if (s) s.scrollTop = open;
  }
  // true when the click was meant for this side of the board
  act(a, x) {
    const D = this.D; if (a === 'haul') { const was = this.h; this.n = +x; if (was !== this.h) this.show(); this.draw(); return true; } if (a === 'plan') { this.n = best(this.list); this.show(); this.draw(); $('.haul[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); return true; }
    if (a === 'go') { const h = this.h; D.begin('trailer', h.stops, PORT, h); return true; } return false;
  }
  // after a stop: what was loaded gets its signs, an emptied box loses them
  left(s) { const D = this.D, h = D.haul; if (!h.dg) return; const on = s.task === 'stuff' && s.how !== 'sign' ? h.dg : null; rebox(D.mesh, h.paint, D.city.mat, { cold: h.cold !== undefined, dg: on }); if (D.shown === D.mesh && D.view === 2) D.shown = null; }
  finish() {
    const D = this.D, app = D.app, h = D.haul, S = D.stops, n = S.length, km = Math.round(D.truck.dist * KM * 10) / 10, R = sumUp(S, { fines: D.fines, km }), full = S.filter((s) => s.task === 'strip' || s.task === 'cy').length; D.state = 'end'; ears.stop(); sfx.win(); $('#sy')?.setAttribute('hidden', '');
    app.finished({ boxes: full, tri: h.kind === 'tri' ? 1 : 0, drops: full, ontime: R.ontime, km, clean: R.care >= 95 ? 1 : 0, full: D.fill >= .8 ? 1 : 0 }, 24 + n * 16 + R.ontime * 16, 16 + Math.max(0, Math.round(R.pay / 16)));
    const line = (s) => { const q = s.q, what = q ? `<small>${cap(t('dh_' + q.k, { n: num(q.n, Number.isInteger(q.n) ? 0 : 1) }))}, ${t('hh_' + s.how)}${s.claim ? `, −${money(s.claim)}` : s.cut ? `, −${money(s.cut)}` : ''}</small>` : ''; return `<li class="${s.done === 'ok' ? 'y' : 'n'}"><i>${s.done === 'ok' ? '✓' : '×'}</i><span>${t('ht_' + s.task)} ${esc(s.u.name)}, ${mmss(s.at)}${what}</span></li>`; };
    app.sheet(`<h2>${t('dr_head', { a: R.ontime, b: n })}</h2><p class="mut">${esc(this.name(h))}, ${esc(h.box)}</p><div class="res"><div><b>${R.otif}/${n}</b><span>OTIF</span></div><div><b>${R.care}%</b><span>${t('dr_care')}</span></div><div><b>${Math.round(h.bare * 100)}%</b><span>${t('h_barekm')}</span></div><div><b>${num(km, 1)} km</b><span>${t('dr_km')}</span></div><div><b>${money(R.cost)}</b><span>${t('h_cost')}</span></div><div><b>${money(R.pay)}</b><span>${t('dr_pay')}</span></div></div><ul class="goals">${S.map(line).join('')}${D.fines ? `<li class="n"><i>×</i>${D.fineText()}</li>` : ''}</ul>${h.kind === 'tri' ? '' : `<p class="mut">${t('h_tip')}</p>`}<div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn" data-a="more">${t('o_new')}</button>${app.onward('drive', true)}</div>`, (a) => { if (a === 'menu') app.menu(); else if (a === 'on') app.follow('drive'); else { D.seed = (D.seed * 31 + 7) >>> 0; app.hud.innerHTML = ''; D.board(); } }, 'small');
  }
}
