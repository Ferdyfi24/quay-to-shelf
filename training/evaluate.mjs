// Scores a model on boxes it has never seen, through the same code the browser runs.
// Usage: node training/evaluate.mjs v1 [--new]   (--new adds e-scooters to the mix)
import { paint, modelInput, labels, randomLoad, COLS } from '../site/js/ai/xray.js';
import { loadModel, predict, verdict } from '../site/js/ai/model.js';
import { CARGO, C } from '../site/js/ai/cargo.js';
import { Rng } from '../site/js/sim/rng.js';

export function evaluate(model, { n = 1500, seed = 990001, fresh = false, rough = [.1, .9], cover = [.2, .75] } = {}) {
  const r = new Rng(seed), top = fresh ? 9 : 8, conf = CARGO.map(() => CARGO.map(() => 0)), runs = [];
  let ok = 0, all = 0, ms = 0;
  for (let i = 0; i < n; i++) {
    const declared = r.int(1, top), bad = r.chance(.4), whole = bad && r.chance(.35);
    const other = () => { let k; do k = r.int(1, top); while (k === declared); return k; };
    const s = randomLoad(r, { main: whole ? other() : declared, hidden: bad && !whole ? other() : null, rough, cover });
    const x = modelInput(paint(s)), t = performance.now(), p = predict(model, x); ms += performance.now() - t;
    const y = labels(s), v = verdict(p, declared);
    for (let c = 0; c < COLS; c++) { conf[y[c]][v.cols[c].cls]++; ok += y[c] === v.cols[c].cls; all++; }
    runs.push({ bad, whole, declared, match: v.match });
  }
  const at = (T) => {
    let tp = 0, fp = 0, fn = 0, tn = 0;
    for (const q of runs) { const flag = q.match < T; if (q.bad) flag ? tp++ : fn++; else flag ? fp++ : tn++; }
    return { threshold: T, recall: tp / (tp + fn), falseAlarm: fp / (fp + tn), precision: tp / (tp + fp || 1), touchless: (tn + fn) / runs.length, tp, fp, fn, tn };
  };
  return { columns: ok / all, ms: ms / n, conf, at, runs };
}

if (process.argv[1]?.endsWith('evaluate.mjs')) {
  const name = process.argv[2], src = (await import(`../site/js/ai/model-${name}.js`)).default, fresh = process.argv.includes('--new');
  const e = evaluate(loadModel(src), { fresh });
  console.log(`${name}${fresh ? ' with e-scooters' : ''}: columns right ${(e.columns * 100).toFixed(1)}%  ${e.ms.toFixed(1)} ms a box`);
  for (const T of [30, 50, 60, 70, 80, 85, 90, 95, 98]) { const q = e.at(T); console.log(`  release at ${T}%: caught ${(q.recall * 100).toFixed(1)}%  false alarms ${(q.falseAlarm * 100).toFixed(1)}%  touchless ${(q.touchless * 100).toFixed(0)}%  missed ${q.fn}`); }
  if (process.argv.includes('--conf')) { console.log('rows true, cols predicted'); e.conf.forEach((row, i) => { const s = row.reduce((a, b) => a + b, 0) || 1; console.log(CARGO[i].id.padEnd(12), row.map((v) => String(Math.round(v / s * 100)).padStart(4)).join('')); }); }
}
