// What a knock looks and feels like: sparks, splinters and dust where it happened, a camera that shakes, half a second in slow
// motion, a scratch that stays, and a card that says what hit what, how hard, and what it did to the goods.
import * as THREE from '../vendor/three.js';
import { t, num, money } from '../i18n.js';
import { G } from '../gfx/shared.js';
import { Puffs } from '../city/life.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v), rnd = (a, b) => a + Math.random() * (b - a), hidden = new THREE.Matrix4().makeScale(0, 0, 0);
const CHIP = { metal: ['#c9ced0', '#8d9698', '#3a4246'], carton: ['#c79a63', '#b5864f', '#d9b27c'], wood: ['#a88a63', '#c8a878'], glass: ['#cfe6ea', '#e8f4f6', '#9cc4cc'], stone: ['#b9b6ab', '#8f8d85'], leaf: ['#4f7a35', '#6b9a45'], plastic: ['#1c2023', '#2b3033', '#8d9698', '#c0392b', '#e8a33c'] };
let scratch = null;
export function scratches() { // one dark scuff, drawn once
  if (scratch) return scratch; const c = document.createElement('canvas'); c.width = 128; c.height = 64; const x = c.getContext('2d'); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = x.createRadialGradient(64, 34, 2, 64, 34, 46); g.addColorStop(0, 'rgba(22,20,18,.8)'); g.addColorStop(.5, 'rgba(30,27,24,.42)'); g.addColorStop(1, 'rgba(30,27,24,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 64);
  for (let i = 0; i < 34; i++) { const y = 8 + r() * 48, a = 64 - r() * 56, b = 64 + r() * 56; x.strokeStyle = r() < .45 ? `rgba(214,216,212,${.35 + r() * .5})` : `rgba(14,12,10,${.3 + r() * .5})`; x.lineWidth = .5 + r() * 1.8; x.beginPath(); x.moveTo(a, y); x.lineTo(b, y + (r() - .5) * 9); x.stroke(); } return scratch = new THREE.CanvasTexture(c);
}

export class Impact {
  // root: a group in metres. floor(x, z) is the height at which pieces come to rest.
  constructor(app, root, { floor = () => 0, amp = 1, n = 90, size = 1, chips = 64, litter = false } = {}) {
    this.most = chips; this.litter = litter; this.pop = 0; this.size = size; this.app = app; this.root = root; this.floor = floor; this.amp = amp; this.trauma = 0; this.slow = 0; this.g = new THREE.Group(); root.add(this.g); const B = new THREE.BoxGeometry(1, 1, 1);
    this.S = new THREE.InstancedMesh(B, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), n); this.C = new THREE.InstancedMesh(B, new THREE.MeshLambertMaterial({}), chips); for (const m of [this.S, this.C]) { m.frustumCulled = false; m.count = 0; m.setColorAt(0, new THREE.Color()); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.g.add(m); } this.S.renderOrder = 60;
    this.sp = []; this.ch = []; this.dust = new Puffs(app.engine.hi ? 70 : 40); this.dust.o.frustumCulled = false; this.g.add(this.dust.o);
    this.ring = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { k: { value: 1 }, c: { value: new THREE.Color('#ffb347') } }, vertexShader: 'varying vec2 v; void main(){ v = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 v; uniform float k; uniform vec3 c; void main(){ float r = length(v), a = atan(v.y, v.x), e = 1. - k; float ring = smoothstep(.13, 0., abs(r - .18 - k * .78)) * e; float ray = pow(abs(cos(a * 5. + 1.3)), 22.) * smoothstep(1., .1, r / (.35 + .6 * k)) * e * e; float core = smoothstep(.42, 0., r) * e * e * e; gl_FragColor = vec4(c * (ring * .4 + ray * 1.1) + vec3(1., .93, .8) * core * .9, 1.); }' })); this.ring.visible = false; this.ring.renderOrder = 70; this.g.add(this.ring);
    this.D = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: scratches(), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 18); this.D.frustumCulled = false; for (let i = 0; i < 18; i++) this.D.setMatrixAt(i, hidden); this.di = 0; this.D.visible = false; this.g.add(this.D);
    this.o = new THREE.Object3D(); this.col = new THREE.Color(); this.q = new THREE.Quaternion(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(1, 0, 0); this.z = new THREE.Vector3(0, 0, 1);
  }
  dispose() { this.root.remove(this.g); this.el?.remove(); this.el = null; for (const m of [this.S, this.C, this.D, this.ring]) { m.geometry.dispose(); m.material.dispose(); m.dispose?.(); } }

  // at: where, in metres. n: the way the pieces fly. v: 0 a touch, 1 as hard as it gets.
  burst(at, n, v, kind = 'metal', color = null) {
    const [x, y, z] = at, spark = kind === 'metal' ? Math.round(8 + v * 46) : kind === 'glass' ? Math.round(v * 20) : 0, chips = CHIP[kind] ? Math.round(2 + v * (kind === 'carton' ? 11 : 13)) : 0, put = (L, max, p) => { if (L.length >= max) L.shift(); L.push(p); };
    for (let i = 0; i < spark; i++) { const s = (5 + v * 15) * rnd(.35, 1); put(this.sp, this.S.instanceMatrix.count, { x, y, z, vx: (n[0] + rnd(-.8, .8)) * s, vy: (n[1] + rnd(-.2, 1.1)) * s * .8, vz: (n[2] + rnd(-.8, .8)) * s, a: 0, life: rnd(.28, .55 + v * .55), w: rnd(.05, .11) * (1 + v * .6) * (this.litter ? .2 : this.size) }); }
    for (let i = 0; i < chips; i++) { const s = (2.5 + v * 7) * rnd(.4, 1) * Math.sqrt(this.size), c = CHIP[kind], big = (kind === 'carton' ? .42 : kind === 'wood' ? .26 : .15) * (this.size < 1 ? this.size * 1.15 : 1), leaf = kind === 'leaf'; put(this.ch, this.most, { leaf, x, y, z, vx: (n[0] * .8 + rnd(-.7, .7)) * s, vy: rnd(.2, 1) * s, vz: (n[2] * .8 + rnd(-.7, .7)) * s, a: 0, life: leaf ? rnd(4, 9) : this.litter ? rnd(9, 24) : rnd(1.6, 3.4), s: [rnd(.5, 1.2) * big, kind === 'carton' ? big * rnd(.6, 1) : big * .22, rnd(.5, 1.2) * big], r: [rnd(0, 6), rnd(0, 6), rnd(0, 6)], w: [rnd(-9, 9), rnd(-9, 9), rnd(-9, 9)], c: color && Math.random() < .6 ? color : c[i % c.length] }); }
    const d = kind === 'water' ? 16 : Math.round(3 + v * 9); for (let i = 0; i < d; i++) { const a = rnd(0, 6.28), s = rnd(.4, 2.4) * (1 + v * 2); this.dust.add(kind === 'water' ? 0 : 1, x, y + .1, z, Math.cos(a) * s + n[0] * 2, kind === 'water' ? rnd(3, 9) * (.5 + v) : rnd(.2, 1.4), Math.sin(a) * s + n[2] * 2, rnd(.7, 1.6) * (1 + v) * Math.sqrt(this.size), rnd(.25, .5), rnd(.7, 1.5)); }
    if (kind !== 'water' && kind !== 'soft') { this.ring.position.set(x, y, z); this.ring.scale.setScalar((1.5 + v * 3.4) * Math.sqrt(this.size)); this.rk = 0; this.ring.visible = true; }
  }
  // A ring of dust where something heavy is set down.
  land(x, y, z, hx, hz, v) { const n = 10 + Math.round(v * 8); for (let i = 0; i < n; i++) { const a = i / n * 6.283, c = Math.cos(a), s = Math.sin(a), k = rnd(1.2, 2.6) * (.6 + v); this.dust.add(1, x + c * hx, y + .12, z + s * hz, c * k, rnd(.1, .6), s * k, rnd(.6, 1.2), rnd(.2, .38), rnd(.6, 1.1)); } }
  jolt(k) { this.trauma = Math.min(1, this.trauma + k); }
  hit(o) {
    const v = clamp(o.v); this.burst(o.at, o.n || [0, 1, 0], v, o.kind, o.color); this.jolt(.3 + v * .6); if (v > .22 && !o.quick) { this.slow = this.slow0 = .42 + v * .45; } if (o.scar) this.scar(o.at, o.scar, .8 + v * 1.6); try { navigator.vibrate?.(v > .5 ? [70, 30, 110] : 45); } catch {}
    if (v > .3) { this.pop = Math.max(this.pop, v); this.flash(v); } if (o.say) this.card(o.say, v);
  }
  // one white frame, the way a hit reads in any game
  flash(v) { if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; const e = document.createElement('div'); e.className = 'bang'; e.style.setProperty('--k', (.14 + v * .5).toFixed(2)); document.body.append(e); setTimeout(() => e.remove(), 320); }
  scar(at, n, size) { const o = this.o; o.position.set(at[0] + n[0] * .03, at[1] + (n[1] || 0) * .03, at[2] + n[2] * .03); o.quaternion.setFromUnitVectors(this.z, this.a.set(...n)); o.scale.set(size, size * .5, 1); o.updateMatrix(); this.D.setMatrixAt(this.di = (this.di + 1) % 18, o.matrix); this.D.instanceMatrix.needsUpdate = true; this.D.visible = true; }

  // Slow motion: give it the real time that passed, get back how much the world should move.
  time(dt) { if (this.slow <= 0) return dt; this.slow -= dt; const u = clamp(1 - this.slow / this.slow0); return dt * (u < .3 ? .07 : .07 + .93 * ((u - .3) / .7) ** 2); }
  step(dt) {
    const { S, C, o } = this; this.trauma = Math.max(0, this.trauma - dt * 1.5); let n = 0; for (let i = this.sp.length - 1; i >= 0; i--) if ((this.sp[i].a += dt) >= this.sp[i].life) this.sp.splice(i, 1);
    const hot = this.app.engine.hi ? 5 : 1.15, E = this.eye; for (const p of this.sp) { if (E && (p.x - E.x) ** 2 + (p.y - E.y) ** 2 + (p.z - E.z) ** 2 < 5) p.a = p.life; p.vy -= 13 * dt; const k = Math.exp(-dt * .9); p.vx *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const f = this.floor(p.x, p.z) + .04; if (p.y < f && p.vy < 0) { p.y = f; p.vy *= -.42; p.vx *= .7; p.vz *= .7; } const l = Math.hypot(p.vx, p.vy, p.vz), u = 1 - p.a / p.life; o.position.set(p.x, p.y, p.z); o.quaternion.setFromUnitVectors(this.b, this.a.set(p.vx, p.vy, p.vz).divideScalar(l || 1)); o.scale.set(Math.max(.12, l * .05) * this.size, p.w, p.w); o.updateMatrix(); S.setMatrixAt(n, o.matrix); S.setColorAt(n++, this.col.setRGB(hot * u, hot * u * (.32 + .5 * u), hot * u * u * .5)); }
    S.count = n; if (n) { S.instanceMatrix.needsUpdate = S.instanceColor.needsUpdate = true; } n = 0; for (let i = this.ch.length - 1; i >= 0; i--) if ((this.ch[i].a += dt) >= this.ch[i].life) this.ch.splice(i, 1);
    for (const p of this.ch) { const f = this.floor(p.x, p.z) + p.s[1] / 2; if (p.y > f || p.vy > 0) { p.vy -= 9.8 * dt; if (p.leaf) { const k = Math.exp(-dt * 5.2); p.vx = p.vx * k + Math.sin(p.a * 5 + p.w[0]) * 2.1 * dt; p.vz = p.vz * k + Math.cos(p.a * 4.3 + p.w[1]) * 2.1 * dt; p.vy = Math.max(p.vy * k, -1.25); } p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.r[0] += p.w[0] * dt; p.r[1] += p.w[1] * dt; p.r[2] += p.w[2] * dt; } if (p.y <= f && p.vy < 0) { p.y = f; p.vy = p.vy < -2 ? p.vy * -.3 : 0; p.vx *= .5; p.vz *= .5; p.w[0] *= .4; p.w[2] *= .4; if (!p.vy) p.r[0] = p.r[2] = 0; } const u = Math.min(1, (p.life - p.a) * 3); o.position.set(p.x, p.y, p.z); o.rotation.set(...p.r); o.scale.set(p.s[0] * u, p.s[1] * u, p.s[2] * u); o.updateMatrix(); C.setMatrixAt(n, o.matrix); C.setColorAt(n++, this.col.set(p.c)); }
    C.count = n; if (n) { C.instanceMatrix.needsUpdate = C.instanceColor.needsUpdate = true; } this.dust.step(dt); if (this.ring.visible) { this.rk += dt * 5.5; this.ring.material.uniforms.k.value = Math.min(1, this.rk); if (this.rk >= 1) this.ring.visible = false; }
  }
  // Call after the camera has been placed.
  shake(cam, now) { this.eye = this.litter ? cam.position : null; const z = now - (this.pt ?? now); this.pt = now; if (this.pop > 0 || this.zoomed) { this.pop = Math.max(0, this.pop - Math.min(.1, z) * 2.6); this.zoomed = this.pop > 0; cam.zoom = 1 + this.pop * this.pop * .16; cam.updateProjectionMatrix(); } this.ring.quaternion.copy(cam.quaternion); const k = this.trauma * this.trauma * this.amp; if (k < .002) return; const f = (a, b) => Math.sin(now * a) * .6 + Math.sin(now * b + 1.7) * .4; cam.position.x += f(71, 43) * k; cam.position.y += f(83, 37) * k * .8; cam.rotateZ(f(59, 31) * k * .014); }

  // ---- the card --------------------------------------------------------------------------------------------------------------
  // s: { sev 0..2, title, code, what, speed, from, to, face, u, v, pay }
  card(s, v) {
    this.el?.remove(); const e = this.el = document.createElement('div'); e.className = 'card hitcard s' + s.sev; const lost = Math.max(0, Math.round(s.from) - Math.round(s.to));
    e.innerHTML = `${face(s.face, s.u ?? .5, s.v ?? .5, s.sev, s.code)}<div><b>${s.title}${s.code ? `<i>${s.code}</i>` : ''}</b><p>${s.what}${s.note ? `<small>${s.note}</small>` : ''}</p><div class="hr">${s.speed != null ? `<span>${num(s.speed, 1)} ${s.unit || t('h_ms')}</span>` : ''}${s.pay ? `<span class="no">−${s.cash ? money(s.pay) : s.pay + ' ' + t('coins').toLowerCase()}</span>` : ''}</div>${s.from == null ? '' : `<div class="cond"><div class="bar"><i style="width:${s.from}%"></i></div><span>${t(s.label || 'h_cond')} <strong>${Math.round(s.to)}%</strong>${lost ? ` <em>−${lost}</em>` : ''}</span></div>`}</div>`;
    document.body.append(e); const q = document.querySelector('#hud .stops'); if (q && innerWidth > 620) e.style.top = Math.round(q.getBoundingClientRect().bottom + 10) + 'px'; requestAnimationFrame(() => requestAnimationFrame(() => { const i = e.querySelector('.bar i'); if (i) i.style.width = s.to + '%'; })); clearTimeout(this.gone); this.gone = setTimeout(() => { e.classList.add('out'); setTimeout(() => { e.remove(); if (this.el === e) this.el = null; }, 350); }, 3600 + v * 1600);
  }
}

