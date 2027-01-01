// Our own trucks as the control tower sees them: each on its real road, a line showing what is left of the trip, and a proper place to
// stand once it has arrived. Close by they are full models with turning wheels, from far away they are tokens that grow as you rise.
import * as THREE from '../vendor/three.js';
import { FLEET, byId, PORT } from './map.js';
import { edges, nearest, route, lineFor, Line } from './net.js';
import { vehicle, poseVehicle, dropVehicle } from './cars.js';
import { legOf, TICK } from '../sim/tower.js';
import { G } from '../gfx/shared.js';

const hyp = Math.hypot, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), ease = (u) => u * u * (3 - 2 * u), BOXES = ['#2f86b8', '#e4502f', '#3f955f', '#eda921', '#8a2f22', '#5d6f7c', '#c9ccc8'], CAB = { trailer: '#eef2f1', wingbox: '#e0a012', cdd: '#d63c1f', cde: '#1f7f8a', mpv: '#f2f4f1' };
// Where trucks stand at a place, one after the other. In the terminal they wait on the road in front of the stacks.
const spots = new Map();
export function spotsAt(id) {
  let L = spots.get(id); if (L) return L; const o = byId[id]; if (!o) { L = []; for (const e of edges) if (e.port && e.c === 5) for (const s of [e.L * .3, e.L * .72]) { const q = e.at(s, e.lane(0)); L.push({ x: q.x, z: q.z, ry: Math.atan2(q.dz, -q.dx) }); } L.sort((a, b) => hyp(a.x - PORT.x, a.z - PORT.z) - hyp(b.x - PORT.x, b.z - PORT.z)); L = L.slice(0, 9); } else L = o.docks ? o.docks : [o.bay]; spots.set(id, L); return L;
}
export const backed = (p, type) => { const d = type === 'trailer' ? 4.2 : type === 'wingbox' ? .4 : type === 'mpv' ? -2.6 : -1.2; return { x: p.x + Math.cos(p.ry) * d, z: p.z - Math.sin(p.ry) * d, ry: p.ry }; };           // with its doors at the dock
// The way from where a truck stands to a place, on the left of real streets. at: the place it stands at, whose own street it takes
export function road(from, to, at) {
  const o = byId[to], h = byId[at], n = h ? { e: h.e, ...h.e.locate(from.x, from.z) } : nearest(from.x, from.z), q = n.e.at(n.s), dir = q.dx * Math.cos(from.ry) - q.dz * Math.sin(from.ry) > 0 ? 1 : -1, r = route({ e: n.e, s: n.s }, o || PORT.gate, h?.docks ? 0 : dir); if (r) { const l = lineFor(r.legs, from, o || null); if (l.length > 1) return l; } const p = o ? o.bay : spotsAt('port')[0]; return new Line([[from.x, from.z], [p.x, p.z]]);
}

const on = (l, s) => { const q = l.at(s, {}), o = s < 0 ? s : s > l.length ? s - l.length : 0; if (o) { q.x += Math.cos(q.ry) * o; q.z -= Math.sin(q.ry) * o; } return q; };
// A truck at k.s on its line k.line: both axles on it, so a long one cuts its corners the way it should. ds: metres since the last time
export function onLine(k, ds = 0) { const h = (k.f.base || 3) / 2, a = on(k.line, k.s + h), b = on(k.line, k.s - h), ry = Math.atan2(-(a.z - b.z), a.x - b.x), w = wrap(ry - k.ry); k.steer = Math.max(-1, Math.min(1, -w * 9)); k.ry = ry; k.x = (a.x + b.x) / 2; k.z = (a.z + b.z) / 2; if (k.tow && ds > 0) for (let n = Math.ceil(ds / .8), i = 0; i < n; i++) k.tow.ry += ds / n / 7.6 * Math.sin(wrap(k.ry - k.tow.ry)); }
// What the drawing, the ears and the traffic want to know about a truck that somebody else moves.
export const truckAt = (type, p) => { const f = FLEET[type]; return { f, type, x: p.x, z: p.z, ry: p.ry, y: 0, v: 0, steer: 0, lat: 0, acc: 0, tow: type === 'trailer' ? { ry: p.ry } : null, get fx() { return Math.cos(this.ry); }, get fz() { return -Math.sin(this.ry); }, get len() { return f.len; }, get wid() { return f.wide; } }; };

