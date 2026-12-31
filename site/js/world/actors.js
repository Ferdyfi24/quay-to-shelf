// Everything that moves. The simulation says what state a box is in and since when; this file turns
// that into positions. It never decides anything, so skipping frames cannot change the result.
import * as THREE from '../vendor/three.js';
import * as G from './gear.js';
import { keys, road, lerp, smooth, clamp01, BOX_COLORS, CARGO_COLORS } from './palette.js';
import { ST } from '../sim/config.js';
import { ears } from '../ui/hear.js';
import { look } from '../city/folk.js';
import { UNIT } from './view.js';
import { rollWheels } from '../gfx/solid.js';
import { SHIP, CRANE, TRACK, WAGON, PORT_X, DRY_X, LANE_Z, SCAN, STREET, SHOPS, HOME, shipSlot, yardSlot, yardLane, scanLane, holdSlot, drySlot, checkBay, seizedSpot, dockSlot, rackSlot, stageSlot, vanDock, wagonX } from './layout.js';

const H = Math.PI / 2, APRON = -37.2, RUN = LANE_Z + 1.4, DECK = .52, UP = 9, WD = .8, DLANE = -10.6, TL = -21.4;
const o = new THREE.Object3D(), c = new THREE.Color(), tmp = {};
const portalX = (i) => SCAN.x - i * 5.4;

class Pool { // instanced mesh that is refilled every frame
  constructor(mesh, scene, base = 0) { this.m = mesh; this.i = 0; this.base = base; this.max = mesh.instanceMatrix.count; scene.add(mesh); } // base: between the axles, negative when the rear wheels steer
  start() { this.i = 0; }
  put(x, y, z, ry = 0, s = 1, color = null, sy = s) { if (this.i >= this.max || s <= .001) return; o.position.set(x, y, z); o.rotation.set(0, ry, 0); o.scale.set(s, sy, s); o.updateMatrix(); this.m.setMatrixAt(this.i, o.matrix); if (color) this.m.setColorAt(this.i, c.set(color)); this.i++; }
  end() { this.m.count = this.i; if (this.base) rollWheels(this.m, this.i, this.base); this.m.instanceMatrix.needsUpdate = true; if (this.m.instanceColor) this.m.instanceColor.needsUpdate = true; }
}

export class Actors {
  constructor(view, sim) {
    const S = this.scene = new THREE.Group(); this.view = view; view.scene.add(S); this.sim = sim;
    const n = sim.boxes.length, crew = sim.scn.crew.reduce((a, b) => a + b, 0);
    this.box = new Pool(G.containers(n + 2), S); this.cold = new Pool(G.reeferEnds(n + 1), S); this.load = new Pool(G.pallets(n + 2), S); this.truck = new Pool(G.trucks(n + 8), S, 1.6);
    this.fork = new Pool(G.forklifts(3), S, -.52); this.stack = new Pool(G.stackers(3), S, -1.8); this.crew = Array.from({ length: crew + 8 }, (_, i) => look(i * 53 + 11, 'worker')); this.jack = new Pool(G.jacks(4), S);
    this.pin = new Pool(G.pins(n + 6), S);
    this.van = new Pool(G.vans(4), S, 1.5);
    const hull = ['#22355c', '#6d2430']; this.ships = sim.ships.map((_, i) => { const m = G.ship(hull[i % 2]); m.visible = false; S.add(m); return m; }); this.shipN = sim.ships.map((_, i) => sim.boxes.filter((b) => b.ship === i).length);
    this.cranes = CRANE.park.map((z) => { const m = G.quayCrane(); m.position.set(CRANE.x, 0, z); S.add(m); return Object.assign(m, { aim: z, tx: 0, sy: UP }); });
    this.gantry = [-27, -20].map((x) => { const m = G.yardCrane(); m.position.set(x, 0, -4); S.add(m); return Object.assign(m, { aim: -4, tx: 0, sy: 4.2 }); });
    this.rail = G.railCrane(); this.rail.position.x = -7; Object.assign(this.rail, { aim: -7, tz: -23, sy: 4.4 }); S.add(this.rail);
    this.trains = sim.trains.map((t, i) => { const g = new THREE.Group(), l = G.loco().mesh(); l.position.set(1.45, .2, 0); g.add(l); t.cars.forEach((_, k) => { const w = G.wagon().mesh(); w.position.set(wagonX(k), .2, 0); g.add(w); }); g.position.set(PORT_X, 0, TRACK[i]); S.add(g); return g; });
    this.scan = Array.from({ length: sim.cfg.portals }, (_, i) => { const m = G.scanner(); m.position.set(portalX(i), 0, SCAN.z); S.add(m); return m; });
    this.doors = [0, 1].map((i) => { const g = new THREE.Group(), b = checkBay(i); G.doors().forEach((d, q) => { const h = q ? 1 : -1; d.position.set(1.24, .06, h * .48); d.userData.s = h; d.geometry.translate(0, 0, -h * .48); g.add(d); }); const cart = G.cartons(); g.add(cart); g.userData.cart = cart; g.position.set(b.x, 0, b.z); g.visible = false; S.add(g); return g; });
    this.people = []; this.where = sim.boxes.map(() => ({ x: 0, y: 0, z: 0, on: false })); this.seen = 0; this.last = 0;
  }
  dispose() { this.view.scene.remove(this.scene); this.scene.traverse((m) => { m.geometry?.dispose(); m.dispose?.(); }); }

