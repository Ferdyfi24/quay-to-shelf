// The scan model at run time: a small convolutional network in plain JavaScript, no library.
// Weights are 8-bit integers stored as base64 (see training/train.py for how they were made).
import { COLS, MW, MH, paint, modelInput } from './xray.js';
import { CARGO } from './cargo.js';

const N = CARGO.length;

function bytes(b64) {
  const s = atob(b64), a = new Int8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i) << 24 >> 24;
  return a;
}

export function loadModel(src) {
  return { ...src, layers: src.layers.map((l) => {
    const q = bytes(l.w), w = new Float64Array(q.length);
    for (let i = 0; i < q.length; i++) w[i] = q[i] * l.scale;
    return { ...l, w, b: Float64Array.from(l.b) };
  }) };
}

// 2D convolution, channels last. padY/padX are zero borders. Skips zero inputs, ReLU leaves plenty.
function conv(x, h, w, ci, L, relu) {
  const { kh, kw, out: co, padY, padX } = L, H = h + 2 * padY - kh + 1, W = w + 2 * padX - kw + 1, y = new Float32Array(H * W * co), acc = new Float64Array(co);
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    for (let o = 0; o < co; o++) acc[o] = L.b[o];
    for (let i = 0; i < kh; i++) {
      const rr = r + i - padY; if (rr < 0 || rr >= h) continue;
      for (let j = 0; j < kw; j++) {
        const cc = c + j - padX; if (cc < 0 || cc >= w) continue;
        for (let k = 0; k < ci; k++) {
          const v = x[(rr * w + cc) * ci + k]; if (v === 0) continue;
          const at = ((i * kw + j) * ci + k) * co;
          for (let o = 0; o < co; o++) acc[o] += v * L.w[at + o];
        }
      }
    }
    for (let o = 0, at = (r * W + c) * co; o < co; o++) y[at + o] = relu && acc[o] < 0 ? 0 : acc[o];
  }
  return [y, H, W, co];
}

function pool([x, h, w, c]) {
  const H = h >> 1, W = w >> 1, y = new Float32Array(H * W * c);
  for (let r = 0; r < H; r++) for (let q = 0; q < W; q++) for (let k = 0; k < c; k++) {
    const a = (2 * r * w + 2 * q) * c + k, b = a + w * c;
    y[(r * W + q) * c + k] = Math.max(x[a], x[a + c], x[b], x[b + c]);
  }
  return [y, H, W, c];
}

// e^x from adds and multiplies only. Math.exp may differ in the last bit between browsers,
// and one flipped bit is enough to break a replay.
const LN2 = 0.6931471805599453;
function exp(x) {
  if (x < -40) return 0;
  const k = Math.floor(x / LN2), f = x - k * LN2; let t = 1, s = 1;
  for (let i = 1; i < 12; i++) { t = t * f / i; s += t; }
  for (let i = 0; i < k; i++) s *= 2;
  for (let i = 0; i > k; i--) s *= .5;
  return s;
}

// Class probabilities for each of the 16 columns.
export function predict(model, input) {
  let t = [input, MH, MW, 2];
  model.layers.forEach((L, i) => { t = conv(t[0], t[1], t[2], t[3], L, i < model.layers.length - 1); if (L.pool) t = pool(t); });
  const z = t[0], p = new Float32Array(COLS * N);
  for (let c = 0; c < COLS; c++) {
    let m = -1e9, s = 0; for (let k = 0; k < N; k++) m = Math.max(m, z[c * N + k]);
    for (let k = 0; k < N; k++) s += p[c * N + k] = exp(z[c * N + k] - m);
    for (let k = 0; k < N; k++) p[c * N + k] /= s;
  }
  return p;
}

// Compare what the scan shows with what the manifest says.
// match: how sure the model is that every loaded column holds the declared goods, 0..100.
// It is the mean of the three weakest columns, so a small hidden block cannot be averaged away.
export function verdict(p, declared) {
  const cols = [], own = [];
  for (let c = 0; c < COLS; c++) {
    let k = 0; for (let i = 1; i < N; i++) if (p[c * N + i] > p[c * N + k]) k = i;
    cols.push({ cls: k, p: Math.round(p[c * N + k] * 100) });
    if (p[c * N] < .5) own.push(p[c * N + declared]);
  }
  own.sort((a, b) => a - b);
  const w = own.slice(0, 3), match = w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length * 100) : 0;
  // neighbouring columns that agree with each other but not with the manifest become one box on screen
  const odd = [];
  for (let c = 0; c < COLS; c++) {
    const k = cols[c].cls; if (k === 0 || k === declared) continue;
    const l = odd[odd.length - 1];
    if (l && l.c1 === c && l.cls === k) { l.c1++; l.sum += cols[c].p; } else odd.push({ cls: k, c0: c, c1: c + 1, sum: cols[c].p });
  }
  return { match, cols, odd: odd.map((o) => ({ cls: o.cls, c0: o.c0, c1: o.c1, p: Math.round(o.sum / (o.c1 - o.c0)) })) };
}

export function scan(model, spec, declared) { return verdict(predict(model, modelInput(paint(spec))), declared); }