export class Convoy {
  constructor(city, hi) {
    this.C = city; this.hi = hi; this.K = new Map(); this.R = hi ? 330 : 190; const S = this.g = new THREE.Group(); city.scene.add(S); const body = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), m = new THREE.MeshStandardMaterial({ roughness: .62, metalness: 0 }); this.far = new THREE.InstancedMesh(body, m, 60); this.far.frustumCulled = false; this.far.count = 0; this.far.castShadow = false; this.far.setColorAt(0, new THREE.Color()); S.add(this.far); this.o = new THREE.Object3D(); this.c = new THREE.Color(); this.lanes = new Map(); this.wide = { value: 2.4 }; this.time = { value: 0 };
  }
  of(t) { let k = this.K.get(t.id); if (!k) { this.K.set(t.id, k = Object.assign(truckAt(t.type, this.stand(t.at, t)), { t, u: 1 })); } return k; }
  // the first free place there
  stand(id, t) { const L = spotsAt(id), used = new Set([...this.K.values()].filter((k) => k.t !== t && k.spot?.id === id).map((k) => k.spot.i)); let i = 0; while (i < L.length && used.has(i)) i++; const k = Math.min(i, L.length - 1), p = byId[id] && L.length > 1 ? backed(L[k], t.type) : L[k], n = i - k, r = this.K.get(t.id); if (r) r.spot = { id, i }; else this.first = { id, i }; let ry = p.ry; if (r && byId[id] && L.length === 1 && Math.abs(wrap(r.ry - ry)) > Math.PI / 2) ry += Math.PI; return { x: p.x - Math.cos(ry) * n * 14, z: p.z + Math.sin(ry) * n * 14, ry }; }
  // dt: seconds. sim: the day. cam: where we look from, el: how steeply
  step(dt, sim, cam, el = 1) {
    this.time.value += dt; const acc = sim.over ? 0 : sim.acc; for (const t of sim.trucks) {
      const k = this.of(t); k.spot ??= this.first; const L = legOf(t, acc); let ds = 0; if (L) {
        const key = `${t.job?.id}${L.a}>${L.b}`; if (k.key !== key) { k.key = key; k.goal = L.b; k.line = road(k, L.b, L.a); k.s = 0; k.spot = { id: 'road', i: 0 }; this.lane(k); } const s = Math.min(k.line.length, L.f * k.line.length), s1 = Math.max(k.s, k.s + (s - k.s) * Math.min(1, dt * 14)); ds = s1 - k.s; k.s = s1; onLine(k, ds);
      } else if (k.key) { k.key = null; this.unlane(k); const p = this.stand(t.at, t); k.from = { x: k.x, z: k.z, ry: k.ry, tow: k.tow?.ry }; k.to = p; k.u = 0; k.line = null; }
      if (k.u < 1) { k.u = Math.min(1, k.u + dt / 1.7); const u = ease(k.u), x = k.x, z = k.z; k.x = k.from.x + (k.to.x - k.from.x) * u; k.z = k.from.z + (k.to.z - k.from.z) * u; k.ry = k.from.ry + wrap(k.to.ry - k.from.ry) * u; if (k.tow) k.tow.ry = k.from.tow + wrap(k.to.ry - k.from.tow) * u; ds = 0; k.v = hyp(k.x - x, k.z - z) / Math.max(dt, .001) * .6; } else { const v = ds / Math.max(dt, .001); k.acc = (v - k.v) * .5; k.v = v; }
    }
    for (const [id, k] of this.K) if (!sim.trucks.includes(k.t)) { this.unlane(k); this.drop(k); this.K.delete(id); } this.show(dt, cam, el);
  }
  show(dt, cam, el) {
    const { far, o, c } = this, night = G.uLamp.value; let n = 0, made = 0; for (const k of this.K.values()) {
      const d = hyp(cam.x - k.x, cam.y, cam.z - k.z), near = d < (k.g ? this.R * 1.25 : this.R); if (near && !k.g && !made++) { k.g = vehicle(k.type, CAB[k.type] === '#eef2f1' ? '#e7ebe9' : CAB[k.type], BOXES[(k.t.id.charCodeAt(1) * 3 + k.t.id.charCodeAt(0)) % BOXES.length], this.C.mat, this.C.signs[0]); this.g.add(k.g); } else if (!near && k.g) this.drop(k);
      if (k.g) { poseVehicle(k.g, k, dt, k.v < .3 && !!k.key, night); if (k.warn && Math.floor(this.time.value * 2.6) % 2) for (const s of [-1, 1]) { this.C.dot(k.x + k.fx * k.f.len / 2 - k.fz * s * k.f.wide * .4, .8, k.z + k.fz * k.f.len / 2 + k.fx * s * k.f.wide * .4, 1, .5, .04, 2.2); this.C.dot(k.x - k.fx * k.f.len / 2 - k.fz * s * k.f.wide * .4, .9, k.z - k.fz * k.f.len / 2 + k.fx * s * k.f.wide * .4, 1, .5, .04, 2.2); } continue; }
      if (n > 56) continue; const z = Math.max(1, Math.min(6.4, d / 215)), put = (x, y, w, h, q, ry, col) => { o.position.set(k.x + Math.cos(ry) * x * z, y * z, k.z - Math.sin(ry) * x * z); o.rotation.y = ry; o.scale.set(w * z, h * z, q * z); o.updateMatrix(); far.setMatrixAt(n, o.matrix); far.setColorAt(n++, c.set(col)); }, L = k.f.len, W = k.f.wide * 1.1, box = BOXES[(k.t.id.charCodeAt(1) * 3 + k.t.id.charCodeAt(0)) % BOXES.length];
      if (k.type === 'trailer') { put(1.6, .3, 3, 2.9, W, k.ry, '#f4f6f4'); put(-6, 1, 12, 2.7, W, k.tow.ry, box); } else if (k.type === 'mpv') put(0, .2, L, 1.6, W, k.ry, '#f4f6f4'); else { put(L * .36, .3, L * .28, 2.4, W, k.ry, CAB[k.type]); put(-L * .14, .7, L * .7, 2.7, W, k.ry, '#f4f6f4'); }
    }
    far.count = n; far.visible = n > 0; far.instanceMatrix.needsUpdate = true; if (far.instanceColor) far.instanceColor.needsUpdate = true;
    this.wide.value = Math.max(1.5, Math.min(9, hyp(cam.y, 40) * .0072)); const near = Math.max(0, Math.min(1, (hyp(cam.y, 0) - 9) / 40)); for (const L of this.lanes.values()) { L.mesh.visible = near > .02; L.from.value = L.k.s; L.m.depthTest = el < .55; L.a.value = (L.k.pick ? 1 : .55) * near; L.c.value.set(L.k.color || '#19c3b2'); L.mesh.renderOrder = L.k.pick ? 6 : 5; }
  }
  // the rest of the way as a band on the road
  lane(k) {
    this.unlane(k); const P = [], D = [], S = [], I = [], l = k.line, q = {}, n = Math.max(2, Math.ceil(l.length / 3.2)); for (let i = 0; i <= n; i++) { const s = l.length * i / n; l.at(s, q); const nx = Math.sin(q.ry), nz = Math.cos(q.ry); for (const e of [-1, 1]) { P.push(q.x, .22, q.z); D.push(nx * e, e, nz * e); S.push(s); } if (i) { const a = i * 2; I.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('side', new THREE.Float32BufferAttribute(D, 3)); g.setAttribute('along', new THREE.Float32BufferAttribute(S, 1)); g.setIndex(I); const U = { from: { value: 0 }, a: { value: .5 }, c: { value: new THREE.Color() } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...U, wide: this.wide, time: this.time }, vertexShader: 'attribute vec3 side; attribute float along; uniform float wide; varying float s, e; void main(){ s = along; e = side.y; gl_Position = projectionMatrix * viewMatrix * vec4(position + vec3(side.x, 0., side.z) * wide, 1.); }', fragmentShader: 'uniform float from, a, time, wide; uniform vec3 c; varying float s, e; void main(){ if (s < from) discard; float g = wide * 9., d = fract((s - time * g * .55) / g), k = smoothstep(0., .1, d) * (1. - smoothstep(.42, .52, d)), r = 1. - smoothstep(.62, 1., abs(e)); gl_FragColor = vec4(mix(c, vec3(1.), k * .55), a * (.55 + .45 * k) * r); \n#include <colorspace_fragment>\n}' });
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; this.g.add(mesh); this.lanes.set(k.t.id, { k, m, mesh, ...U });
  }
  unlane(k) { const L = this.lanes.get(k.t.id); if (!L) return; this.g.remove(L.mesh); L.mesh.geometry.dispose(); L.m.dispose(); this.lanes.delete(k.t.id); }
  drop(k) { if (!k.g) return; this.g.remove(k.g); dropVehicle(k.g); k.g = null; }
  // what the traffic has to mind: only those that are close
  near(x, z, r = 230) { const L = []; for (const k of this.K.values()) if (hyp(k.x - x, k.z - z) < r) L.push(k); return L; }
  dispose() { for (const k of this.K.values()) { this.unlane(k); this.drop(k); } this.K.clear(); this.C.scene.remove(this.g); this.far.geometry.dispose(); this.far.material.dispose(); this.far.dispose?.(); }
}
void TICK;