  // How far along a timed state or job is, 0..1
  prog(b, T) { return b.t1 ? clamp01((T - b.t0) / (b.t1 - b.t0)) : 0; }
  job(b, s, T) { const j = this.sim.jobs[s][b.by]; return j && j.id === b.id ? clamp01((T - j.t0) / (j.t1 - j.t0)) : 1; }

  trainX(n, T) { const p = n.t1 ? clamp01((T - n.t0) / (n.t1 - n.t0)) : 0; return n.st === 'go' ? lerp(PORT_X, DRY_X, smooth(p)) : n.st === 'back' ? lerp(DRY_X, PORT_X, smooth(p)) : n.st === 'dry' || n.st === 'waitDry' ? DRY_X : PORT_X; }
  shipZ(s, T) { return s.st === 'in' ? lerp(-150, 0, 1 - (1 - clamp01((T - s.t0) / 30)) ** 3) : s.st === 'out' ? -170 * clamp01((T - s.t0) / 35) ** 2 : 0; }

  update(frac, now, dt) {
    const sim = this.sim, T = sim.t + frac, k = 1 - Math.exp(-dt * 7);
    for (const p of [this.box, this.cold, this.load, this.truck, this.fork, this.stack, this.jack, this.pin, this.van]) p.start();
    for (const x of this.cranes) x.busy = false; for (const x of this.gantry) x.busy = false; this.rail.busy = false;
    const work = {}; this.work = work;          // where crew should stand: work['s/k'] = [x, y, z, ry]
    const forks = [null, null, null], stk = [null, null, null], jack = [];

    sim.ships.forEach((s, i) => { const m = this.ships[i]; m.visible = s.st !== 'sea' && s.st !== 'gone'; m.position.set(SHIP.x, Math.sin(now * .8 + i) * .06, SHIP.z + this.shipZ(s, T)); m.rotation.z = Math.sin(now * .6) * .004; });
    this.trains.forEach((g, i) => { g.position.x = this.trainX(sim.trains[i], T); });

    for (const b of sim.boxes) this.placeBox(b, T, now, work, forks, stk, jack);

    // cranes glide to their next job even when idle
    this.cranes.forEach((m) => { m.position.z = lerp(m.position.z, m.aim, k); const u = m.userData; if (!m.busy) { m.tx = lerp(m.tx, -4, k * .4); m.sy = lerp(m.sy, UP, k * .5); } this.hang(m, u, 'x', m.tx, m.sy, 10.6); });
    this.gantry.forEach((m) => { m.position.z = lerp(m.position.z, m.aim, k); if (!m.busy) m.sy = lerp(m.sy, 4.2, k * .5); this.hang(m, m.userData, 'x', m.tx, m.sy, 5.6); });
    { const m = this.rail; m.position.x = lerp(m.position.x, m.aim, k * 1.3); if (!m.busy) m.sy = lerp(m.sy, 4.4, k * .5); this.hang(m, m.userData, 'z', m.tz, m.sy, 6.2); }

    this.scan.forEach((m, i) => { const id = sim.portal[i], u = m.userData, shut = sim.closed('scan', sim.t); u.beam.visible = id !== null && !shut; u.beam.position.z = Math.sin(now * 5) * 1.5; u.bar.material.color.set(shut ? '#ff6a3d' : id !== null ? '#5fe3f2' : '#c9d6d8'); });
    for (let i = 0; i < 3; i++) { const f = forks[i] || { x: 31 + i * 4.5, y: .1, z: -1.2, ry: -H }; if (i < Math.max(1, sim.crew[ST.inbound])) this.fork.put(f.x, .1, f.z, f.ry); }
    for (let i = 0; i < 3; i++) { const f = stk[i] || { x: 27 + i * 7, z: -20.4, ry: 0 }; if (i < Math.max(1, sim.crew[ST.dry])) this.stack.put(f.x, .06, f.z, f.ry); }
    for (const j of jack) this.jack.put(...j);
    this.doVans(T, work); this.doBays(T, now); this.doPeople(T, now, dt, work);
    for (const p of [this.box, this.cold, this.load, this.truck, this.fork, this.stack, this.jack, this.pin, this.van]) p.end();
  }
  // Every machine on the pier, for the ears: trucks by the box they carry, cranes by how fast their ropes and trolleys run.
  spot(k) { const m = k === 'ship' ? this.ships.find((s) => s.visible) || this.ships[0] : this.trains[0], v = m ? this.view.w3(m.position.x, 6, m.position.z) : this.view.w3(SHIP.x, 6, SHIP.z); return [v.x, v.y, v.z]; }
  hear(now, still) {
    const V = this.view, at = (id, k, x, y, z, v, load) => { const p = V.w3(x, y, z); ears.src(id, k, p.x, p.y, p.z, v, load); }, dt = Math.min(.5, Math.max(.001, now - (this.h0 || now))); this.h0 = now; ears.begin(V.cam, { focus: V.w3(V.at.x, 2, V.at.z), k: .87, vol: still ? .5 : 1 }); const a = V.e.weather.M || {}, C = V.city; if (C && V.flow) ears.street(C, V.flow.cars, { night: !!a.night, wet: a.rain > .1 ? 1 : 0, hour: V.e.weather.hour }, now);
    for (const b of this.sim.boxes) if (b.st === 'drive' || b.st === 'haul' || b.st === 'scan' || b.st === 'load' || b.st === 'truck') { const w = this.where[b.id]; if (w.on && w.y < 1) at('b' + b.id, 'tug', w.x, .5, w.z, undefined, .7); }
    const motor = (m, i, k, x, z, a, b) => { const g = m.last ? (Math.abs(a - m.last[0]) + Math.abs(b - m.last[1]) + Math.abs((k === 'r' ? x : z) - m.last[2])) * 2.5 / dt : 0; m.last = [a, b, k === 'r' ? x : z]; at(k + i, 'crane', x, 9, z, Math.min(12, g), m.busy ? .8 : .1); }; this.cranes.forEach((m, i) => motor(m, i, 'q', m.position.x, m.position.z, m.tx, m.sy)); this.gantry.forEach((m, i) => motor(m, i, 'y', m.position.x, m.position.z, m.tx, m.sy)); motor(this.rail, 0, 'r', this.rail.position.x, -23, this.rail.tz, this.rail.sy);
    for (const [P, k] of [[this.fork, 'fork'], [this.stack, 'tug']]) for (let i = 0; i < P.i; i++) { const e = P.m.instanceMatrix.array, j = i * 16; at(k + i, k, e[j + 12], .6, e[j + 14], undefined, .5); } this.trains.forEach((g, i) => at('t' + i, 'loco', g.position.x + 1.4, 1.5, g.position.z, undefined, .4)); this.ships.forEach((m, i) => { if (m.visible) at('s' + i, 'ship', m.position.x, 4, m.position.z + 18, 0, .4); }); ears.end(now);
  }
  hang(m, u, ax, pos, y, top) { u.trolley.position[ax] = pos; u.spreader.position[ax] = pos; u.spreader.position.y = y; u.cable.position[ax] = pos; u.cable.position.y = y + .15; u.cable.scale.y = Math.max(.05, top - y - .15); }