// Little drawings that show where it was hit, the way an equipment interchange receipt does: one wall of the box with a cross on it.
const star = (x, y, r) => { let d = ''; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, q = i % 2 ? r * .45 : r * (.85 + (i * 7 % 5) * .06); d += (i ? 'L' : 'M') + (x + Math.cos(a) * q).toFixed(1) + ' ' + (y + Math.sin(a) * q).toFixed(1); } return d + 'z'; };
export function face(kind, u, v, sev = 1, code = '') {
  const W = 112, H = 60, L = (d, o = '') => `<path d="${d}" ${o}/>`; let s = '', x = 6 + u * (W - 12), y = 8 + v * (H - 16);
  if (kind === 'side' || kind === 'end' || kind === 'base' || kind === 'top') { const w = kind === 'end' ? 56 : 100, x0 = (W - w) / 2; x = x0 + u * w; y = 9 + v * 42; s = `<rect x="${x0}" y="9" width="${w}" height="42" rx="1.5" class="b"/>`; let d = ''; if (kind === 'end') d = `M${x0 + 28} 11v38M${x0 + 9} 11v38M${x0 + 19} 11v38M${x0 + 37} 11v38M${x0 + 47} 11v38`; else if (kind === 'base') for (let i = 1; i < 12; i++) d += `M${x0 + i * w / 12} 11v38`; else for (let i = 1; i < 25; i++) d += `M${x0 + i * w / 25} 12v36`; s += L(d, 'class="l"'); for (const [a, b] of [[x0, 9], [x0 + w - 5, 9], [x0, 46], [x0 + w - 5, 46]]) s += `<rect x="${a}" y="${b}" width="5" height="5" class="c"/>`; }
  else if (kind === 'pallet') { s = `<rect x="28" y="50" width="56" height="3" class="c"/>`; for (const a of [29, 53, 77]) s += `<rect x="${a}" y="53" width="6" height="4" class="c"/>`; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) s += `<rect x="${29 + j * 18.2}" y="${8 + i * 10.4}" width="17.4" height="9.8" class="k"/>`; x = 29 + u * 54; y = 9 + v * 40; }
  else { s = `<rect x="8" y="16" width="68" height="28" rx="2" class="b"/>${L('M20 16v28M32 16v28M44 16v28M56 16v28M68 16v28', 'class="l"')}<path d="M80 17h15c5 0 8 5 8 13s-3 13-8 13H80z" class="k"/><path d="M89 20h5c3 3 3 17 0 20h-5z" class="g"/>`; x = 8 + u * 95; y = 16 + v * 28; }
  return `<svg class="face" viewBox="0 0 ${W} ${H}" aria-hidden="true">${s}${L(star(x, y, 7 + sev * 3), 'class="m"')}</svg>`;
}
void G;
