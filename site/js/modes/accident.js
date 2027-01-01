// What follows when somebody is hit. The driver brakes by reflex, gets out and helps, people come running, and if it was bad an ambulance
// takes over. Drive off and the job is over. The camera stays with the people; no injuries are shown.
import * as THREE from '../vendor/three.js';
import { t, money, num } from '../i18n.js';
import { $, icon } from '../ui/dom.js';
import { sfx } from '../ui/sound.js';
import { ears } from '../ui/hear.js';
import { Solid } from '../gfx/solid.js';
import { vehicle, dropVehicle } from '../city/cars.js';
import { look } from '../city/folk.js';
import { me } from '../city/cast.js';
import { nearest, paved } from '../city/net.js';
import { touch } from '../city/physics.js';
import { smooth, lerp } from '../world/path.js';

const NEED = [3.4, 6, 6], COST = [40, 160, 320], NEAR = 28, FAR = 55, hyp = Math.hypot, white = (n) => Object.assign(look(n, 'shirt'), { top: [.8, .82, .84], low: [.78, .8, .82] });
let van = null;                                                                              // one ambulance is enough
function ambulance(C) {
  if (van) return van; const g = vehicle('mpv', '#f4f4f0', null, C.mat), k = new Solid(400), R = 'paint:#c3201a'; for (const s of [-1, 1]) k.box(3.9, .13, .015, R, -.15, .74, s * .868).box(1.2, .05, .015, 'paint:#1d4f9c', -1.2, .9, s * .868); k.box(.26, .1, 1.05, 'paint:#e9ebe8', -.2, 1.73, 0).box(.2, .11, .34, 'lamp:#1f56ff', -.2, 1.76, .34).box(.2, .11, .34, 'lamp:#ff2216', -.2, 1.76, -.34); g.userData.body.add(k.mesh(C.mat));
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d'); x.fillStyle = '#c3201a'; x.font = '700 84px "Barlow Condensed", Arial Narrow, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('AMBULANS', 256, 52); const m = new THREE.MeshLambertMaterial({ map: Object.assign(new THREE.CanvasTexture(c), { colorSpace: THREE.SRGBColorSpace }), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); for (const s of [-1, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .28), m); q.position.set(-.5, .56, s * .872); q.rotation.y = s > 0 ? 0 : Math.PI; g.userData.body.add(q); }
  return van = g;
}

