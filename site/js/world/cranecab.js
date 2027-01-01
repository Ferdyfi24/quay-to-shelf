// The operator's seat under the trolley of a quay crane, leaning over the glass floor with a stick in each hand. In metres, nose along +x,
// right along +z, the eye at the origin. Everything hangs at the height of the eye, so the camera never leaves the middle.
import * as THREE from '../vendor/three.js';
import { Solid } from '../gfx/solid.js';
import { cabMat } from '../city/cockpit.js';
import { num } from '../i18n.js';

const BLK = 'rubber:#fff', GREY = 'plaster:#6a7276', DARK = 'plaster:#3a4246', FRAME = 'paint:#c9a227', STEEL = 'plate:#8d9698', JEANS = 'plaster:#2b3f5c', VEST = 'plaster:#d2601c', SKIN = 'plaster:#9a6b4a', FLOOR = -1.34, WIDE = .88, ST = [-.02, -.64, .35];
export class CraneCab {
  constructor() {
    const mat = cabMat(), g = this.g = new THREE.Group(), k = new Solid(4000), both = (f) => { for (const s of [-1, 1]) f(s); }; g.rotation.order = 'YXZ'; this.t = 0;
    // glass floor: a yellow frame, bars that carry a boot, and solid floor beside it
    k.shade = .8; both((s) => { k.beam([-.5, FLOOR, s * WIDE], [1.3, FLOOR, s * WIDE], .06, .06, FRAME).box(1.9, .03, .4, BLK, .36, FLOOR - .03, s * (WIDE + .23)).beam([1.3, FLOOR, s * 1.14], [1.5, .75, s * 1.1], .06, .07, GREY).beam([1.3, FLOOR, s * .4], [1.5, .75, s * .38], .035, .04, GREY); }); k.beam([1.3, FLOOR, -1.16], [1.3, FLOOR, 1.16], .07, .07, FRAME).beam([-.5, FLOOR, -WIDE], [-.5, FLOOR, WIDE], .07, .06, FRAME).beam([1.41, -.28, -1.12], [1.41, -.28, 1.12], .035, .045, GREY).beam([1.5, .72, -1.12], [1.5, .72, 1.12], .08, .08, GREY);
    k.shade = .6; for (let i = 1; i < 4; i++) k.beam([-.5 + i * .45, FLOOR + .01, -WIDE], [-.5 + i * .45, FLOOR + .01, WIDE], .012, .018, STEEL); both((s) => k.beam([-.48, FLOOR + .012, s * .3], [1.28, FLOOR + .012, s * .3], .01, .014, STEEL)); k.quad([-1.4, FLOOR, WIDE], [-.5, FLOOR, WIDE], [-.5, FLOOR, -WIDE], [-1.4, FLOOR, -WIDE], BLK);
    // consoles at the elbows, with the things that are on them
    both((s) => { const z = s * (ST[2] + .05); k.shade = 1; k.box(.52, .07, .2, 'plaster:#59646a', -.25, ST[1] - .11, z).box(.5, .012, .17, 'plaster:#2e363a', -.25, ST[1] - .04, z).box(.08, .6, .1, DARK, -.4, FLOOR, z); k.cyl(.042, .035, BLK, ST[0], ST[1] - .03, s * ST[2], .024, 14); for (let i = 0; i < 4; i++) k.cyl(.012, .014, ['paint:#2fa35a', 'paint:#e0a012', 'paint:#d9dbd8', 'paint:#2b6fb0'][i], -.1 - i * .045, ST[1] - .028, s * (ST[2] + .09), .011, 10); }); k.cyl(.027, .028, 'paint:#c9221a', -.03, ST[1] - .028, ST[2] + .1, .024, 16);
    // knees, shins and boots of whoever sits here
    k.shade = .95; both((s) => { k.tube([-.66, -.76, s * .15], [-.17, -.7, s * .27], .092, JEANS, 12, .078).ball(.082, JEANS, -.17, -.7, s * .27, 1, 12).tube([-.17, -.7, s * .27], [-.06, FLOOR + .12, s * .41], .07, JEANS, 12, .052); k.box(.27, .1, .1, 'rubber:#8a6a4a', .02, FLOOR + .03, s * .43); });
    g.add(k.mesh(mat, { cast: false }));
    // sticks, hands and sleeves
    this.sticks = [-1, 1].map((s) => { const P = new THREE.Group(), q = new Solid(500); q.shade = .8; q.beam([0, -.02, 0], [0, .085, 0], .02, .02, STEEL).geo(new THREE.CylinderGeometry(.021, .026, .09, 14), BLK, 0, .11, 0).ball(.022, BLK, 0, .155, 0, .8, 12); q.ball(.04, SKIN, -.012, .122, s * .004, .82, 12); for (let i = 0; i < 4; i++) q.beam([-.018, .098 + i * .016, s * -.034], [.03, .098 + i * .016, s * -.014], .017, .016, SKIN); q.beam([-.02, .15, s * .012], [.012, .17, s * .004], .018, .018, SKIN); P.add(q.mesh(mat, { cast: false })); P.position.set(ST[0], ST[1], s * ST[2]); g.add(P); const a = new Solid(200); a.shade = .85; a.geo(new THREE.CylinderGeometry(.036, .056, 1, 12).rotateX(Math.PI / 2).translate(0, 0, .5), VEST); const arm = a.mesh(mat, { cast: false }); arm.matrixAutoUpdate = true; g.add(arm); return { s, P, arm, a: 0, b: 0 }; });
    // the small screen: what hangs on the ropes, how high, how far out, the wind
    const c = this.cv = document.createElement('canvas'); c.width = 256; c.height = 192; this.x = c.getContext('2d'); this.tex = new THREE.CanvasTexture(c); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter; const m = this.scr = new THREE.Mesh(new THREE.PlaneGeometry(.2, .15), new THREE.MeshBasicMaterial({ map: this.tex })), f = new Solid(60); f.shade = .6; f.box(.225, .175, .025, BLK, 0, -.0875, -.018); const M = new THREE.Group(); M.add(f.mesh(mat, { cast: false }), m); M.position.set(.24, -.84, .6); M.up.set(1, 0, 0); M.lookAt(0, 0, 0); g.add(M);
  }
  // at: the eye in the world. ry: which way the nose points. sx, sy: the two sticks, jolt: how hard it shakes
  update(dt, at, ry, { sx = 0, sy = 0, sway = 0, jolt = 0, load = 0, high = 0, out = 0, wind = 0, dark = false }, ex) {
    this.t += dt; const g = this.g, k = 1 - Math.exp(-dt * 14); g.position.copy(at); g.rotation.set(Math.sin(this.t * 37) * jolt * .012, ry, sway * .02 + Math.sin(this.t * 43) * jolt * .012); const el = this.el ??= new THREE.Vector3(), to = this.to ??= new THREE.Vector3(), z = this.z ??= new THREE.Vector3(0, 0, 1);
    for (const S of this.sticks) { S.a += ((S.s < 0 ? 0 : sy) * -.3 - S.a) * k; S.b += ((S.s < 0 ? sx : 0) * .34 - S.b) * k; S.P.rotation.set(S.b, 0, S.a); to.set(0, .1, 0).applyEuler(S.P.rotation).add(S.P.position); to.x -= .03; el.set(-.5, -.5, S.s * .56); const d = el.distanceTo(to); S.arm.position.copy(to); S.arm.scale.set(1, 1, d); S.arm.quaternion.setFromUnitVectors(z, el.clone().sub(to).normalize()); }
    const s = .62 / ex; this.scr.material.color.setScalar(s * (dark ? .7 : 1)); if ((this.n = (this.n || 0) + 1) % 6) return; const x = this.x, row = (y, a, b, c = '#f2f6f6') => { x.fillStyle = '#8fa6ab'; x.font = '600 21px Barlow, Arial'; x.textAlign = 'left'; x.fillText(a, 16, y); x.fillStyle = c; x.font = '700 32px "Barlow Condensed", Arial'; x.textAlign = 'right'; x.fillText(b, 240, y + 2); }; x.fillStyle = '#0c1517'; x.fillRect(0, 0, 256, 192); x.fillStyle = '#123f47'; x.fillRect(0, 0, 256, 8); row(44, 'LOAD', `${num(load, 1)} t`, load ? '#ffc72e' : '#f2f6f6'); row(86, 'HEIGHT', `${num(high, 1)} m`); row(128, 'OUT', `${num(out, 1)} m`); row(170, 'WIND', `${num(wind)} kn`, wind > 14 ? '#ff6a3d' : '#f2f6f6'); this.tex.needsUpdate = true;
  }
  dispose() { this.tex.dispose(); this.g.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); }
}
