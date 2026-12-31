// Writes the numbers shown in the game and the README. Run after training.
import fs from 'node:fs';
import { evaluate } from './evaluate.mjs';
import { loadModel } from '../site/js/ai/model.js';
const out = {}; for (const n of ['v1', 'v2']) { const m = loadModel((await import(`../site/js/ai/model-${n}.js`)).default), a = evaluate(m, { n: 3000 }), b = evaluate(m, { n: 3000, fresh: true, seed: 990002 }), cut = (e) => [50, 60, 70, 80, 90, 95, 98].map((T) => { const q = e.at(T); return [T, +(q.recall * 100).toFixed(1), +(q.falseAlarm * 100).toFixed(1), Math.round(q.touchless * 100)]; }); out[n] = { trainedOn: m.trainedOn, weights: m.weights, columns: +(a.columns * 100).toFixed(1), known: cut(a), fresh: cut(b) }; }
fs.writeFileSync(new URL('../site/js/ai/metrics.js', import.meta.url), `// Written by training/metrics.mjs. 3,000 unseen boxes per test, 40% of them wrong.\n// Rows: [release line %, wrong boxes caught %, false alarms %, released without a look %]\nexport default ${JSON.stringify(out)};\n`);
for (const n in out) console.log(n, out[n].columns, 'known@80', out[n].known[3], 'with e-scooters@80', out[n].fresh[3]);
