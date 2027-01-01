// Plays the game from start to finish and says what went wrong: every chapter, every race track, a week of deliveries.
//   node harness/play.mjs            everything
//   node harness/play.mjs chapters   or ways, or tracks, or trips, or tower
import { open } from './open.mjs';
const want = process.argv.slice(2), all = !want.length, KIND = ['crane', 'fork', 'drive', 'control', 'control', 'drive', 'control', 'crane', 'drive', 'control']; let bad = 0;
const { page, errors, close } = await open({ query: 'gfx=lo', width: 640, height: 360 }); await page.evaluate(() => hands.still());
const say = (name, { ok, ...r }) => { const fine = ok && !errors.length; if (!fine) bad++; console.log(fine ? 'ok  ' : 'BAD ', name.padEnd(20), Object.entries(r).filter(([k]) => k !== 'sheet').map(([k, v]) => `${k} ${v}`).join('  '), errors.length ? errors.join(' / ') : ''); errors.length = 0; }, run = async (name, f, ...a) => { try { say(name, await page.evaluate(f, ...a)); } catch (e) { errors.push(String(e).slice(0, 300)); say(name, { ok: false }); } };
if (all || want.includes('chapters')) for (const [i, k] of KIND.entries()) await run(`chapter ${i + 1} ${k}`, async ([i, k]) => { const r = await hands.chapter(i, k); return { ...r, ok: r.ok && /complete/i.test(r.sheet) }; }, [i, k]);
if (all || want.includes('tracks')) for (let i = 0; i < 5; i++) await run(`track ${i + 1}`, async (i) => { const { Rng } = await import('./js/sim/rng.js'); let s = 0; while (new Rng(s).int(0, 4) !== i) s++; const R = Math.random; Math.random = () => (s + .5) / 1e6; await game.play('drive', { race: true }); await hands.until(() => game.mode.race?.track, 40000); Math.random = R; return hands.race(); }, i);
if (all || want.includes('trips')) for (let i = 0; i < 14; i++) await run(`trip ${i + 1}${i % 4 === 3 ? ' trailer' : ''}${i % 5 === 4 ? ' rain' : ''}`, async (i) => {
  const { planTrip, DEPOT } = await import('./js/city/map.js'), W = game.engine.weather, box = i % 4 === 3; await game.play('drive', box ? { seed: 7 + i, orders: [{ outlet: 'dc', goods: 'mix', cartons: 400, m3: 40, kg: 9000, due: 400, pay: 100, stock: 20 }], vehicle: 'trailer', start: 'port' } : { seed: 1000 + i * 77 }); const m = game.mode; await hands.until(() => m.ready); if (!box) { const b = planTrip(m.orders); m.begin(b.vehicle, b.orders, DEPOT); } W.rate = 0; await W.at([8, 17, 12, 20, 6.5][i % 5], i % 5 === 4 ? 1 : 0); return hands.drive(1400, !box && i % 3 !== 1);
}, i);
if (all || want.includes('ways')) { // every scene between two jobs: from the menu, and straight from the last chapter
  for (let i = 0; i < 10; i++) for (const link of i ? [false, true] : [false]) await run(`way ${i + 1}${link ? ' linked' : ''}`, async ([i, link]) => { game.p.chapter = 10; game.startChapter(i, link); const r = await hands.scene(); await hands.until(() => game.mode && game.mode.constructor.name !== 'Bridge'); return { ...r, to: game.mode.constructor.name, ok: r.lines > 0 && r.sec < 120 }; }, [i, link]);
  for (const k of ['crane', 'box', 'fork', 'drive', 'tower', 'control']) await run(`after ${k}`, async (k) => { game.follow(k); const r = await hands.scene(); await hands.until(() => game.mode && game.mode.constructor.name !== 'Bridge'); return { ...r, to: game.mode.constructor.name, ok: r.lines > 0 && r.sec < 120 }; }, k);
}
if (all || want.includes('tower')) for (let i = 1; i <= 6; i++) await run(`tower day ${i}`, async (i) => hands.tower(i), i);
await close(); console.log(bad ? `\n${bad} problems` : '\nno problems'); process.exit(bad ? 1 : 0);
