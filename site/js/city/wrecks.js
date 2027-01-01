// What a crash leaves on the street: bent cars, tyre marks, steam, hazard lights, the alarm of a parked car, and drivers who get out and
// have something to say about it.
import * as THREE from '../vendor/three.js';
import { pick } from '../ui/papers.js';
import { ears } from '../ui/hear.js';
import { sfx, voice } from '../ui/sound.js';
import { crumple, iron } from '../fx/crumple.js';
import { Skids } from '../fx/skid.js';
import { G } from '../gfx/shared.js';
import { look } from './folk.js';
import { paved } from './net.js';
import { touch } from './physics.js';

const hyp = Math.hypot, rnd = (a, b) => a + Math.random() * (b - a), KIT = ['shirt', 'tee', 'hijab', 'elder', 'office', 'shirt'];
const SAY = [
  [['Hey, careful!', 'Woi, pelan-pelan!'], ['Keep your distance!', 'Jaga jarak dong, bang!'], ['That was my bumper!', 'Bemper gue tuh!'], ['Are you asleep?', 'Ngantuk ya, bang?']],
  [['Look at my car!', 'Lihat nih mobil gue!'], ['Who is going to pay for this?', 'Ini siapa yang ganti rugi?'], ['It has brakes, you know!', 'Rem-nya dipake dong, bang!'], ['I only just got it back from the workshop!', 'Baru kemarin keluar bengkel ini!']],
  [["I'm all right. The car isn't.", 'Gue nggak apa-apa. Mobilnya yang apa-apa.'], ["I'm calling your office.", 'Gue telepon kantor lo ya.'], ['Nobody is going anywhere with this.', 'Udah, ini nggak bisa jalan lagi.'], ['Did you not see me at all?', 'Masa segede ini nggak kelihatan?']],
];

export class Wrecks {
  constructor(flow, view, hi) { this.flow = flow; this.city = flow.city; this.view = view; this.hi = hi; this.most = hi ? 9 : 5; this.skids = new Skids(flow.city.scene, hi ? 1400 : 700); this.B = []; this.tags = new Map(); this.blow = 0; flow.wrecks = this; }
  dispose() { this.skids.dispose(); for (const b of this.B) { b.m.visible = false; this.city.scene.remove(b.m); b.m.geometry.dispose(); b.m.dispose(); } this.B = []; for (const [, e] of this.tags) e.remove(); this.tags.clear(); this.flow.wrecks = null; }

  // ---- a car of its own, so that it can be bent ------------------------------------------------------------------------------
  take(c) {
    let b = this.B.find((b) => !b.c && b.k === c.kind); if (!b && this.B.length >= this.most) { const old = this.B.filter((b) => b.c !== c).sort((a, q) => a.t - q.t)[0]; if (!old) return null; this.drop(old); if (old.k === c.kind) b = old; else { this.city.scene.remove(old.m); old.m.geometry.dispose(); this.B.splice(this.B.indexOf(old), 1); } }
    if (!b) { const src = this.flow.m[c.kind].fine, g = new THREE.BufferGeometry(), A = src.geometry.attributes; for (const k in A) g.setAttribute(k, k === 'rolled' ? new THREE.InstancedBufferAttribute(new Float32Array(2), 2) : A[k].clone()); g.setIndex(src.geometry.index.clone()); const m = new THREE.InstancedMesh(g, src.material, 1); m.frustumCulled = false; m.castShadow = this.city.hi; m.receiveShadow = true; m.setColorAt(0, new THREE.Color('#fff')); this.city.scene.add(m); this.B.push(b = { m, k: c.kind }); }
    b.c = c; b.t = this.now || 0; b.m.visible = true; return c.hurt = b;
  }
  drop(b) { if (b.c?.hurt === b) b.c.hurt = null; b.c = null; b.m.visible = false; iron(b.m.geometry); }
  place(c, matrix, color) { const { m } = c.hurt; m.setMatrixAt(0, matrix); m.setColorAt(0, color); m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }

