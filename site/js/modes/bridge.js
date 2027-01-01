// Between two jobs: somebody rings, a truck takes you along, people wait where the next job is. It all happens in the same city the
// jobs are in, so the story goes on where the last one stopped. What is said and done stands in ways.js; this file films it.
import * as THREE from '../vendor/three.js';
import { t, getLang } from '../i18n.js';
import { $, esc } from '../ui/dom.js';
import { G } from '../gfx/shared.js';
import { Talk } from '../ui/talk.js';
import { ears } from '../ui/hear.js';
import { sfx } from '../ui/sound.js';
import { Flow } from '../city/flow.js';
import { vehicle, poseVehicle, dropVehicle } from '../city/cars.js';
import { byId, DEPOT, PORT } from '../city/map.js';
import { road, spotsAt, backed, truckAt, onLine } from '../city/convoy.js';
import { blink } from '../city/folk.js';
import { BODY, me } from '../city/cast.js';
import { hash } from '../sim/rng.js';

const hyp = Math.hypot, lerp = (a, b, u) => a + (b - a) * u, ease = (u) => u * u * (3 - 2 * u), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), turn = (x, z, X, Z) => Math.atan2(-(Z - z), X - x), STOP = Symbol('stop'), L = () => (getLang() === 'id' ? 1 : 0);
const EYE = [1.5, 1.58, 1.45, 1.56, 1.5, 1.4, 1.42, 1.38];                                                                 // how high the eyes are, by the way somebody is dressed
const dock = (d) => ({ x: d.x, z: d.z, fx: Math.cos(d.ry), fz: -Math.sin(d.ry), ry: d.ry });
// where a truck of this kind stands at one of the docks of a place
export const slot = (o, i, type) => backed(o.docks[i], type);
// Where scenes play. Every place has its own axes: forward and to the left of it, in metres. forward is where a truck that stands there looks.
export const PLACE = {
  quay: () => ({ x: 196, z: -807, fx: 1, fz: 0, ry: 0, street: [200, -590] }), // along the quay towards the morning sun, the ship on the left
  scan: () => ({ x: 270, z: -676, fx: 1, fz: 0, ry: 0, street: [200, -590] }), // the gate that looks through containers
  gate: () => ({ x: 212, z: -628, fx: 0, fz: 1, ry: -Math.PI / 2 }), // out of the terminal
  dc: (i = 2) => dock(DEPOT.docks[i]), port: (i = 1) => dock(PORT.docks[i]), shop: (id) => dock(byId[id].bay),
};

export class Bridge {
  // way: what happens, a function that gets this. to(): the next job. link: coming straight from the last one, so show the way there too
  constructor(app, { way, to, link = false, title = '', no = '', foot = '' }) { Object.assign(this, { app, way, to, link, titled: title, no, foot }); this.A = new Map(); this.V = new Map(); this.waits = []; this.t = this.since = 0; this.ownClock = true; this.look = [0, 0, 0]; this.pos = [0, 0, 0]; this.shot = null; this.side = 1; this.seed = hash(title || 'way'); this.mine = { paint: app.p.paint, box: '#176a78' }; }
  async enter() {
    const app = this.app, E = app.engine, C = this.C = await app.town(); if (this.gone) return; this.cam = new THREE.PerspectiveCamera(38, 1, .1, 4200); C.low = false; C.folk?.faces(); E.weather.rate = 0; document.body.classList.add('cine');
    app.view.borrow(C.scene, this.cam, () => (E.hi && !app.calm ? (G.uWet.value ? { y: 0, hide: C.wetStuff } : this.look[2] < -560 && this.pos[1] < 260 ? { y: -1.3, hide: [C.water] } : null) : null));
    app.hud.innerHTML = `<button class="skip">${t('skip')}</button>`; $('.skip', app.hud).onclick = () => { sfx.tap(); this.skip(); }; this.kd = (e) => { if (e.key === 'Escape') this.skip(); }; addEventListener('keydown', this.kd);
    this.talk = new Talk(app, { auto: true, on: (q) => this.heard(q) }); this.resize(); const up = new Promise((ok) => { this.up = ok; }); this.run(); await up;
  }
  async run() { try { await this.way(this); } catch (e) { if (e !== STOP) console.error(e); } this.up?.(); if (this.gone || this.sent) return; this.sent = true; this.talk.close(); await this.to(this.match, this); }
  skip() { if (this.over) return; this.over = true; this.match = false; this.talk.cut(); this.app.closeSheet(); for (const w of this.waits.splice(0)) w[1](); for (const a of this.A.values()) a.ok?.(); }
  ok() { if (this.over || this.gone) throw STOP; }

