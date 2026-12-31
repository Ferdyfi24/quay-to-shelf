// Contact sheet of painted boxes, to check by eye. Writes raw RGBA for PIL.
import fs from 'node:fs';
import { paint, toRGBA, W, H } from '../site/js/ai/xray.js';
import { CARGO, C } from '../site/js/ai/cargo.js';
const S = 2, rows = [];
for (let c = 1; c < CARGO.length; c++) for (const k of [0, 1]) rows.push({ seed: 1000 * c + k, main: c, c0: 1, c1: k ? 13 : 16, fill: k ? .7 : .95, hidden: k ? { cls: (c % 9) + 1, c0: 6, c1: 9 } : null, cold: c === C.frozen, rough: k ? .7 : .1 });
const w = W * S, h = H * S, out = Buffer.alloc(w * h * rows.length * 4);
let t = 0;
rows.forEach((s, i) => { const a = performance.now(), p = paint(s, S); t += performance.now() - a; toRGBA(p, new Uint8ClampedArray(out.buffer, out.byteOffset + i * w * h * 4, w * h * 4)); });
fs.writeFileSync('/tmp/sheet.raw', out); console.log(JSON.stringify({ w, h, n: rows.length, ms: (t / rows.length).toFixed(1) }));