export class Accident {
  constructor(D, F) {
    this.D = D; this.list = [F]; this.sev = F.sev; this.v = F.v; this.state = 'brake'; this.t = this.help = this.k = this.c = this.away = 0; this.who = me(D.app.p.id); this.eye0 = new THREE.Vector3(); this.q0 = new THREE.Quaternion(); this.cam = new THREE.PerspectiveCamera(); const tr = D.truck, g = Math.sign(tr.v) || 1, d = F.v * F.v / 15 + 1;
    // a spot to watch from: beside the road ahead, with nothing in between
    const px = F.x + tr.fx * g * d, pz = F.z + tr.fz * g * d, score = (a) => { const b = tr.ry + a + (g < 0 ? Math.PI : 0), x = px + Math.cos(b) * 7.2, z = pz - Math.sin(b) * 7.2; let hid = 0; for (let i = 1; i <= 9; i++) { const u = px + (x - px) * i / 9, v = pz + (z - pz) * i / 9; for (const o of D.ground.near(u, v)) if (touch(o, u, v, .45)) hid++; } return (D.clear(px, pz, x, z) < 1 ? 9 : 0) + hid * 1.2 + (paved(x, z) ? .7 : 0) + Math.abs(Math.abs(a) - .5); }; this.az = tr.ry + (g < 0 ? Math.PI : 0) + [.5, -.5, .3, -.3, .8, -.8, .1, 1, -1, 1.25, -1.25, 1.5, -1.5, 2.1, -2.1].sort((a, b) => score(a) - score(b))[0]; this.look = [F.x, F.z];
    const cx = px + Math.cos(this.az) * 7.2, cz = pz - Math.sin(this.az) * 7.2, ux = F.x - cx, uz = F.z - cz, l2 = ux * ux + uz * uz; for (const c of D.flow.cars) { if (c.off || c.rid) continue; const k = Math.max(0, Math.min(1, ((c.x - cx) * ux + (c.z - cz) * uz) / l2)); if (hyp(c.x - cx - ux * k, c.z - cz - uz * k) < 2.4 + c.len * .3) c.dead = true; } // nobody parks in front of the camera
    if (!D.race) { D.fx.slow = D.fx.slow0 = .75; } D.auto = null; const b = $('#au'); if (b) b.textContent = t('v_auto'); this.count(F);
  }
  count(F) { const D = this.D; D.tickets.person = (D.tickets.person || 0) + 1; D.claims = (D.claims || 0) + COST[F.sev]; sfx.fall(Math.min(1, F.v / 12)); D.fx.jolt(.24 + F.v * .02); try { navigator.vibrate?.([90, 40, 60]); } catch {} }
  add(F) { this.list.push(F); this.sev = Math.max(this.sev, F.sev); this.v = Math.max(this.v, F.v); this.help = 0; this.state = 'brake'; this.t = 0; this.count(F); }
  get far() { const k = this.D.truck; return Math.min(...this.list.map((F) => hyp(F.x - k.x, F.z - k.z))); }
  get still() { return Math.abs(this.D.truck.v) < .4; }
  // The foot goes to the brake by itself. After that the truck is yours again, but it will not roll over anybody.
  drive(io) {
    const tr = this.D.truck; if (this.state === 'brake' || this.state === 'cut' || this.state === 'end') return { gas: 0, brake: 1, steer: this.state === 'brake' ? io.steer * .5 : 0, hold: Math.abs(tr.v) < .3 };
    for (const F of this.list) { const dx = F.x - tr.x, dz = F.z - tr.z, a = dx * tr.fx + dz * tr.fz, b = -dx * tr.fz + dz * tr.fx, h = tr.f.len / 2; if (Math.abs(b) < tr.f.wide / 2 + .7 && Math.abs(a) < h + 1.5) { if (a > 0 ? (tr.v > 0 || io.gas) : (tr.v < 0 || io.brake)) { if (a > 0 ? !io.brake : !io.gas) { tr.v = a > 0 ? Math.min(0, tr.v) : Math.max(0, tr.v); return { ...io, gas: 0, brake: 0, hold: true }; } } } } return io;
  }
  step(dt, real) {
    const D = this.D; this.t += dt; for (const f of this.list) f.eye = this.az; const L = this.list, F = L.find((f) => f.sev === this.sev) || L[0]; this.main = F; if (this.state === 'brake') { if (this.still || this.t > 2.6) { this.state = 'go'; this.t = 0; } }
    else if (this.state === 'go') { const d = this.far; if (this.still && d < NEAR) { this.help += dt; this.away = 0; if (this.help > 1.2 && !this.siren && this.sev) { this.siren = true; sfx.siren(8); } } else this.away += dt; if (d > FAR || this.away > 22) return this.stop('run'); if (this.help >= NEED[this.sev] && F.state !== 'air') { if (this.sev) { this.state = 'cut'; this.c = 0; this.step2 = 0; } else { this.state = 'back'; this.t = 0; D.app.toast(t('ac_ok0'), 'good'); } } }
    else if (this.state === 'cut') this.cut(real); else if (this.state === 'back' && (this.t > 3.5 || !this.still)) return this.over();
    this.card();
  }
  // Minutes later: the ambulance has come. Then, unless it was too bad, the trip goes on.
  cut(dt) {
    this.c += dt; const D = this.D, S = this.step2, dark = (on) => { let e = $('.dark'); if (!e) { e = document.createElement('div'); e.className = 'dark'; e.innerHTML = `<p>${t('ac_later')}</p>`; document.body.append(e); void e.offsetWidth; } e.classList.toggle('on', on); };
    if (S === 0) { dark(true); this.step2 = 1; } else if (S === 1 && this.c > .9) { this.park(); D.time += 45; const W = D.app.engine.weather; W.hour = (W.hour + .2) % 24; this.step2 = 2; dark(false); } else if (S === 2 && this.c > 5.2) { if (this.sev > 1) return this.stop('hit'); dark(true); this.step2 = 3; } else if (S === 3 && this.c > 6) { this.over(); dark(false); setTimeout(() => $('.dark')?.remove(), 700); D.app.toast(t('ac_ok1'), 'good'); }
  }
  park() { // beside the person, along the street, where there is room
    const D = this.D, C = D.city, F = this.main, tr = D.truck, n = nearest(F.x, F.z), q = n.e.at(n.s), ry0 = Math.atan2(-q.dz, q.dx); let best = null; for (const u of [5.4, -5.4, 7, -7, 3.6, -3.6]) for (const o of [2.2, -2.2, 0, 3.4, -3.4]) { const p = n.e.at(Math.max(4, Math.min(n.e.L - 4, n.s + u)), Math.sign(n.o || 1) * Math.max(n.e.m + 1.2, Math.min(n.e.W - 1.1, Math.abs(n.o))) + o * .5), d = hyp(p.x - F.x, p.z - F.z), away = Math.min(...[-1, -.5, 0, .5, 1].map((k) => hyp(p.x - tr.x - tr.fx * k * tr.f.len / 2, p.z - tr.z - tr.fz * k * tr.f.len / 2))), hit = D.ground.near(p.x, p.z).some((b) => hyp(b.x - p.x, b.z - p.z) < (b.r ?? Math.min(b.a, b.b)) + 1.6), cost = Math.abs(d - 4.6) + (d < 3.4 ? 20 : 0) + (away < 3.6 ? 30 : 0) + (hit ? 15 : 0); if (!best || cost < best.cost) best = { ...p, cost }; }
    const g = this.van = ambulance(C); g.position.set(best.x, 0, best.z); g.rotation.set(0, ry0 + (n.o > 0 ? Math.PI : 0), 0); g.traverse((o) => o.layers.set(0)); C.scene.add(g); for (const c of D.flow.cars) if (!c.off && hyp(c.x - best.x, c.z - best.z) < 6.5) c.dead = true; const a = Math.atan2(-(best.z - F.z), best.x - F.x); this.az = a + (Math.abs(Math.sin(a + 1.1 - tr.ry)) > Math.abs(Math.sin(a - 1.1 - tr.ry)) ? 1.1 : -1.1); this.med = [white(11), white(23)]; this.k = 1; this.look = [F.x, F.z];
  }
  over() { const D = this.D, P = D.city.life.people; if (this.state !== 'back') for (const F of this.list) P.clear(F); this.leave(); D.acc = null; $('.accard')?.remove(); }
  leave() { if (this.van) { this.D.city.scene.remove(this.van); this.van = null; } }
  // The end of the job, for driving off or for hitting somebody at speed
  stop(why) {
    const D = this.D, p = D.app.p, cost = Math.min(p.coins, COST[this.sev]); this.state = 'end'; D.state = 'end'; ears.stop(); sfx.bad(); $('.accard')?.remove(); $('.dark')?.remove(); p.coins -= cost; D.app.save(); if ($('#sy')) $('#sy').hidden = true;
    D.app.sheet(`<h2>${t(why === 'run' ? 'ac_run' : 'ac_end')}</h2><p>${t(why === 'run' ? 'ac_run_t' : 'ac_end_t', { v: num(this.v * 3.6) })}</p><p class="mut">${t('ac_tip')}</p>${cost ? `<div class="chips"><span class="chip">−${cost} ${t('coins')}</span></div>` : ''}<div class="acts"><button class="btn" data-a="menu">${t('menu')}</button><button class="btn p" data-a="again">${t('again')}</button></div>`, (a) => { if (a === 'menu') D.app.menu(); else if (D.story) D.app.startChapter(D.story.i); else D.app.play('drive', { ...D.o, seed: D.seed }); }, 'small');
  }
  card() {
    let e = $('.accard'); if (this.state === 'cut' || this.state === 'back' || this.state === 'end') { e?.remove(); return; } if (!e) { e = document.createElement('div'); e.className = 'card accard'; e.innerHTML = `<i>${icon('aid')}</i><div><b></b><p></p><div class="bar"><i></i></div></div>`; this.D.app.hud.append(e); } const near = this.far < NEAR, k = Math.min(1, this.help / NEED[this.sev]), say = t(this.state === 'brake' ? 'ac_brake' : !near || (!this.still && this.away > 1.5) ? 'ac_far' : this.still ? 'ac_help' : 'ac_stop'); const b = $('b', e), p = $('p', e), T = t('ac_t' + this.sev); if (b.textContent !== T) b.textContent = T; if (p.textContent !== say) p.textContent = say; e.classList.toggle('bad', say === t('ac_far')); $('.bar i', e).style.width = k * 100 + '%';
  }
  // the driver out of the cab, the medics, the flashing lights
  draw(now, dt) {
    const D = this.D, K = D.city.folk, tr = D.truck, F = this.main || this.list[0], h = tr.f.len / 2, w = tr.f.wide / 2, rx = -tr.fz, rz = tr.fx, P = D.city.life.people; if (this.state !== 'back') this.hold(); if (!K) return; const at = (a, b) => [tr.x + tr.fx * a + rx * b, tr.z + tr.fz * a + rz * b];
    if ((this.state === 'go' && this.still && this.help > .5) || this.out) {
      if (!this.out) { const [x, z] = at(h - 1.2, w + .5); this.out = { x, z, ph: 0, ry: tr.ry }; } const M = this.out, d0 = hyp(F.x - tr.x, F.z - tr.z) || 1, ux = (tr.x - F.x) / d0, uz = (tr.z - F.z) / d0, goal = this.state === 'back' ? at(h - 1.2, w + .5) : [F.x + ux * .75 + uz * .55, F.z + uz * .75 - ux * .55], a = (M.x - tr.x) * tr.fx + (M.z - tr.z) * tr.fz, ga = (goal[0] - tr.x) * tr.fx + (goal[1] - tr.z) * tr.fz, gb = (goal[0] - tr.x) * rx + (goal[1] - tr.z) * rz, mb = (M.x - tr.x) * rx + (M.z - tr.z) * rz, via = (a < h + .3) !== (ga < h + .3) || (a < h + .3 && mb * gb < 0) ? at(h + .7, w + .6) : goal, [gx, gz] = via, dx = gx - M.x, dz = gz - M.z, d = hyp(dx, dz);
      if (d > .1) { const v = Math.min(d / Math.max(dt, .001), 2.7); M.x += dx / d * v * dt; M.z += dz / d * v * dt; M.ry = Math.atan2(-dz, dx); M.ph += v * dt / 1.97; K.put(this.who, M.x, .04, M.z, M.ry, 'run', M.ph); } else { M.ry = Math.atan2(-(F.z - M.z), F.x - M.x); K.put(this.who, M.x, .04, M.z, M.ry, this.state === 'back' ? 'idle' : this.sev ? 'help' : 'talk', now * .22); } (P.more ??= []).push({ x: M.x, z: M.z, fx: 1, fz: 0, v: 0, len: .6, wid: .7 }); if (this.state === 'cut' && this.van) this.out = { ...M, x: F.x + ux * 1.7, z: F.z + uz * 1.7 };
    }
    if (this.van) { const V = this.van.position, u = hyp(V.x - F.x, V.z - F.z) || 1, x = (V.x - F.x) / u, z = (V.z - F.z) / u; K.put(this.med[0], F.x + x * .8, F.y, F.z + z * .8, Math.atan2(z, -x), 'help', now * .2); K.put(this.med[1], F.x + x * 1.5 - z * 1.1, F.y, F.z + z * 1.5 + x * 1.1, Math.atan2(z, -x) + .5, 'radio', now * .16); const c = Math.cos(this.van.rotation.y), s = Math.sin(this.van.rotation.y), f = Math.sin(now * 17) > 0; for (const [b, col] of [[.34, [.12, .34, 1]], [-.34, [1, .13, .08]]]) if ((b > 0) === f) D.city.dot(V.x - .2 * c + b * s, 1.86, V.z + .2 * s + b * c, ...col, 5.5); }
  }
  // cars wait on both sides until it is over
  hold() { const F = this.main || this.list[0], P = this.D.city.life.people, n = nearest(F.x, F.z), L = P.more ??= []; if (n.d > n.e.full + 1) return; for (const d of [1, -1]) for (let i = 0; i < n.e.n; i++) { const s = n.s - d * 10; if (s < n.e.ta + 4 || s > n.e.L - n.e.tb - 4) continue; const q = n.e.at(s, -d * n.e.lane(i)); L.push({ x: q.x, z: q.z, fx: q.dx, fz: q.dz, v: 0, len: .5, wid: .9 }); } }
  // 0: your own view. 1: beside the person.
  eye(c, dt) {
    const D = this.D, F = this.main || this.list[0], io = D.held.s, want = this.state === 'brake' || this.state === 'cut' || this.state === 'end' || (this.state === 'go' && this.still && this.far < NEAR && !io.up && !io.down); this.k = Math.max(0, Math.min(1, this.k + (want ? dt / .5 : -dt / .6))); if (!this.k) return; const e = 1 - Math.exp(-dt * 6); this.look[0] = lerp(this.look[0], F.x, e); this.look[1] = lerp(this.look[1], F.z, e);
    const [x, z] = this.look, R = this.state === 'cut' ? 6.6 : 7, a = this.az + this.c * .035, q = this.cam; q.position.set(x + Math.cos(a) * R, 2.1, z - Math.sin(a) * R); q.lookAt(x, .2, z); const u = smooth(this.k); c.position.lerp(q.position, u); c.quaternion.slerp(q.quaternion, u); c.fov = lerp(c.fov, c.aspect < 1 ? 62 : 46, u); c.updateProjectionMatrix();
  }
}
export function dropAmbulance() { if (van) { dropVehicle(van); van = null; } }
