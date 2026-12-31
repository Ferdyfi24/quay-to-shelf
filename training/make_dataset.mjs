// Builds the training images. Usage: node training/make_dataset.mjs <name> <count> <seed> <classes> <roughMax>
// Writes <name>.x (uint8, n x 32 x 128 x 2) and <name>.y (uint8, n x 16).
import fs from 'node:fs';
import { paint, modelInput, labels, randomLoad, MW, MH, COLS } from '../site/js/ai/xray.js';
import { Rng } from '../site/js/sim/rng.js';
const [name, n, seed, classes, rough] = [process.argv[2], +process.argv[3], +process.argv[4], +process.argv[5], +process.argv[6]];
const r = new Rng(seed), X = Buffer.alloc(n * MW * MH * 2), Y = Buffer.alloc(n * COLS);
for (let i = 0; i < n; i++) {
  const main = r.int(1, classes); let hidden = null;
  if (r.chance(.45)) do hidden = r.int(1, classes); while (hidden === main);
  const s = randomLoad(r, { main, hidden, rough: [0, rough], cover: [0, .6] }), x = modelInput(paint(s));
  for (let k = 0; k < x.length; k++) X[i * x.length + k] = Math.max(0, Math.min(255, Math.round(x[k] * 255)));
  Y.set(labels(s), i * COLS);
}
fs.mkdirSync('/tmp/scan', { recursive: true });
fs.writeFileSync(`/tmp/scan/${name}.x`, X); fs.writeFileSync(`/tmp/scan/${name}.y`, Y);
console.log(name, n, 'boxes');
