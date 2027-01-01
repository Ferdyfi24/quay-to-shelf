// The clock on every screen: the hour, the sun or the moon on its path, the weather. A tap lets the next hours fly by.
import { t } from '../i18n.js';
import { hhmm, riseSet } from '../gfx/sun.js';
import { air, sfx } from './sound.js';

const PART = (h) => (h < 4 ? 'night' : h < 5.6 ? 'dawn' : h < 10 ? 'morning' : h < 15 ? 'noon' : h < 18.4 ? 'after' : 'night');
export class DayClock {
  constructor(app) {
    this.app = app; const b = this.b = document.createElement('button'); b.id = 'day'; b.className = 'card'; b.type = 'button';
    b.innerHTML = '<svg viewBox="0 0 46 30" aria-hidden="true"><path class="a" d="M6 24a17 17 0 0 1 34 0"/><path class="h" d="M1 24.5h44"/><circle class="s" r="5"/><path class="m" d="M2.4-4.6A5.2 5.2 0 1 0 4.8 2 4.2 4.2 0 0 1 2.4-4.6z"/><g class="c"><path d="M30 13.5h9.5a3.6 3.6 0 0 0 .2-7.2 5.4 5.4 0 0 0-10.3-.9 4.1 4.1 0 0 0 .6 8.1z"/><path class="r" d="M31.5 16l-1.4 3.6M35.4 16L34 19.6M39.3 16l-1.4 3.6"/></g></svg><span><b></b><small></small></span>';
    b.onclick = () => { if (this.off) return; sfx.tap(); app.engine.weather.leap = 2.5; }; [this.sun, this.moon, this.cloud, this.big, this.small] = ['.s', '.m', '.c', 'b', 'small'].map((q) => b.querySelector(q)); this.wait = 0;
  }
  // what the ears want to know about the hour
  ear() { const M = this.app.engine.weather.M; return { night: !!M?.night, wet: M?.rain > .1 ? 1 : 0, hour: this.app.engine.weather.hour }; }
  // quiet: this mode shows its own clock, or the players share one
  frame(dt) {
    this.wait -= dt; if (this.wait > 0) return; this.wait = .2; const app = this.app, W = app.engine.weather, M = W.M; if (!M) return; const mode = app.mode, hide = mode?.ownClock, top = document.querySelector('#hud .hudtop'); this.off = !!mode?.shared; this.b.classList.toggle('still', this.off); this.b.classList.toggle('low', !!document.querySelector('#hud .dash'));
    if (hide) this.b.remove(); else if (top) { if (this.b.parentNode !== top) top.insertBefore(this.b, [...top.children].filter((e) => e.id !== 'back')[1] || null); } else if (this.b.parentNode !== document.body) document.body.append(this.b);
    const h = W.hour, [up, down] = W.rs ??= riseSet(W.day), day = h > up && h < down, u = day ? (h - up) / (down - up) : ((h - down + 24) % 24) / (24 - down + up), x = 23 - 17 * Math.cos(Math.PI * u), y = 24 - 17 * Math.sin(Math.PI * u), el = day ? this.sun : this.moon; el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`); this.sun.style.display = day ? '' : 'none'; this.moon.style.display = day ? 'none' : ''; this.cloud.style.display = W.cloud > .35 ? '' : 'none'; this.b.classList.toggle('wet', M.rain > .1); this.b.classList.toggle('dark', !day);
    const s = hhmm(h), p = t('t_' + (M.rain > .1 ? 'rain' : W.cloud > .6 && day ? 'cloud' : PART(h))); if (this.big.textContent !== s) this.big.textContent = s; if (this.small.textContent !== p) this.small.textContent = p; this.b.title = this.off ? '' : t('t_skip'); this.b.setAttribute('aria-label', `${s}, ${p}${this.off ? '' : '. ' + t('t_skip')}`);
    air({ rain: M.rain, night: M.night ? 1 : 0, bird: day && M.el < 40 && h < 11 && M.rain < .1 ? 1 : 0, inside: !!mode?.inside });
  }
}