  // ---- what a story can ask for ------------------------------------------------------------------
  // Another place. set: puts people and trucks there while the picture is dark. cut: no darkness in between
  async go(place, { hour, rain = 0, cut = false, x = 0, z = 0 } = {}, set = () => {}) {
    this.ok(); const app = this.app, C = this.C, W = app.engine.weather, first = !this.flow; if (!first && !cut) await app.dip(true, 260); if (this.gone) return; const F = this.F = typeof place === 'string' ? PLACE[place]() : place, at = [F.x + x, F.z + z];
    this.A.clear(); for (const k of [...this.V.keys()]) this.drop(k); this.flow?.dispose(); const S = F.street || at; this.flow = new Flow(C, app.engine.hi ? 46 : 15, { x: S[0], z: S[1], radius: F.street ? 225 : 190, seed: this.seed + (this.sets = (this.sets || 0) + 1) }); this.flow.soft = true; this.here = S; if (hour != null) await W.at(typeof hour === 'string' ? W.named(hour) : hour, rain); this.shot = null; this.side = 1; this.last = null; await C.warm(...at); if (this.gone) return; set(this); this.aim(0); this.up?.(); this.up = null; if (!first && !cut) app.dip(false, 380); else if (first) app.dip(false, 1); this.ok();
  }
  P(a, c) { const F = this.F; return [F.x + F.fx * a + F.fz * c, F.z + F.fz * a - F.fx * c]; }
  // somebody stands there: a metres forward, c to the left. who: a key of the cast, 'you', or a person with a body
  put(key, a, c, o = {}) { const [x, z] = this.P(a, c), w = o.who; this.A.set(key, { key, x, z, ry: 0, new: true, body: w?.body || BODY[key] || me(this.app.p.id), clip: 'idle', ph: hash(key) % 97 / 97, v: 0, ...o }); return this; }
  walk(key, a, c, v = 1.35) { const A = this.A.get(key), [x, z] = this.P(a, c); return new Promise((ok) => { A.ok?.(); Object.assign(A, { to: [x, z], v, ok }); }).then(() => this.ok()); }
  // a truck of ours: at a place with axes of its own, or on a line
  truck(key, type, p, { paint = '#176a78', box = '#176a78', body } = {}) { const C = this.C, k = truckAt(type, { x: p.x, z: p.z, ry: p.ry }); k.g = vehicle(type, paint, box, C.mat, C.signs[0]); k.brand = body; C.scene.add(k.g); this.V.set(key, k); poseVehicle(k.g, k, 0, false, 0); return k; }
  drop(key) { const k = this.V.get(key); if (!k) return; this.C.scene.remove(k.g); dropVehicle(k.g); this.V.delete(key); }
  // it drives from one place to another, the way the streets go. from: how many metres are behind it already
  ride(key, from, to, { v = 9, s = 0, start } = {}) { const k = this.V.get(key), p = start || spotsAt(from)[0]; k.line = road(p, to, from); k.s = s; k.go = k.v = v; onLine(k); if (k.tow) { const h = k.line.at(Math.max(0, s - 9), {}); k.tow.ry = Math.atan2(-(k.z - h.z), k.x - h.x); } return k; }
  // how far along its line the truck passes this point
  passing(key, x, z) { const l = this.V.get(key).line; let s = 0, d = 1e9; for (let q = 0; q < l.length; q += 2) { const a = l.at(q, {}), e = hyp(a.x - x, a.z - z); if (e < d) { d = e; s = q; } } return s; }
  // until the shot has come to its end
  land() { const s = this.shot; return this.sec(Math.max(.1, (s?.sec || 0) * .97 - this.since)); }
  sec(n) { return new Promise((ok) => this.waits.push([this.t + n, ok])).then(() => this.ok()); }
  // the hour moves on: to this one, within so many seconds
  lapse(hour, sec) { const W = this.app.engine.weather; this.clock = { W, n: ((hour - W.hour) % 24 + 24) % 24, t0: this.t, sec, at: 0 }; return this.sec(sec); }
  // rain moves in within so many seconds, or away again
  storm(sec, to = 1) { const W = this.app.engine.weather; W.make('rain'); W.hold = to; this.sky = { W, a: W.cloud, to, t0: this.t, sec }; }
  title() { const e = document.createElement('div'); e.className = 'opening'; e.innerHTML = `<span>${esc(this.no)}</span><h2>${esc(this.titled)}</h2>`; this.app.hud.append(e); setTimeout(() => e.remove(), 5200); }
  // Somebody says something, one after the other. [who, [en, id], { via, cam }]; the camera finds whoever speaks, unless cam says otherwise.
  async say(...lines) { this.ok(); const ok = await this.talk.run(lines.map(([who, say, o = {}]) => ({ who, say, ...o, foot: o.foot ? this.foot : '' }))); this.speaker = null; if (!ok) this.skip(); this.ok(); this.talk.close(); }
  // glide: so many seconds to get there from where the camera is, instead of a cut
  cut(k, o = {}) { if (o.glide) this.from = { p: [...this.pos], l: [...this.look], fov: this.cam.fov }; this.shot = { k, ...o }; this.since = 0; }

