// Out of one job and into another. A button in the corner of every screen opens the list, and so does the back button of the browser or
// the phone: once for the list, twice for the main menu. Nobody falls out of the game by accident.
import { t } from '../i18n.js';
import { $, icon } from './dom.js';
import { sfx } from './sound.js';
import { door } from './lobby.js';
import { LEVELS, dailyLevel } from '../sim/levels.js';
import { today } from '../profile.js';

const LIST = [['walk', 'walk'], ['tower', 'tower'], ['control', 'control'], ['drive', 'drive'], ['crane', 'crane'], ['fork', 'fork'], ['race', 'race'], ['port', 'port'], ['harbour', 'view']];
export class Jobs {
  constructor(app) {
    this.app = app; this.wait = 0; const b = this.b = document.createElement('button'); b.id = 'back'; b.className = 'card'; b.type = 'button'; b.innerHTML = `${icon('back')}<span></span>`; b.onclick = (e) => { e.stopPropagation(); b.blur(); this.open(); };
    if (history.state?.job) history.replaceState(null, ''); addEventListener('popstate', () => this.popped());
  }
  get shown() { return !!$('#screen .jobs'); }
  // the button sits first in the top bar of whatever is on
  frame(dt) { this.wait -= dt; if (this.wait > 0) return; this.wait = .2; const top = $('#hud .hudtop'); if (!top) return this.b.remove(); if (top.firstChild !== this.b) top.insertBefore(this.b, top.firstChild); const s = t('jb_h'), e = this.b.lastChild; if (e.textContent !== s) { e.textContent = s; this.b.setAttribute('aria-label', s); this.b.title = s; } }

  // ---- the back button of the browser: one step is kept in its history while you are at work -------------------------------------
  away() { if (!history.state?.job) history.pushState({ job: 1 }, ''); }
  home() { if (!history.state?.job) return; this.quiet = true; history.back(); }
  popped() { if (this.quiet) { this.quiet = false; return; } const app = this.app; if (!app.mode || app.mode.menu) return; if (app.busy() || !$('#hud .hudtop')) return app.menu(); this.away(); this.open(); if (!this.shown) app.menu(); }

  // ---- the list ------------------------------------------------------------------------------------------------------------------
  // The job pauses the way it always does; only the window is another one.
  open() { const app = this.app; if (!app.mode || app.mode.menu || app.busy()) return; sfx.tap(); if (app.at === 'harbour') return this.sheet(() => {}); this.next = true; $('#hud [data-a=menu]')?.click(); this.next = false; }
  sheet(resume) {
    const app = this.app, at = app.at, card = ([k, ic]) => `<button data-a="${k === at ? 'r' : 'go'}" data-v="${k}" class="${k === at ? 'now' : ''}">${icon(ic)}<b>${t(k === 'harbour' ? 'm_view' : 'm_' + k)}</b><span>${k === at ? t('jb_here') : t(k === 'harbour' ? 'jb_view' : 'm_' + k + '_s')}</span></button>`; this.back = resume; app.held = true;
    app.sheet(`<div class="top"><div><h2>${t('jb_h')}</h2><p class="mut">${t(at === 'harbour' || at === 'walk' ? 'jb_s' : 'jb_lose')}</p></div><button class="x" data-a="r" aria-label="${t('close')}">${icon('cross')}</button></div><div class="modes jobs">${LIST.map(card).join('')}</div><div class="acts"><button class="btn" data-a="m">${t('jb_menu')}</button><button class="btn p" data-a="r">${t('resume')}</button></div>`, (a, v) => { sfx.tap(); if (a === 'r') { app.held = false; app.closeSheet(); resume(); } else if (a === 'm') app.menu(); else this.go(v); });
  }
  async go(k) {
    const app = this.app, p = app.p; if (k === 'race' || k === 'port') return door(app, k, () => this.sheet(this.back)); const day = LEVELS.find((l) => !p.stars[l.id]) || dailyLevel(today());
    await app.dip(true, 200); try { await app.play(k, { control: { level: day.id }, crane: { boxes: 6 }, fork: { pallets: 6 }, walk: { from: app.at } }[k] || {}); } finally { app.dip(false, 380); }
  }
}
