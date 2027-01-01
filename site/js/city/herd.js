// Many vehicles of one kind. Close to the eye they have every bolt; further off a plain shape of the same size does, and that one throws the shadows of both.
import * as THREE from '../vendor/three.js';
import { EYE, G } from '../gfx/shared.js';
import { KINDS, trafficMesh, plainMesh } from './cars.js';
import { rollWheels } from '../gfx/solid.js';

// How far away something at x, z looks, in metres: a long lens brings it closer.
export const reach = (x, z, y = 1) => Math.hypot(x - EYE.x, y - EYE.y, z - EYE.z) * EYE.k;
export const closeUp = (hi) => (!hi ? 30 : G.lite ? 46 : 95);
export class Herd {
  constructor(city, kind, n, parked = false) {
    this.kind = kind; this.cap = n; this.parked = parked; this.fine = trafficMesh(kind, parked ? city.mat : city.rolls, n, parked); const P = this.plain = plainMesh(kind, city.mat, n, parked), c = new THREE.Color('#fff'); for (const m of [this.fine, P]) m.setColorAt(0, c); this.fine.castShadow = false; this.a = this.b = 0;
    // in the picture: the far ones. In the shadow map: the near ones too, which stand behind them in the list
    P.onBeforeShadow = () => { P.count = this.b + this.a; }; P.onAfterShadow = () => { P.count = this.b; };
  }
  get on() { return [this.fine, this.plain]; }
  begin() { this.a = this.b = 0; }
  put(matrix, color, near) { if (this.a + this.b >= this.cap) return false; const m = near ? this.fine : this.plain, i = near ? this.a++ : this.b++; m.setMatrixAt(i, matrix); m.setColorAt(i, color); return true; }
  end() {
    const { fine: F, plain: P, a, b } = this; P.instanceMatrix.array.set(F.instanceMatrix.array.subarray(0, a * 16), b * 16); F.count = a; P.count = b; F.visible = a > 0; P.visible = a + b > 0; if (a && !this.parked) rollWheels(F, a, KINDS[this.kind].len * .58); for (const m of this.on) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
  clear() { this.begin(); this.end(); }
}