  // ---- people --------------------------------------------------------------------------------------
  heard(q) { const key = q.key || (typeof q.who === 'string' ? q.who : null), S = key && this.A.get(key), far = !!q.via; this.speaker = key || q.who; this.far = far; if (q.cam) return typeof q.cam === 'string' ? this.cut(q.cam, { s: key }) : q.cam === true ? null : this.cut(q.cam.k, { s: key, ...q.cam }); if (far || !S) { if (!this.shot) this.cut('group'); return; } const n = (this.lines = (this.lines || 0) + 1); if (!this.shot || this.shot.k === 'free') this.cut('group', { s: key }); else this.cut(n % 3 === 0 ? 'close' : 'over', { s: key }); }
  // the one somebody talks to: you, or whoever stands closest
  other(key) { const S = this.A.get(key); let b = null, d = 1e9; for (const o of this.A.values()) if (o !== S) { const q = hyp(o.x - S.x, o.z - S.z) - (o.key === 'you' ? 5 : 0); if (q < d) { d = q; b = o; } } return b; }
  people(dt, now) {
    const K = this.C.folk, more = this.C.life.people.more ??= []; for (const a of this.A.values()) {
      let go = false; if (a.to) { const dx = a.to[0] - a.x, dz = a.to[1] - a.z, d = hyp(dx, dz), s = Math.min(d, a.v * dt); if (d < .05) { a.to = null; a.ok?.(); a.ok = null; } else { a.x += dx / d * s; a.z += dz / d * s; a.ph += s / 1.45; a.want = Math.atan2(-dz, dx); go = true; } }
      const mine = this.speaker === a.key || this.speaker === a.who, listen = this.speaker && this.far && a.key === 'you'; if (!go) { const f = a.face, o = f === 'cam' ? { x: this.pos[0], z: this.pos[2] } : Array.isArray(f) ? { x: this.P(...f)[0], z: this.P(...f)[1] } : f && this.A.get(f) || (mine ? this.other(a.key) : this.A.get(this.speaker) && this.speaker !== a.key ? this.A.get(this.speaker) : this.other(a.key)); if (o) a.want = turn(a.x, a.z, o.x, o.z); }
      if (a.new) { a.ry = a.want || 0; a.new = false; } else a.ry += wrap((a.want ?? a.ry) - a.ry) * (1 - Math.exp(-dt * 6.5)); if (!K) continue; const clip = go ? (a.v > 2.6 ? 'run' : a.go || 'walk') : listen ? 'radio' : mine ? (this.far ? 'radio' : a.say || 'talk') : a.clip;
      K.put(a.body, a.x, a.y || .05, a.z, a.ry, clip, go ? a.ph : now * .25 + a.ph, { face: [mine ? this.talk.jaw() : 0, blink(now, a.body.seed)] }); more.push({ x: a.x, z: a.z, fx: 1, fz: 0, v: 0, len: .6, wid: .7 });
    }
  }
  trucks(dt, now) {
    const night = G.uLamp.value; for (const k of this.V.values()) { let ds = 0; if (k.line) { const a = k.line.at(k.s, {}).ry, b = k.line.at(Math.min(k.line.length, k.s + 11), {}).ry, end = k.line.length - k.s, want = Math.min(k.go * (1 - .62 * Math.min(1, Math.abs(wrap(b - a)) / 1.1)), k.stop === false ? 99 : Math.sqrt(Math.max(0, 2 * 2.2 * (end - .1)))), v = k.v; k.v += clamp(want - k.v, -5 * dt, 2.4 * dt); k.acc = (k.v - v) / Math.max(dt, .001); ds = Math.min(end, k.v * dt); k.s += ds; if (ds > 0) onLine(k, ds); if (end < .15) { k.v = 0; k.line = null; k.ok?.(); } }
      poseVehicle(k.g, k, dt, k.acc < -1.2, night); if (k.v > 1) this.flow.yield(k); }
  }