  // ---- every frame -------------------------------------------------------------------------------------------------------------
  // tr: your truck. fx: the sparks and pieces of this game mode
  step(dt, now, tr, fx, ground, real = dt) {
    this.now = now; for (const b of this.B) if (b.c && (b.c.hurt !== b || b.c.off || !b.c.free && hyp(b.c.x - tr.x, b.c.z - tr.z) > 160)) this.drop(b);
    const P = this.city.life.puffs, on = Math.floor(now * 2.7) % 2 === 0, talk = new Set(), day = 1 - G.uLamp.value * .35;
    for (const c of this.flow.sim.cars) {
      if (c.lit) c.lit = Math.max(0, c.lit - real * 5); const F = c.free; if (!F || c.off) { if (c.sk) { c.sk = 0; for (let i = 0; i < 4; i++) this.skids.mark(c.nr * 4 + i, 0, 0, 0); } continue; } const v = hyp(F.vx, F.vz), far = hyp(c.x - tr.x, c.z - tr.z), at = (a, b) => [c.x + c.fx * a - c.fz * b, c.z + c.fz * a + c.fx * b]; c.nr ??= this.nr = (this.nr || 0) + 1;
      if (F.dents) { for (const [a, b, na, nb, d] of F.dents.splice(0, 9)) if (c.kind !== 3 && d > 1.6) { const H = c.hurt || this.take(c); if (H) crumple(H.m.geometry, [a, c.kind > 4 ? .8 : .62, b], [na, -.1, nb], Math.min(.52, .05 + d * .045), (c.kind > 4 ? 1.1 : .85) + Math.min(.8, d * .07)); } F.dents = null; }
      // rubber, smoke and noise while it slides
      const slip = v > .7 || Math.abs(F.w) > .8; if (slip || c.sk) { const a = slip ? Math.min(.72, .2 + v * .09 + Math.abs(F.w) * .1) * (1 - .6 * (ground.wet || 0)) : 0, W = c.kind === 3 ? [[0, 0]] : [[.3, .42], [.3, -.42], [-.3, .42], [-.3, -.42]]; W.forEach(([p, q], i) => { const [x, z] = at(p * c.len, q * c.wid); this.skids.mark(c.nr * 4 + i, x, z, paved(x, z) ? a : 0, c.kind > 4 ? .3 : .19); }); c.sk = slip ? 1 : 0; if (slip && v > 2.4 && Math.random() < dt * 26) { const [x, z] = at(rnd(-.35, .35) * c.len, rnd(-.45, .45) * c.wid); P.add(ground.wet > .3 ? 0 : 3, x, .16, z, F.vx * .2, rnd(.2, .7), F.vz * .2, .5, .16, 1.1); } }
      if (v > 3.2 && !F.cry) { F.cry = 1; sfx.skid(Math.min(1, v / 11) * Math.max(0, 1 - far / 90), .35 + v * .07); }
      // the radiator, when the front has taken it
      const front = F.at && F.at[0] > c.len * .18; if (c.kind !== 3 && F.top > (front ? 5 : 8.5) && F.t < 70 && Math.random() < dt * (this.hi ? 15 : 8)) { const [x, z] = at(c.len * .42, rnd(-.3, .3) * c.wid); P.add(3, x, .95, z, rnd(-.25, .25), rnd(1, 1.9), rnd(-.25, .25), rnd(.35, .6), rnd(.16, .3), rnd(1.3, 2.3)); }
      if (c.home) { if (c.kind < 3 && F.top > 1.2) { c.alarm ??= now + 8.5; if (now < c.alarm) { if (on) this.flash(c, at); if (now > (c.beep || 0)) { c.beep = now + .58; ears.horn('car', c.x, 1, c.z, .5); } } } continue; }
      if (c.kind !== 3 && (F.sev || F.t > 1.2 && F.top > 2.2) && on) this.flash(c, at); if (F.state !== 'stand' || c.kind === 3 || far > 75) continue;
      this.words(c, F, at, tr, dt, now, ground, talk);
    }
    for (const [c, e] of this.tags) if (!talk.has(c)) { e.remove(); this.tags.delete(c); } for (const h of this.flow.sim.events?.splice(0) || []) this.bang(h, tr, fx, now); this.trucks(tr, ground); this.skids.flush(); void day;
  }
  flash(c, at) { for (const a of [1, -1]) for (const b of [1, -1]) { const [x, z] = at(a * c.len * .49, b * c.wid * .42); this.city.dot(x, c.kind > 4 ? .95 : .72, z, 1, .46, .04, .85); } }
  // The one who was driving gets out, looks at it, and turns to you.
  words(c, F, at, tr, dt, now, ground, talk) {
    const S = F.s, K = this.city.folk, sev = F.sev, n = c.nr * 7 + c.tint; let hx = c.x, hy = c.kind > 4 ? 3.3 : 2.1, hz = c.z, say = !sev && S < 2.3 && S > .15;
    if (sev && K && S > .8 && (sev > 1 || S < 9.4)) {
      const a = c.kind > 4 ? c.len / 2 - 1.1 : .35; F.side ??= [1, -1].find((s) => { const [x, z] = at(a, s * (c.wid / 2 + .5)); return !ground.near(x, z).some((o) => touch(o, x, z, .3)) && hyp(x - tr.x, z - tr.z) > tr.f.wide / 2 + .6; }) ?? 1; const [x0, z0] = at(a, F.side * (c.wid / 2 + .5)), d = hyp(tr.x - x0, tr.z - z0) || 1, go = Math.min(1, Math.max(0, (S - 1.1) / 1.3)) * (sev > 1 ? 1 : Math.min(1, Math.max(0, (9.2 - S) / 1.2))), m = Math.max(0, Math.min(1.5, d - tr.f.len / 2 - 1.2)), x = x0 + (tr.x - x0) / d * m * go, z = z0 + (tr.z - z0) / d * m * go, ry = Math.atan2(-(tr.z - z), tr.x - x), walks = go > 0 && go < 1;
      hx = x; hz = z; hy = 2.15; K.put(F.who ??= look(n, KIT[n % KIT.length]), x, paved(x, z) ? .02 : .16, z, walks && S > 5 ? ry + Math.PI : ry, walks ? 'walk' : sev > 1 && S > 6.5 ? 'phone' : S < 6.2 ? 'angry' : 'cross', walks ? S * .9 : now * .8 + n); (this.city.life.people.more ??= []).push({ x, z, fx: 1, fz: 0, v: 0, len: .6, wid: .7 }); say = S > 1.9 && S < 5.6;
    }
    if (!say) return; const W = F.line ??= pick(SAY[sev][n % SAY[sev].length]), q = this.view.project(hx, hy, hz); talk.add(c); let e = this.tags.get(c); if (!e) { e = document.createElement('div'); e.className = 'shout'; e.textContent = W; document.body.append(e); this.tags.set(c, e); F.ch = 0; } e.hidden = !q.on; e.style.left = q.x + 'px'; e.style.top = q.y + 'px'; if (F.ch < W.length && now > (F.vt2 || 0)) { F.vt2 = now + .085; const k = W.slice(F.ch, F.ch += 2).match(/[aiueo]/i); if (k && hyp(c.x - tr.x, c.z - tr.z) < 45) voice({ f: 125 + n % 5 * 22, r: 1 + n % 3 * .05 }, k[0], null, .6); }
  }
  // one of them ran into something, or into somebody else
  bang(h, tr, fx, now) {
    const d = hyp(h.x - tr.x, h.z - tr.z), v = Math.min(1, h.v / 11), near = Math.max(0, 1 - d / 80); if (d > 110) return; fx?.burst([h.x, .75, h.z], [h.nx, .4, h.nz], v, { wall: 'stone', pier: 'stone', tree: 'wood' }[h.what] || 'metal'); if (v > .25 && h.c.kind !== 3) fx?.burst([h.x, 1.1, h.z], [h.nx, .6, h.nz], v * .7, 'glass'); if (near > .1 && now > this.blow) { this.blow = now + .12; (h.what === 'pole' ? sfx.post : h.what === 'tree' ? sfx.wood : sfx.body)(v * near); } this.city.life.people.startle(h.x, h.z, 7); this.stood(h.s, -h.nx, -h.nz, v * .7);
    const o = h.o; if (o?.kind === 3 && o.free && !o.home && !o.rid) this.thrown(o, h.v, 1);
  }
  // things that stand by the road: lamp posts bend, trees shake
  stood(s, dx, dz, v) { if (!s) return; if (s.lamp) this.city.lean(s.lamp, dx, dz, v); else if (s.tree) this.city.forest.shake(s.tree, dx, dz, v); }
  // the rider leaves the scooter the way physics wants it
  thrown(c, v, by, near) { c.rid = true; const F = c.free; return this.city.life.people.toss(c.who ??= look((c.id ?? 3) * 17 + c.tint, 'rider'), c.x, c.z, c.ry, F.vx * .8, F.vz * .8, v, by, near); }
  // your own tyres, under hard braking or in a bend that is too fast
  trucks(t, ground) { const v = Math.abs(t.v), a = v > 2.5 && t.acc < -6.4 ? .5 : v > 6 && Math.abs(t.lat) > (t.f.grip || 6) * .96 ? .3 : 0, L = t.f.len; if (!a && !this.own) return; this.own = a > 0; [[-.3, .36], [-.3, -.36], [.3, .38], [.3, -.38]].forEach(([p, q], i) => { const x = t.x + t.fx * p * L - t.fz * q * t.f.wide, z = t.z + t.fz * p * L + t.fx * q * t.f.wide; this.skids.mark(-4 + i, x, z, paved(x, z) ? a * (1 - .7 * (ground.wet || 0)) : 0, i < 2 ? .42 : .24); }); }
}
