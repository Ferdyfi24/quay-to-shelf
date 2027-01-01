// The page after a shift: what happened, where the time went, how the AI did, and what to change next.
import { t, num, money } from '../i18n.js';
import { $, $$ } from './dom.js';
import { sfx } from './sound.js';
import { STATIONS } from '../sim/config.js';
import { LEVELS } from '../sim/levels.js';
import { whatIf } from '../sim/report.js';

const stepName = (id) => t(id === 'unload' ? 'unload' : id);
export function showReport(mode, r, planner) {
  const { app, level, scn, sim } = mode, k = r.kpi, c = r.count, days = LEVELS.findIndex((l) => l.id === level.id), story = mode.story, offer = level.offer || [];
  const stars = r.stars.filter(Boolean).length; app.p.stars[level.id] = Math.max(app.p.stars[level.id] || 0, stars); const best = app.p.best[level.id + (level.date || '')], isBest = best == null || k.margin > best; if (isBest) app.p.best[level.id + (level.date || '')] = k.margin; app.save(); if (level.id === 'daily') app.sendScore({ date: level.date, log: sim.log, score: k.margin, otif: k.otif });
  const max = Math.max(...r.steps.map((s) => s.wait + s.work)), g = scn.goal, goals = [t('g_otif', { n: g.otif }), t('g_safe'), t('g_dwell', { n: num(g.dwell, 1) })];
  const html = `<div class="top"><h2>${c.ontime === c.good ? t('r_all', { s: stepName(r.jam) }) : t('r_head', { a: c.ontime, b: c.good, s: stepName(r.jam) })}</h2>${isBest ? `<span class="chip a">${t('r_best')}</span>` : ''}</div>
    <ul class="goals">${goals.map((x, i) => `<li class="${r.stars[i] ? 'y' : 'n'}"><i>${r.stars[i] ? '✓' : '×'}</i>${x}</li>`).join('')}</ul>
    <div class="kp">${[[k.otif + '%', t('r_otif'), planner.kpi.otif + '%'], [t('hours', { n: num(k.dwell, 1) }), t('r_dwell'), t('hours', { n: num(planner.kpi.dwell, 1) })], [money(k.costPerBox), t('r_cost'), money(planner.kpi.costPerBox)], [money(k.margin), t('r_margin'), money(planner.kpi.margin)], [Math.round(r.ai.touchless * 100) + '%', t('r_touch'), Math.round(planner.ai.touchless * 100) + '%']].map(([a, b, p]) => `<div><b>${a}</b><span>${b}</span><small>${t('r_planner', { v: p })}</small></div>`).join('')}</div>
    <div class="two"><div><h3>${t('r_flow')}</h3><p class="mut" style="margin:4px 0 10px;font-size:15px">${t('r_flow_s', { n: k.flow })}</p><div class="vs">${r.steps.map((s) => `<div class="${s.id === r.jam ? 'jam' : ''}"><span>${stepName(s.id)}</span><span class="b"><i class="w" style="width:${s.work / max * 100}%"></i><i class="q" style="width:${s.wait / max * 100}%"></i></span><span>${num(s.wait + s.work, 1)}</span></div>`).join('')}</div></div>
    <div><h3>${t('r_heat')}</h3><p class="mut" style="margin:4px 0 10px;font-size:15px">${t('r_heat_s')}</p><div class="heat">${STATIONS.map((s, i) => `<div><span>${t(s)}</span><canvas data-h="${i}" width="${r.track.length}" height="1"></canvas></div>`).join('')}</div>
    <h3 style="margin-top:18px">${t('r_ai')}</h3><div class="ai2" style="margin-top:8px"><div><b>${t('r_ai1')}: ${r.ai.auto}</b><div class="good">${t('r_ai_ok', { n: r.ai.right })}</div><div class="${r.ai.slipped ? 'bad' : 'mut'}">${t('r_ai_slip', { n: r.ai.slipped })}</div></div><div><b>${t('r_ai2')}: ${r.ai.hit + r.ai.alarm}</b><div class="good">${t('r_ai_hit', { n: r.ai.hit })}</div><div class="mut">${t('r_ai_alarm', { n: r.ai.alarm })}</div></div></div></div></div>
    ${offer.length && !story ? `<div><h3>${t('r_pick')}</h3><p class="mut" style="margin:4px 0 10px;font-size:15px">${t('r_pick_s')}</p><div class="ups" id="ups"></div></div>` : ''}
    <div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn" data-a="copy">${t('copy')}</button><button class="btn" data-a="again">${t('again')}</button>${app.onward('control', !(days >= 0 && days < 6), story)}${days >= 0 && days < 6 && !story ? `<button class="btn p" data-a="next" ${offer.length ? 'disabled' : ''}>${t('r_nextshift')}</button>` : ''}</div>`;
  let pick = null;
  app.sheet(html, (a, v, el) => {
    if (a === 'menu') app.menu(); else if (a === 'on') app.follow('control', story); else if (a === 'again') app.play('control', { level: level.id, story });
    else if (a === 'copy') navigator.clipboard?.writeText(`Quay to Shelf, ${t('d_' + level.id)} ${level.date || ''}\n${k.otif}% ${t('on_time').toLowerCase()}, ${t('r_dwell').toLowerCase()} ${num(k.dwell, 1)} h, ${money(k.costPerBox)} / box\n${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`).then(() => app.toast(t('copied'), 'good')).catch(() => {});
    else if (a === 'up') { pick = v; for (const b of $$('.up')) b.setAttribute('aria-pressed', b === el); $('[data-a=next]').disabled = false; sfx.tap(); }
    else if (a === 'next') { if (pick) app.p.upgrades[days] = pick; app.save(); app.play('control', { level: LEVELS[days + 1].id }); }
  }, 'wide');
  for (const cv of $$('canvas[data-h]')) { const x = cv.getContext('2d'), i = +cv.dataset.h; r.track.forEach((q, n) => { const v = Math.min(1, q[i] / 7); x.fillStyle = v ? `color-mix(in srgb, #d63c1f ${Math.round(v * 100)}%, #f4e3dc)` : '#eef2f1'; x.fillRect(n, 0, 1, 1); }); cv.style.imageRendering = 'pixelated'; }
  // The three cards appear one by one, because each is a full replay of the shift.
  const box = $('#ups'); if (!box) return; box.innerHTML = offer.map((u) => `<button class="up" data-a="up" data-v="${u}" aria-pressed="false"><div class="row sp"><b>${t('u_' + u)}</b><span class="tagv">${t('kd_' + UP[u])}</span></div><p>${t('u_' + u + '_d')}</p><div class="d" id="d-${u}"></div></button>`).join('');
  offer.forEach((u, i) => setTimeout(() => { const e = $('#d-' + u); if (!e) return; const w = whatIf(scn, sim.log, u), line = (n, a, b, up, f) => { const d = b - a, cl = Math.abs(d) < 1e-9 ? 'z' : (d > 0) === up ? '' : 'w'; return `<span>${n}<em class="${cl}">${f(a)} → ${f(b)}</em></span>`; }; e.innerHTML = line(t('r_ontime_s'), c.ontime, w.count.ontime, true, (x) => x) + line(t('r_dwell'), k.dwell, w.kpi.dwell, false, (x) => num(x, 1)) + line(t('r_margin'), k.margin, w.kpi.margin, true, money); }, 60 + i * 60));
}
const UP = { due: 'lean', xtrain: 'people', smed: 'lean', asc: 'automation', scan2: 'capacity', fusion: 'ai', v2: 'ai', docks: 'lean', slot: 'lean', milk: 'ai', long: 'capacity' };