  // ---- the camera ------------------------------------------------------------------------------------
  // from local axes to the world; of a truck, if one is named
  W(q, key) { const k = key && this.V.get(key), F = k ? { x: k.x, z: k.z, fx: k.fx, fz: k.fz } : this.F; return [F.x + F.fx * q[0] + F.fz * q[1], q[2], F.z + F.fz * q[0] - F.fx * q[1]]; }
  // Every kind of shot says where the camera stands, what it looks at, and through which lens.
  frameOf(s) {
    const n = this.since, u = Math.min(1, n * .045), A = this.A, S = A.get(s.s) || A.get(this.speaker) || [...A.values()][0], sd = s.side ?? this.side;
    if (s.k === 'free' || s.k === 'truck') { const m = s.p2 ? (s.lin ? Math.min(1, n / s.sec) : ease(Math.min(1, n / s.sec))) : 0, mix = (a, b) => (b ? a.map((v, i) => lerp(v, b[i], m)) : a); return { p: this.W(mix(s.p, s.p2), s.of), l: this.W(mix(s.l, s.l2), s.of), fov: s.fov || 38 }; }
    if (s.k === 'world') { const m = ease(Math.min(1, n / s.sec)), p = s.p2.map((v, i) => lerp(s.p[i], v, m)), l = s.l2.map((v, i) => lerp(s.l[i], v, ease(Math.min(1, n / (s.sec * .8))))); p[1] += Math.sin(Math.PI * m) * (s.up || 0); return { p, l, fov: lerp(s.fov || 38, s.fov2 || s.fov || 38, m) }; }
    if (!S) return { p: [...this.pos], l: [...this.look], fov: 38 }; const O = s.q ? A.get(s.q) : this.other(S.key), head = EYE[S.body.kit] * (S.body.size || 1);
    if (s.k === 'group' || s.k === 'track') { const L2 = s.keys ? s.keys.map((k) => A.get(k)) : [...A.values()].filter((a) => hyp(a.x - S.x, a.z - S.z) < 4.2), cx = L2.reduce((a, b) => a + b.x, 0) / L2.length, cz = L2.reduce((a, b) => a + b.z, 0) / L2.length, go = s.k === 'track' ? L2[0].ry : 0, F = s.k === 'track' ? { fx: Math.cos(go), fz: -Math.sin(go) } : this.F, R = Math.max(1, ...L2.map((a) => hyp(a.x - cx, a.z - cz))), d = (s.d || 2.5 + R * 1.5) * (1 - u * .12), ang = (s.az ?? .9) * sd, fx = F.fx * Math.cos(ang) + F.fz * Math.sin(ang), fz = F.fz * Math.cos(ang) - F.fx * Math.sin(ang); return { p: [cx + fx * d, s.y || 1.55, cz + fz * d], l: [cx, s.ly || 1.22, cz], fov: s.fov || 34 }; }
    const dx = O ? O.x - S.x : Math.cos(S.ry), dz = O ? O.z - S.z : -Math.sin(S.ry), d = hyp(dx, dz) || 1, fx = dx / d, fz = dz / d, rx = -fz * sd, rz = fx * sd;
    if (s.k === 'over' && O) return { p: [O.x + fx * (.62 - u * .12) + rx * .5, Math.max(head, EYE[O.body.kit]) + .1, O.z + fz * (.62 - u * .12) + rz * .5], l: [S.x + rx * .1, head - .04, S.z + rz * .1], fov: s.fov || 31, d: d + .6 };
    const r = s.d || 1.5 - u * .16, c = Math.cos(.42), q = Math.sin(.42); return { p: [S.x + (fx * c + rx * q) * r, s.y || head + .07, S.z + (fz * c + rz * q) * r], l: [S.x, head - .03, S.z], fov: s.fov || 27, d: r };
  }
  aim(dt) {
    const s = this.shot; this.since += dt; if (!s) return; const c = this.cam, v = this.app.view, f = this.frameOf(s), tall = v.w / v.h < .8, n = this.t, far = hyp(f.p[0] - f.l[0], f.p[1] - f.l[1], f.p[2] - f.l[2]), sh = Math.min(.02, far * .0016) * (s.k === 'world' ? .4 : 1); let { p, l, fov } = f; fov *= tall ? 1.42 : 1; if (s.glide && this.since < s.glide) { const u = ease(this.since / s.glide), F = this.from; p = p.map((q, i) => lerp(F.p[i], q, u)); l = l.map((q, i) => lerp(F.l[i], q, u)); fov = lerp(F.fov, fov, u); }
    this.pos = p; this.look = l; c.position.set(p[0] + Math.sin(n * .83) * sh, Math.max(.25, p[1] + Math.sin(n * 1.17 + 1) * sh), p[2] + Math.sin(n * .71 + 2) * sh); c.lookAt(l[0] + Math.sin(n * .61 + 3) * sh * 1.4, l[1] + Math.sin(n * .9 + 4) * sh * 1.2, l[2] + Math.sin(n * .52 + 5) * sh * 1.4);
    c.fov = fov; c.aspect = v.w / v.h; c.near = far < 4 ? .08 : .3; const b = this.speaker ? (tall ? Math.min(210, v.h * .26) : Math.min(150, v.h * .17)) : 0; this.low = lerp(this.low ?? b, b, 1 - Math.exp(-dt * 4)); c.setViewOffset(v.w, v.h, 0, this.low / 2, v.w, v.h); c.updateProjectionMatrix(); c.updateMatrixWorld(); if (this.app.engine.hi) this.app.engine.stage.focus = f.d ? { d: f.d, room: .55, k: .8 } : null;
  }

