// People talking: a face, a name, words that appear as they are spoken, now and then a choice of what to answer.
// One box for somebody next to you, for the radio and for the phone.
import { t, getLang } from '../i18n.js';
import { esc, face, icon } from './dom.js';
import { sfx, voice, crackle } from './sound.js';
import { CAST } from '../story.js';

const RATE = 34, OPEN = { a: .66, e: .42, i: .26, o: .52, u: .3, y: .26 }, L = () => (getLang() === 'id' ? 1 : 0);
// One line, letter by letter, in the voice of whoever says it. show(n) after every step, over() when all of it is there.
export function speak(words, p, via, show, over = () => {}) {
  let at = 0, last = 0, tv = -1e6, wide = 0, done = !words; const t0 = performance.now(), full = () => { clearInterval(timer); if (done && at) return; done = true; at = words.length; show(at); over(); }, timer = setInterval(() => { const n = Math.min(words.length, Math.floor((performance.now() - t0) / 1000 * RATE)); for (; at < n; at++) if (/[aiueoy]/i.test(words[at]) && at - last > 1) { last = at; tv = performance.now(); wide = OPEN[words[at].toLowerCase()] || .4; voice(p, words[at], via, /[?]/.test(words.slice(at, at + 9)) ? 1 : /[.!,]/.test(words.slice(at, at + 6)) ? -1 : 0); } show(at); if (at >= words.length) full(); }, 30);
  if (done) setTimeout(full, 0); return { full, get done() { return done; }, stop() { clearInterval(timer); done = true; }, jaw() { const k = (performance.now() - tv) / 1000; return k > .15 ? 0 : wide * Math.sin(Math.min(1, k / .15 + .12) * Math.PI); } };
}
export class Talk {
  // on: called with every line before it starts, so that a camera and the bodies can follow. head: a title above the box, foot: a line below the words
  // auto: goes on by itself once a line has been there long enough to read
  constructor(app, { on = null, head = '', foot = '', auto = false } = {}) { this.app = app; this.on = on; this.head = head; this.foot = foot; this.auto = auto; this.open = true; }
  // lines: { who (a key of the cast, or a person like those in it), say: [en, id], via: 'radio' or 'phone', pick: [{ say: [en, id], then: [lines] }] }. true when it was heard to the end, false when skipped
  async run(lines) {
    const queue = [...lines]; while (queue.length && this.open) { const q = queue.shift(); if (!q) continue; this.on?.(q); const n = await this.line(q); if (!this.open) return false; if (q.pick) { const p = q.pick[n] || q.pick[0]; this.on?.({ who: 'you', say: p.say }); if (p.then) queue.unshift(...p.then); this.chose = n; } } return this.open;
  }
  line(q) {
    const app = this.app, k = L(), w = typeof q.who === 'object' ? q.who : CAST[q.who], words = q.say?.[k] ?? '', pick = q.pick; let done = !words; this.quiet(); this.voice = null;
    app.screen.innerHTML = `${this.head ? `<div class="chapbar">${this.head}</div>` : ''}<div class="card talk ${q.via ? 'far' : ''}" data-a="n">${face(w)}<b>${esc(w.name)}<small>${esc(w.role[k])}</small>${q.via ? `<em>${icon(q.via === 'radio' ? 'horn' : 'phone')}${t('tk_' + q.via)}</em>` : ''}</b><p><span></span><i>${esc(words)}</i></p><div class="row">${q.foot || this.foot ? `<span class="chip" style="margin-right:auto">${q.foot || this.foot}</span>` : ''}${pick ? pick.map((p, i) => `<button class="btn ${i ? '' : 't'}" data-a="p" data-v="${i}" hidden>${esc(p.say[k])}</button>`).join('') : `<button class="btn p" data-a="n">${t('next')}</button>`}</div></div><button class="skip" data-a="skip">${t('skip')}</button>`;
    const box = app.screen.querySelector('.talk'), [a, b] = box.querySelector('p').children, full = () => { if (done && words) return; done = true; this.voice?.full(); for (const e of box.querySelectorAll('[data-a=p]')) e.hidden = false; if (this.auto && !pick) { box.classList.add('auto'); const wait = Math.max(1500, words.length * 34); box.style.setProperty('--w', wait + 'ms'); clearTimeout(this.tm); this.tm = setTimeout(() => this.further?.(), wait); } }; if (q.via) crackle(q.via);
    if (done) full(); else this.voice = speak(words, w.voice, q.via, (n) => { a.textContent = words.slice(0, n); b.textContent = words.slice(n); }, full);
    return new Promise((ok) => {
      const go = (n, by = 1) => { this.quiet(); if (by) sfx.tap(); ok(n); }, next = () => { if (!done) return full(); if (!pick) go(0); }; this.further = () => { if (document.hidden) this.tm = setTimeout(() => this.further?.(), 900); else go(0, 0); };
      app.on = (x, v) => { if (x === 'skip') { this.open = false; this.close(); ok(-1); } else if (x === 'p') go(+v); else if (x === 'n') next(); };
      this.kd = (e) => { if (e.repeat) return; if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopPropagation(); if (pick && done) return; next(); } else if (pick && done && (e.key === '1' || e.key === '2') && pick[+e.key - 1]) go(+e.key - 1); }; addEventListener('keydown', this.kd, true); this.stop = () => { this.open = false; ok(-1); };
    });
  }
  // how far the mouth of whoever speaks is open right now
  jaw() { return this.voice?.jaw() || 0; }
  quiet() { clearTimeout(this.tm); this.further = null; this.voice?.stop(); if (this.kd) removeEventListener('keydown', this.kd, true); this.kd = null; }
  close() { this.quiet(); this.app.closeSheet(); }
  // the mode is being left while somebody is still talking
  cut() { this.quiet(); this.open = false; this.stop?.(); }
}
