// A container that really dents. Its walls are cut into small panels; a knock pushes the ones around it in, and the steel stays bent.
import * as THREE from '../vendor/three.js';
import { Solid } from '../gfx/solid.js';

const B = (w, h, d, a = 1, b = 1, c = 1) => new THREE.BoxGeometry(w, h, d, a, b, c), ruck = (x, y, z) => Math.sin(x * 7.3 + y * 3.1) * .5 + Math.sin(y * 9.7 - z * 5.3 + x * 2.2) * .5;
export class DentBox { // 20 ft, long side along x, doors on +x, origin in the middle of its floor; scale: units per metre
  constructor(mat, scale = 1) {
    const k = new Solid(9000), G = 'paint!:#c9c9c9', S = 'plate:#a4acae'; k.geo(B(6.06, 2.59, 2.44, 26, 10, 10), 'box!:#fff', 0, 1.295, 0); for (const e of [-1, 1]) for (const q of [-1, 1]) k.geo(B(.16, 2.6, .16, 1, 10, 1), G, e * 2.97, 1.3, q * 1.16); for (const q of [-1, 1]) k.geo(B(6.06, .13, .1, 26, 1, 1), G, 0, .065, q * 1.18).geo(B(6.06, .1, .1, 26, 1, 1), G, 0, 2.55, q * 1.18);
    k.geo(B(.03, 2.3, .03, 1, 10, 1), 'paint:#1b1e20', 3.05, 1.27, 0); for (const z of [-.86, -.36, .36, .86]) k.geo(B(.04, 2.36, .04, 1, 10, 1), S, 3.08, 1.28, z).box(.05, .06, .3, S, 3.1, 1.05, z); k.box(.02, .4, .5, 'paint!:#efefef', 3.06, 1.7, .6);
    const m = this.m = k.instanced(mat, 1), g = m.geometry; g.scale(scale, scale, scale); g.deleteAttribute('normal'); g.computeVertexNormals(); m.setColorAt(0, new THREE.Color('#fff')); m.count = 0; const A = g.attributes; this.home = [A.position.array.slice(), A.normal.array.slice(), A.tint.array.slice()]; this.k = scale; this.n = 0; for (const a of [A.position, A.normal, A.tint]) a.setUsage(THREE.DynamicDrawUsage);
  }
  // as it left the factory
  fresh() { if (!this.n) return; this.n = 0; const A = this.m.geometry.attributes; [A.position, A.normal, A.tint].forEach((a, i) => { a.array.set(this.home[i]); a.needsUpdate = true; }); }
  // p: where, in the box's own units. d: the way it is pushed. r: how wide. deep: how far, both in metres
  dent(p, d, r, deep) {
    this.n++; const g = this.m.geometry, P = g.attributes.position.array, T = g.attributes.tint.array, k = this.k, R = r * k, D = deep * k, most = .42 * k, H = this.home[0];
    for (let i = 0, j = 0; i < P.length; i += 3, j += 4) { const x = H[i] - p[0], y = H[i + 1] - p[1], z = H[i + 2] - p[2], q = (x * x * .55 + y * y + z * z * .8) / (R * R); if (q >= 1) continue; const w = (1 - q) ** 2, s = D * w * (.82 + .34 * ruck(H[i] / k, H[i + 1] / k, H[i + 2] / k)); for (let c = 0; c < 3; c++) { const v = P[i + c] + d[c] * s - H[i + c]; P[i + c] = H[i + c] + Math.max(-most, Math.min(most, v)); } P[i + 1] += Math.sin(H[i] / k * 11) * s * .12; const l = 1 - .55 * w; T[j] *= l; T[j + 1] *= l; T[j + 2] *= l; }
    g.computeVertexNormals(); g.attributes.position.needsUpdate = g.attributes.tint.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  put(matrix, color) { this.m.count = 1; this.m.setMatrixAt(0, matrix); this.m.setColorAt(0, color); this.m.instanceMatrix.needsUpdate = this.m.instanceColor.needsUpdate = true; }
  hide() { this.m.count = 0; }
}
