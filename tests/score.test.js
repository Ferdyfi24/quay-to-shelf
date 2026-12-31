// The way of a score: browser, Edge Function, database. The database is a real Postgres running in this process.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { handle, saver } from '../supabase/functions/score/source.js';
import { Sim } from '../site/js/sim/engine.js'; import { autoplay } from '../site/js/sim/planner.js'; import { report } from '../site/js/sim/report.js';
import { shift } from './support/shift.js';

const DAY = '2027-01-01', NOW = Date.parse(DAY + 'T09:00:00Z'), db = new PGlite();
test.before(async () => { await db.exec('create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls; grant usage on schema public to anon, authenticated, service_role; alter default privileges in schema public grant all on tables to anon, authenticated, service_role; alter default privileges in schema public grant all on functions to anon, authenticated, service_role;'); for (const f of fs.readdirSync(new URL('../supabase/migrations/', import.meta.url)).sort()) await db.exec(fs.readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8')); });
test.after(() => db.close());
const as = async (role, sql, p) => { await db.exec(`set role ${role}`); try { return (await db.query(sql, p)).rows; } finally { await db.exec('reset role'); } };
const save = saver((k) => ({ SUPABASE_URL: 'http://db', SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}' })[k], async (url, o) => { // stands in for the REST layer
  assert.equal(o.headers.apikey, 'sb_secret_test'); const b = JSON.parse(o.body); try { const r = await as('service_role', 'select public.save_score($1,$2,$3,$4,$5,$6) as x', [b.p_day, b.p_player, b.p_name, b.p_score, b.p_otif, JSON.stringify(b.p_log)]); return Response.json(r[0].x); } catch (e) { return Response.json({ code: e.code, message: e.message }, { status: 400 }); }
});
const post = async (body) => { const r = await handle(new Request('http://f', { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body) }), save, NOW); return { status: r.status, ...(await r.json()) }; };

test('the server counts the same score as the browser, whatever the browser claims', async () => {
  const { scn } = shift(DAY), a = autoplay(new Sim(scn)), mine = report(a).kpi, r = await post({ day: DAY, player: 'ferdy0001', name: 'Ferdy', log: a.log, score: 9e9 }); assert.equal(r.status, 200); assert.equal(r.score, mine.margin); assert.equal(r.otif, mine.otif);
  const worse = await post({ day: DAY, player: 'ferdy0001', name: 'Ferdy', log: [] }); assert.ok(worse.score < r.score); assert.equal(worse.best, r.score);
  await post({ day: DAY, player: 'tidur0001', name: '', log: [] }); const board = await as('anon', 'select * from public.daily_board($1, $2)', [DAY, 'tidur0001']); assert.deepEqual(board.map((x) => [Number(x.rank), x.name, x.mine]), [[1, 'Ferdy', false], [2, '', true]]); assert.ok(!JSON.stringify(board).includes('ferdy0001'), 'player ids stay private');
});
test('the browser cannot touch the table', async () => { for (const role of ['anon', 'authenticated']) for (const sql of ['select * from public.daily_scores', `insert into public.daily_scores (day, player, score, otif, log) values ('${DAY}', 'aaaaaaaa', 1, 1, '[]')`, `select public.save_score('${DAY}', 'aaaaaaaa', 'X', 1, 1, '[]')`]) await assert.rejects(as(role, sql), /permission denied/); });
test('anything that is not a shift is refused', async () => {
  const ok = { day: DAY, player: 'ferdy0001', name: '', log: [] }; assert.equal((await post('{oops')).status, 400); assert.equal((await post({ ...ok, day: '2026-12-20' })).status, 409); assert.equal((await post({ ...ok, player: "x'; drop table" })).status, 400);
  for (const log of [[{ a: 'win', t: 1 }], [{ a: 'constructor', t: 1 }], [{ a: 'send', t: 90 }, { a: 'send', t: 3 }], [{ a: 'crew', from: 0, to: 99, t: 1 }], 'x', Array(2000).fill({ a: 'send', t: 1 })]) assert.equal((await post({ ...ok, log })).status, 400);
});
test('sixty tries a day are enough', async () => { let r; for (let i = 0; i < 61; i++) r = await post({ day: DAY, player: 'spam00001', name: '', log: [] }); assert.equal(r.status, 429); });
test('the bundle in the repository is up to date', async () => { const { build } = await import('esbuild'), r = await build({ entryPoints: [new URL('../supabase/functions/score/source.js', import.meta.url).pathname], bundle: true, format: 'esm', minifyWhitespace: true, minifySyntax: true, write: false }); assert.equal(fs.readFileSync(new URL('../supabase/functions/score/index.js', import.meta.url), 'utf8'), r.outputFiles[0].text); });