  put(b, q, ry = q.ry, s = 1) { this.box.put(q.x, q.y, q.z, ry, s, b.cold ? '#f2f6f5' : BOX_COLORS[b.paint]); if (b.cold) this.cold.put(q.x, q.y, q.z, ry, s); const w = this.where[b.id]; w.x = q.x; w.y = q.y; w.z = q.z; w.on = true; }
  goods(b, x, y, z, s = 1) { this.load.put(x, y, z, 0, s, CARGO_COLORS[b.main]); const w = this.where[b.id]; w.x = x; w.y = y; w.z = z; w.on = true; }
  mark(q, color, now, y = 1.5) { this.pin.put(q.x, q.y + y + Math.sin(now * 5) * .14, q.z, now * 2, 1, color); }

  placeBox(b, T, now, work, forks, stk, jack) {
    const sim = this.sim, w = this.where[b.id]; w.on = false; let p, q = tmp;
    switch (b.st) {
      case 'ship': { const s = sim.ships[b.ship]; if (s.st === 'sea' || s.st === 'gone') return; q = shipSlot(b.slot, this.shipN[b.ship]); q.z += this.shipZ(s, T); q.y += Math.sin(now * .8 + b.ship) * .06; this.put(b, q); break; }
      case 'lift': {
        p = this.job(b, ST.quay, T); const a = shipSlot(b.slot, this.shipN[b.ship]), m = this.cranes[b.by]; m.busy = true; m.aim = a.z;
        const x = lerp(a.x, APRON, smooth((p - .38) / .38)), y = p < .16 ? a.y : p < .7 ? lerp(a.y, UP - 1, smooth((p - .16) / .26)) : lerp(UP - 1, DECK, smooth((p - .72) / .26));
        m.tx = p < .16 ? lerp(m.tx, a.x - CRANE.x, smooth(p / .14)) : x - CRANE.x; m.sy = p < .16 ? lerp(UP, a.y + 1, smooth(p / .15)) : y + 1; this.put(b, { x, y, z: a.z, ry: H });
        if (p > .4) { const e = smooth((p - .4) / .34); this.truck.put(APRON, .06, lerp(a.z + 9, a.z, e), H, Math.min(1, (p - .4) * 8)); }
        work[`0/${b.by}`] = [-35, .06, a.z + 2, -H]; break;
      }
      case 'drive': {
        p = this.prog(b, T); const s = yardSlot(b.at), l = yardLane(b.at), z0 = shipSlot(b.slot, this.shipN[b.ship]).z, r = road([[APRON, z0], [APRON, RUN - .8], [l, RUN - .8], [l, s.z]], 2.2), g = this.gantry[b.at % 2];
        if (p < .72) { r.at(smooth(p / .72) * .5 + p / .72 * .5, q); this.put(b, { ...q, y: DECK }); this.truck.put(q.x, .06, q.z, q.ry); }
        else { const e = keys((p - .72) / .28, [[0, l, DECK, s.z, H], [.4, l, 2.6, s.z, H], [.72, s.x, 2.6, s.z, H], [1, s.x, .06, s.z, H]]); this.put(b, e); this.lift(g, s.z, e); this.truck.put(l, .06, lerp(s.z, -15.5, smooth((p - .8) / .2)), H, clamp01((1 - p) * 9)); }
        break;
      }
      case 'yard': q = yardSlot(b.at); q.y = .06; this.put(b, q); if (b.prio) this.mark(q, '#ffc72e', now); break;
      case 'haul': {
        p = this.job(b, ST.yard, T); const s = yardSlot(b.from), l = yardLane(b.from), g = this.gantry[b.from % 2], L = scanLane(b.to);
        if (p < .4) { const e = keys(p / .4, [[0, s.x, .06, s.z, H], [.2, s.x, .06, s.z, H], [.45, s.x, 2.6, s.z, H], [.72, l, 2.6, s.z, H], [1, l, DECK, s.z, H]]); this.put(b, e); this.lift(g, s.z, e); const a = smooth(p / .26); this.truck.put(l, .06, lerp(-15.5, s.z, a), -H, clamp01(p * 14)); }
        else { const r = road([[l, s.z], [l, RUN + .8], [L.x, RUN + .8], [L.x, L.z]], 2.2); r.at((p - .4) / .6, q); this.put(b, { ...q, y: DECK }); this.truck.put(q.x, .06, q.z, q.ry); }
        work[`1/${b.by}`] = [l + 1.1, .06, s.z + 1.2, -H]; break;
      }
      case 'lane': q = scanLane(b.at); this.put(b, q); this.truck.put(q.x, .06, q.z, H); if (b.prio) this.mark(q, '#ffc72e', now); break;
      case 'scan': {
        p = this.prog(b, T); const a = scanLane(b.at === 1 ? 2 : b.at), h = holdSlot(b.to), X = portalX(b.at), r = road([[a.x, .4], [X, -1.6], [X, -8.4], [h.x, h.z]], 2.4); r.at(p, q); this.put(b, { ...q, y: DECK }); this.truck.put(q.x, .06, q.z, q.ry); break;
      }
      case 'hold': q = holdSlot(b.at); this.put(b, q); this.truck.put(q.x, .06, q.z, H); if (!b.decided) this.mark(q, '#ff3b22', now); else if (b.prio) this.mark(q, '#ffc72e', now); break;
      case 'load': {
        p = this.prog(b, T); const h = holdSlot(b.from), x = PORT_X + wagonX(b.at), z = TRACK[b.set], e = keys(p, [[0, h.x, DECK, h.z, H], [.42, x, DECK, TL, 0], [.6, x, 3.4, TL, 0], [.82, x, 3.4, z, 0], [1, x, WD, z, 0]]); this.put(b, e);
        const m = this.rail; m.busy = true; m.aim = x; if (p > .3) { m.tz = p < .42 ? lerp(m.tz, TL, .3) : e.z; m.sy = p < .42 ? lerp(4.4, DECK + 1, smooth((p - .3) / .12)) : e.y + 1; }
        if (p < .5) this.truck.put(e.x, .06, e.z, p < .42 ? H + (x < h.x ? 1 : -1) * H * smooth(p / .42) : (x < h.x ? Math.PI : 0)); else this.truck.put(x + (x < h.x ? -1 : 1) * (p - .5) * 8, .06, TL, x < h.x ? Math.PI : 0, clamp01((1 - p) * 4)); break;
      }
      case 'wagon': { const n = sim.trains[b.set]; q.x = this.trainX(n, T) + wagonX(b.at); q.y = WD; q.z = TRACK[b.set]; q.ry = 0; this.put(b, q); break; }
      case 'unload': {
        p = this.job(b, ST.dry, T); const s = drySlot(b.to), x = DRY_X + wagonX(b.at), z = TRACK[b.set], e = keys(p, [[0, x, WD, z, 0], [.12, x, WD, z, 0], [.26, x, 2.5, z, 0], [.42, x, 2.3, -22.4, 0], [.7, s.x, 2.4, -18.6, 0], [.86, s.x, 2.2, s.z, 0], [1, s.x, .06, s.z, 0]]); this.put(b, e);
        const f = smooth((p - .4) / .26); stk[b.by] = { x: e.x, z: lerp(-21.6, -20.9, f) + (p > .8 ? (s.z + 17.6) * .3 * smooth((p - .8) / .1) : 0), ry: lerp(H, -H, f) }; work[`2/${b.by}`] = [e.x + 1.9, .06, -20, 0]; break;
      }
      case 'dry': q = drySlot(b.at); q.y = .06; this.put(b, q); if (b.lane === 2) this.mark(q, '#e5472a', now); else if (b.prio) this.mark(q, '#ffc72e', now); break;
      case 'check': {
        p = this.job(b, ST.check, T); const s = drySlot(b.to), y = checkBay(b.by), z = seizedSpot(sim.boxes.filter((x) => x.out === 'seized').length), end = b.bad ? [z.x, z.y + .06, z.z, z.ry] : [s.x, .06, s.z, 0];
        const e = keys(p, [[0, s.x, .06, s.z, 0], [.04, s.x, 1.5, s.z, 0], [.14, y.x, 1.5, y.z, 0], [.18, y.x, .06, y.z, 0], [.84, y.x, .06, y.z, 0], [.87, y.x, 1.6, y.z, 0], [.96, end[0], 1.6 + (b.bad ? z.y : 0), end[2], end[3]], [1, ...end]]); this.put(b, e);
        if (b.bad && p > .72) this.mark(e, '#ff3b22', now); work[`3/${b.by}`] = [y.x + 1.9, .06, y.z + (p % .2 > .1 ? .7 : -.4), Math.PI]; break;
      }
      case 'truck': {
        p = this.prog(b, T); const s = drySlot(b.from), d = dockSlot(b.at), right = d.x > s.x, e = keys(p, [[0, s.x, .06, s.z, 0], [.12, s.x, 1.4, s.z, 0], [.28, s.x, DECK, DLANE, 0], [.68, d.x + (right ? .6 : -.6), DECK, DLANE, 0], [1, d.x, DECK, d.z, H]]); this.put(b, e);
        if (p > .14) { const a = right ? 0 : Math.PI, f = smooth((p - .68) / .32); this.truck.put(p < .28 ? s.x : e.x, .06, p < .28 ? DLANE : e.z, lerp(a, H, f), clamp01((p - .14) * 9)); } break;
      }
      case 'dock': case 'strip': {
        q = dockSlot(b.at); this.put(b, q); this.truck.put(q.x, .06, q.z, H); if (b.st === 'dock') break;
        p = this.job(b, ST.inbound, T); const r = rackSlot(b.to), side = r.z < 5 ? -1.8 : -2, go = (u) => keys(u, [[0, q.x, .25, -4.4, 0], [.1, q.x, .25, -4.4, 0], [.24, q.x, .25, -1.4, 0], [.7, r.x, .25, r.z + side, 0], [.84, r.x, r.y + .15, r.z + side, 0], [1, r.x, r.y, r.z, 0]]), e = go(p), a = go(Math.min(1, p + .02));
        this.goods(b, e.x, e.y, e.z); const dx = a.x - e.x, dz = a.z - e.z, h = p < .1 ? H : p > .68 ? -H : Math.hypot(dx, dz) > .01 ? Math.atan2(-dz, dx) : -H, f = { x: e.x - Math.cos(h) * 1.2, z: e.z + Math.sin(h) * 1.2, ry: h };
        if (p > .94) f.z = r.z + side - 1.3; forks[b.by] = f; work[`4/${b.by}`] = [f.x, .72, f.z, f.ry, 1]; break;
      }
      case 'rack': q = rackSlot(b.at); this.goods(b, q.x, q.y, q.z); if (b.prio) this.mark(q, '#ffc72e', now, 1.7); this.empty(b, T); break;
      case 'pick': {
        p = this.job(b, ST.pick, T); const r = rackSlot(b.from), s = stageSlot(b.to), z1 = r.z + 1.9, e = keys(p, [[0, r.x, r.y, r.z, 0], [.12, r.x, r.y, z1, 0], [.2, r.x, .1, z1, 0], [.5, 36 + b.by * 2.4, .1, 12.7, 0], [.62, 36 + b.by * 2.4, .1, 12.7, 0], [.95, s.x, .1, s.z, 0], [1, s.x, .1, s.z, 0]]); this.goods(b, e.x, e.y, e.z);
        const left = p > .55 ? 1 : (36 + b.by * 2.4 > r.x ? -1 : 1); if (p > .16) jack.push([e.x, .1, e.z, left > 0 ? Math.PI : 0]); work[`5/${b.by}`] = [e.x + left * 1.35, .1, e.z, 0]; this.empty(b, T); break;
      }
      case 'stage': q = stageSlot(b.at); this.goods(b, q.x, .1, q.z); break;
      case 'van': { const j = sim.jobs[ST.van][b.at]; if (j && T - j.t0 < 7) { const v = vanDock(b.at), s = stageSlot(b.at), u = (T - j.t0) / 7; this.goods(b, lerp(s.x, v.x + 1.4, u), .2 + Math.sin(u * Math.PI) * 1.2, lerp(s.z, v.z, u), 1 - u * .5); } break; }
      case 'gone':
        if (b.out === 'seized') { q = seizedSpot(sim.boxes.filter((x) => x.out === 'seized' && x.id !== b.id && x.stamps.at(-1)[1] < b.stamps.at(-1)[1]).length); q.y += .06; this.put(b, q); }
        else if (T - b.done < 26) { const u = (T - b.done) / 26; this.goods(b, SHOPS[b.store] - .8, .1 + Math.sin(Math.min(1, u * 4) * Math.PI) * .8, lerp(15.6, 13.4, smooth((u - .5) * 2)), u < .8 ? 1 : (1 - u) * 5); }
        break;
    }
  }
  lift(g, z, e) { g.busy = true; g.aim = z; g.tx = e.x - g.position.x; g.sy = e.y + 1; }
  // The emptied box drives off to the depot after stripping.
  empty(b, T) { const t = b.stamps.find((s) => s[0] === 'rack')[1], u = (T - t) / 24; if (u >= 1 || u < 0) return; const d = b.stamps.find((s) => s[0] === 'dock'); if (!d) return; const x = b.dockX ??= dockSlot(b.lastDock ?? 0).x, r = road([[x, -6.3], [x, DLANE], [61.5, DLANE]], 2.6), q = r.at(u, {}), s = clamp01((1 - u) * 5); this.box.put(q.x, DECK, q.z, q.ry, s, b.cold ? '#f2f6f5' : BOX_COLORS[b.paint]); this.truck.put(q.x, .06, q.z, q.ry, s); }

