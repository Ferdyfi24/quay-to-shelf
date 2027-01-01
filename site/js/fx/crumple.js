// Bends sheet metal. Corners near a knock are pushed in, with folds that depend on where they sit, and stay there; the faces around them get
// new normals, so the light shows the dent.
const hash = (x, y, z) => { const s = Math.sin(Math.round(x * 50) * 12.99 + Math.round(y * 50) * 78.23 + Math.round(z * 50) * 37.72) * 43758.5453; return s - Math.floor(s); };
// at, n: where and which way it is pushed, in the axes of the geometry. depth, R: how far in, and how wide, in metres
export function crumple(g, at, n, depth, R = 1, max = .45) {
  const A = g.attributes.position, N = g.attributes.normal, P = A.array, o = (g.userData.p0 ??= P.slice()), M = N.array, k0 = M instanceof Int8Array ? 127 : 1; g.userData.n0 ??= M.slice(); const hit = g.userData.hit ??= new Uint8Array(P.length / 3), W = g.attributes.wheelAt?.array; let any = false; // wheels stay round
  for (let i = 0, j = 0; i < P.length; i += 3, j++) {
    if (W && W[j * 4 + 3]) continue;
    const dx = o[i] - at[0], dy = (o[i + 1] - at[1]) * .8, dz = o[i + 2] - at[2], d = Math.hypot(dx, dy, dz); if (d > R) continue; const u = 1 - d / R, h = hash(o[i], o[i + 1], o[i + 2]), k = depth * u * (2 - u) * (.55 + .9 * h), q = (h - .5) * depth * u * .7;
    let x = P[i] - o[i] + n[0] * k - n[2] * q, y = P[i + 1] - o[i + 1] + (n[1] || 0) * k + (hash(o[i + 2], o[i], 3) - .55) * depth * u * .5, z = P[i + 2] - o[i + 2] + n[2] * k + n[0] * q; const l = Math.hypot(x, y, z); if (l > max) { x *= max / l; y *= max / l; z *= max / l; } P[i] = o[i] + x; P[i + 1] = Math.max(.05, o[i + 1] + y); P[i + 2] = o[i + 2] + z; hit[j] = 1; any = true;
  }
  if (!any) return false; const I = g.index.array; for (let t = 0; t < I.length; t += 3) {
    const a = I[t], b = I[t + 1], c = I[t + 2]; if (!hit[a] && !hit[b] && !hit[c]) continue; const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, vx = P[c * 3] - ax, vy = P[c * 3 + 1] - ay, vz = P[c * 3 + 2] - az, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z); if (l < 1e-9) continue;
    for (const v of [a, b, c]) if (hit[v]) { const p = v * 4, wx = M[p] / k0 * .35 + x / l * .65, wy = M[p + 1] / k0 * .35 + y / l * .65, wz = M[p + 2] / k0 * .35 + z / l * .65, w = Math.hypot(wx, wy, wz) || 1; M[p] = wx / w * k0; M[p + 1] = wy / w * k0; M[p + 2] = wz / w * k0; }
  }
  A.needsUpdate = N.needsUpdate = true; return true;
}
// as good as new
export function iron(g) { const u = g.userData; if (!u.p0 || !u.hit) return; g.attributes.position.array.set(u.p0); g.attributes.normal.array.set(u.n0); u.hit.fill(0); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; }