  frame(dt, now) {
    if (!this.flow || !this.F) return; const v = this.app.view, C = this.C; this.t += dt; for (const w of this.waits.splice(0)) if (this.t >= w[0]) w[1](); else this.waits.push(w); const k = this.clock; if (k) { const u = Math.min(1, (this.t - k.t0) / k.sec), a = k.n * ease(u); k.W.hour = (k.W.hour + a - k.at + 24) % 24; k.at = a; if (u >= 1) this.clock = null; } const q = this.sky; if (q) { const u = Math.min(1, (this.t - q.t0) / q.sec); q.W.cloud = lerp(q.a, q.to, u); if (q.to) q.W.wet = Math.max(q.W.wet, u * u); if (u >= 1) this.sky = null; }
    this.trucks(dt, now); this.aim(dt); const p = this.pos, l = this.look, near = [...this.V.values()], T = this.V.get(this.shot?.of), at = T ? [T.x, T.z] : !this.F.street && hyp(l[0] - this.here[0], l[2] - this.here[1]) > 60 ? [l[0], l[2]] : this.here; this.flow.step(Math.min(.1, dt), near, at[0], at[1], { x: l[0], z: l[2] }); this.flow.draw(p[0], p[2]); this.people(dt, now); C.update(lerp(l[0], p[0], .35), lerp(l[2], p[2], .35), this.cam.position); C.flush(); v.render(now);
    ears.begin(this.cam, { focus: { x: l[0], y: l[1], z: l[2] }, k: .7, vol: this.speaker ? .55 : 1 }); for (const [n, q] of this.V) if (q.v > .2 || q.on) ears.src('way' + n, q.type === 'mpv' ? 'car' : q.type === 'cde' || q.type === 'cdd' ? 'box' : 'truck', q.x, 1, q.z, q.v, q.v > 1 ? .7 : .1); ears.street(C, this.flow.cars, this.app.day.ear(), now); ears.end(now);
  }
  resize() { if (this.cam) { this.cam.aspect = this.app.view.w / this.app.view.h; this.cam.updateProjectionMatrix(); } }
  leave() { this.gone = true; this.over = true; this.up?.(); document.body.classList.remove('cine'); removeEventListener('keydown', this.kd); this.talk?.cut(); for (const w of this.waits.splice(0)) w[1](); for (const k of [...this.V.keys()]) this.drop(k); this.flow?.dispose(); this.app.engine.stage.focus = null; this.app.hud.innerHTML = ''; this.app.view.borrow(null); }
}