  doVans(T, work) {
    const sim = this.sim;
    for (let i = 0; i < 4; i++) {
      const j = sim.jobs[ST.van][i], v = vanDock(i); if (!j) { if (i < Math.max(1, sim.crew[ST.van])) this.van.put(v.x, .06, v.z, Math.PI); continue; }
      const t = T - j.t0, N = STREET - .8, F = STREET + .8, out = [[v.x, v.z], [18.4, v.z], [18.4, N], [SHOPS[j.stops[0].store] + .6, N]]; let q;
      if (t < 7) q = null;
      else if (t < j.stops[0].at) q = road(out).at(smooth((t - 7) / (j.stops[0].at - 7)));
      else {
        const l = j.stops.at(-1), done = l.at + 10; let x = SHOPS[j.stops[0].store] + .6;
        if (j.stops[1] && t < l.at) { const a = j.stops[0].at + 10; q = { x: lerp(x, SHOPS[l.store] + .6, smooth((t - a) / Math.max(1, l.at - a))), z: N, ry: Math.PI }; }
        else if (t < done) q = { x: SHOPS[l.store] + .6, z: N, ry: Math.PI };
        else { x = SHOPS[l.store] + .6; q = road([[x, N], [x - 2.6, N], [x - 2.6, F], [22.7, F], [22.7, v.z], [v.x, v.z]], 1.5).at(smooth((t - done) / Math.max(1, j.t1 - j.t0 - done))); }
      }
      const x = q ? q.x : v.x, z = q ? q.z : v.z, ry = q ? q.ry : Math.PI; this.van.put(x, .06, z, ry); work[`6/${i}`] = [x + Math.cos(ry) * .8, .5, z - Math.sin(ry) * .8, 0, .01];
    }
  }
  doBays(T) { this.doors.forEach((g, i) => { const j = this.sim.jobs[ST.check][i], p = j ? clamp01((T - j.t0) / (j.t1 - j.t0)) : 0, a = smooth((p - .2) / .06) * (1 - smooth((p - .78) / .05)); g.visible = p > .18 && p < .84; for (const d of g.children) if (d.userData.s) { d.rotation.y = d.userData.s * a * 1.9; } g.userData.cart.scale.setScalar(Math.max(.001, smooth((p - .28) / .1) * (1 - smooth((p - .72) / .06)))); }); }

