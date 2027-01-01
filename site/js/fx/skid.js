// Rubber on the road: every wheel that slides leaves a dark strip behind. The oldest pieces make room for new ones.
import * as THREE from '../vendor/three.js';

export class Skids {
  constructor(scene, n = 900) {
    this.n = n; this.i = 0; this.last = new Map(); this.P = new Float32Array(n * 12); this.A = new Float32Array(n * 8); const I = new Uint32Array(n * 6); for (let i = 0; i < n; i++) I.set([0, 1, 2, 0, 2, 3].map((k) => i * 4 + k), i * 6); for (let i = 0; i < n * 4; i++) this.P[i * 3 + 1] = -9;
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('a', new THREE.BufferAttribute(this.A, 2).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(I, 1));
    this.m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute vec2 a; varying vec2 v; varying vec3 w; void main(){ v = a; w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; varying vec3 w; void main(){ float e = 1. - pow(abs(v.y), 4.), r = .72 + .28 * sin(v.y * 9.4); float s = fract(sin(dot(floor(w.xz * 26.), vec2(12.99, 78.23))) * 43758.55); gl_FragColor = vec4(vec3(.012), v.x * e * r * (.72 + .28 * s)); }' })); this.m.frustumCulled = false; this.m.renderOrder = 2; this.m.visible = false; scene.add(this.m); this.scene = scene;
  }
  // id: which wheel. a: how dark, 0 when it rolls again. fx, fz: the way the tyre points, w: how wide it is
  mark(id, x, z, a, w = .2) {
    const L = this.last.get(id); if (a <= .02) { if (L) this.last.delete(id); return; } if (!L) { this.last.set(id, { x, z, a: 0 }); return; } const dx = x - L.x, dz = z - L.z, d = Math.hypot(dx, dz); if (d < .14) return; if (d > 3) { this.last.set(id, { x, z, a: 0 }); return; } const nx = -dz / d * w / 2, nz = dx / d * w / 2, ox = L.nx ?? nx, oz = L.nz ?? nz, i = this.i = (this.i + 1) % this.n;
    this.P.set([L.x - ox, .034, L.z - oz, L.x + ox, .034, L.z + oz, x + nx, .034, z + nz, x - nx, .034, z - nz], i * 12); this.A.set([L.a, -1, L.a, 1, a, 1, a, -1], i * 8); this.last.set(id, { x, z, a, nx, nz }); this.m.visible = this.dirty = true;
  }
  flush() { if (!this.dirty) return; this.dirty = false; this.geo.attributes.position.needsUpdate = this.geo.attributes.a.needsUpdate = true; }
  dispose() { this.scene.remove(this.m); this.geo.dispose(); this.m.material.dispose(); }
}
