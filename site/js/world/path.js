// Movement helpers. No 3D library here, so the tests and the bots can use them too.
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
const turn = (a, b, k) => { let d = (b - a) % Math.PI; if (d > Math.PI / 2) d -= Math.PI; if (d < -Math.PI / 2) d += Math.PI; return a + d * k; }; // boxes look the same from both ends

// Keyframes: [[t, x, y, z, ry], ...]. Each leg eases in and out.
export function keys(p, K, out = {}) {
  p = clamp01(p); let i = 0; while (i < K.length - 2 && p > K[i + 1][0]) i++;
  const a = K[i], b = K[i + 1], k = smooth((p - a[0]) / Math.max(1e-6, b[0] - a[0]));
  out.x = lerp(a[1], b[1], k); out.y = lerp(a[2], b[2], k); out.z = lerp(a[3], b[3], k); out.ry = turn(a[4], b[4], k); return out;
}

// A road: corner points turned into a smooth line you can walk along by distance.
const cache = new Map();
export function road(pts, r = 1.8) {
  const id = pts.join('|') + r; if (cache.has(id)) return cache.get(id);
  const P = []; const push = (x, z) => { const l = P[P.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > .02) P.push([x, z]); };
  pts.forEach(([x, z], i) => {
    if (i === 0 || i === pts.length - 1) return push(x, z);
    const A = pts[i - 1], B = pts[i + 1], la = Math.hypot(x - A[0], z - A[1]) || 1, lb = Math.hypot(B[0] - x, B[1] - z) || 1, q = Math.min(r, la / 2, lb / 2);
    const s = [x + (A[0] - x) / la * q, z + (A[1] - z) / la * q], e = [x + (B[0] - x) / lb * q, z + (B[1] - z) / lb * q];
    for (let k = 0; k <= 6; k++) { const t = k / 6, u = 1 - t; push(u * u * s[0] + 2 * u * t * x + t * t * e[0], u * u * s[1] + 2 * u * t * z + t * t * e[1]); }
  });
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = D[D.length - 1] || 1;
  const o = { length: L, at(u, out = {}) {
    const d = clamp01(u) * L; let i = 1; while (i < D.length - 1 && D[i] < d) i++;
    const a = P[i - 1], b = P[i] || a, k = (d - D[i - 1]) / Math.max(1e-6, D[i] - D[i - 1]);
    out.x = lerp(a[0], b[0], k); out.z = lerp(a[1], b[1], k); out.y = 0; out.ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); return out;
  } };
  cache.set(id, o); return o;
}