  // Crew figures. They belong to a station, walk to their job, and hop across the map when reassigned.
  // One of them at work: walking when the job moves, else doing what the station asks for.
  man(p, dt, now, g, s, i) {
    const K = this.view.city?.folk; if (!K) return; const vx = (p.x - (p.lx ?? p.x)) / Math.max(dt, .001), vz = (p.z - (p.lz ?? p.z)) / Math.max(dt, .001), v = Math.hypot(vx, vz) * UNIT; p.lx = p.x; p.lz = p.z; p.id ??= (this.ids = (this.ids || 0) + 1); p.sp = lerp(p.sp || 0, v > 40 ? 0 : v, Math.min(1, dt * 8)); const go = p.sp > .35 && !(g && g[4]), at = this.view.w3(p.x, p.y, p.z), ry = go ? Math.atan2(-vz, vx) : g ? g[3] : .3 + Math.sin(i * 2.4) * .9; p.ry = p.ry === undefined ? ry : p.ry + Math.atan2(Math.sin(ry - p.ry), Math.cos(ry - p.ry)) * Math.min(1, dt * 7); p.ph = (p.ph || 0) + p.sp * dt / 1.24;
    K.put(this.crew[p.id % this.crew.length], at.x, at.y, at.z, p.ry, g && g[4] ? 'steer' : go ? 'walk' : g ? ['radio', 'radio', 'radio', 'tablet', 'tablet', 'cook', 'tablet'][s] : ['idle', 'talk', 'cross', 'tablet'][p.id % 4], go ? p.ph : now * .2 + p.id * .3, { size: 1.12 });
  }
  doPeople(T, now, dt, work) {
    const sim = this.sim, P = this.people, k = 1 - Math.exp(-dt * 9), home = (s, i) => (s < 0 ? [-9.6 + (i % 4) * .9, .1, 13.8 + Math.floor(i / 4)] : [HOME[['quay', 'yard', 'dry', 'check', 'inbound', 'pick', 'van'][s]][0] + (i % 3) * .95, .1, HOME[['quay', 'yard', 'dry', 'check', 'inbound', 'pick', 'van'][s]][1] + Math.floor(i / 3) * .95 + (s === 1 ? (i % 3) * .8 : 0)]);
    for (const m of sim.moving) if (!P.some((p) => p.m === m)) { const p = P.find((x) => x.s === m.from && !x.m && x.slot == null) || P.find((x) => x.s === m.from && !x.m) || (P.push({ s: m.from, x: 0, y: 0, z: 0, fresh: true }), P.at(-1)); if (p.fresh) { const h = home(m.from, 0); p.x = h[0]; p.z = h[2]; p.fresh = false; } p.m = m; p.slot = null; p.fx = p.x; p.fz = p.z; }
    for (const p of P) if (p.m && !sim.moving.includes(p.m)) { p.s = p.m.to; p.m = null; }
    const want = [...sim.crew, sim.standby];
    for (let s = -1; s < 7; s++) {
      const n = want[s < 0 ? 7 : s], mine = P.filter((p) => p.s === s && !p.m); while (mine.length > n) { const p = mine.pop(); P.splice(P.indexOf(p), 1); }
      while (mine.length < n) { const h = home(s, mine.length), p = { s, x: h[0], y: h[1], z: h[2], slot: null }; P.push(p); mine.push(p); }
      if (s >= 0) { const J = sim.jobs[s]; for (const p of mine) if (p.slot != null && !J[p.slot]) p.slot = null; J.forEach((j, i) => { if (j && !mine.some((p) => p.slot === i)) { const p = mine.find((x) => x.slot == null); if (p) p.slot = i; } }); }
      mine.forEach((p, i) => { const g = p.slot != null && work[`${s}/${p.slot}`], h = g || home(s, i), far = Math.hypot(h[0] - p.x, h[2] - p.z) > 12; const q = g && g[4] ? 1 : k; p.x = lerp(p.x, h[0], far ? 1 : q); p.z = lerp(p.z, h[2], far ? 1 : q); p.y = h[1]; if (!(g && g[4] < .5)) this.man(p, dt, now, g, s, i); });
    }
    for (const p of P) if (p.m) { const u = clamp01((T - p.m.t0) / (p.m.t1 - p.m.t0)), h = home(p.m.to, sim.crew[Math.max(0, p.m.to)]); p.x = lerp(p.fx, h[0], smooth(u)); p.z = lerp(p.fz, h[2], smooth(u)); this.pin.put(p.x, 1.2 + Math.sin(u * Math.PI) * 6, p.z, now * 4, 1.2, '#e0641a'); p.lx = p.x; p.lz = p.z; }
  }
}
