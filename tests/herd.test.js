// The plain shapes that stand in for distant vehicles must fill the same space as the detailed ones, or they would jump when they change places.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS, trafficMesh, plainMesh } from '../site/js/city/cars.js';
import { MeshBasicMaterial } from '../site/js/vendor/three.js';

const mat = new MeshBasicMaterial(), box = (m) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox; };
test('every vehicle has a plain shape of the same size with a tenth of the corners', () => {
  KINDS.forEach((k, i) => { const a = trafficMesh(i, mat, 1), b = plainMesh(i, mat, 1), A = box(a), B = box(b), n = a.geometry.attributes.position.count, m = b.geometry.attributes.position.count; assert.ok(m * 7 < n, `${k.n}: ${m} of ${n}`); for (const [e, room] of [['x', .3], ['y', .32], ['z', .3]]) for (const s of ['min', 'max']) assert.ok(Math.abs(A[s][e] - B[s][e]) < room, `${k.n} ${s}.${e}: ${A[s][e].toFixed(2)} and ${B[s][e].toFixed(2)}`); });
});
test('the faces of the plain shapes look outwards', () => {
  KINDS.forEach((k, i) => { const g = plainMesh(i, mat, 1).geometry, P = g.attributes.position, N = g.attributes.normal, I = g.index; for (let t = 0; t < I.count; t += 3) { const [a, b, c] = [0, 1, 2].map((q) => I.getX(t + q)), v = (q) => [P.getX(q), P.getY(q), P.getZ(q)], [A, B, C] = [a, b, c].map(v), u = B.map((x, j) => x - A[j]), w = C.map((x, j) => x - A[j]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l < 1e-7) continue; const d = (n[0] * N.getX(a) + n[1] * N.getY(a) + n[2] * N.getZ(a)) / l; assert.ok(d > .2, `${k.n}, triangle ${t / 3}: ${d.toFixed(2)}`); } });
});
