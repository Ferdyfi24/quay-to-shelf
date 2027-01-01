// Street trees. Near ones are full meshes with leaf cards, far ones are two crossed pictures of the same tree.
import * as THREE from '../vendor/three.js';
import INDEX from './trees-index.js';
import { G, HAZE, LAMPS } from './shared.js';
import { SHADOW } from './lite.js';
import { surface, KIND } from './surface.js';

const TYPES = INDEX.map((t) => t.name), H = { angsana: 9.5, trembesi: 9, ketapang: 6, palem: 10, glodokan: 8.2, semak: 1.3 }, W = { angsana: 10, trembesi: 15, ketapang: 5.4, palem: 7.4, glodokan: 2.6, semak: 2.4 };
const SWAY = /* glsl */`{ vec3 o_ = vec3(0.);
#ifdef USE_INSTANCING
o_ = instanceMatrix[3].xyz;
#endif
float s_ = uTime * 1.3 + dot(o_.xz, vec2(.13, .17)), k_ = position.y * position.y * .0011 * (1. + 1.7 * uRain); transformed.x += (sin(s_) + .4 * sin(s_ * 2.7 + position.x * 1.7 + position.y)) * k_ + sin(uTime * 3.1 + position.x * 3. + position.z * 2.3) * .018; transformed.z += cos(s_ * .8) * k_ * .7; }`;

function leafMaterial(map, far) {
  const m = G.lite ? new THREE.MeshLambertMaterial({ map, alphaTest: far ? .42 : .4, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ map, alphaTest: far ? .42 : .4, side: THREE.DoubleSide, roughness: .72, envMapIntensity: .9 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime, uRain; varying vec3 vW; varying vec3 vC;${far ? '\nattribute float aCol;' : ''}`).replace('#include <uv_vertex>', far ? `#include <uv_vertex>\nvMapUv = vec2((uv.x * .98 + .01 + aCol) / ${TYPES.length.toFixed(1)}, uv.y);` : '#include <uv_vertex>').replace('#include <begin_vertex>', `#include <begin_vertex>\n${SWAY}\nvC = vec3(1.);\n#ifdef USE_INSTANCING_COLOR\nvC = instanceColor;\n#endif`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 w_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nw_ = instanceMatrix * w_;\n#endif\nvW = (modelMatrix * w_).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vC; uniform float uLamp; uniform vec2 uLeaf;${HAZE}${LAMPS}`).replace('#include <color_fragment>', 'float near_ = length(vViewPosition); if (near_ < uLeaf.y && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > smoothstep(uLeaf.x, uLeaf.y, near_)) discard; diffuseColor.rgb *= vC * vec3(.64, .69, .56);').replace('#include <normal_fragment_maps>', 'normal = normalize(vNormal);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ reflectedLight.directSpecular *= .08; reflectedLight.indirectSpecular *= .3; vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float back = pow(max(dot(normalize(-vViewPosition), sv), 0.), 3.) * .5 + .1; if (uLamp > .02) reflectedLight.directDiffuse += diffuseColor.rgb * lampLight(vW, vec3(0., .4, 0.)) * uLamp * uLamp * .8; reflectedLight.directDiffuse += diffuseColor.rgb * uSunCol * vec3(.95, 1.05, .45) * back * .24 * (.4 + .6 * max(0., vNormal.y)); }`)
      .replace('#include <opaque_fragment>', 'outgoingLight = haze(outgoingLight, vW);\n#include <opaque_fragment>'); if (G.lite) s.fragmentShader = s.fragmentShader.replace('#include <shadowmap_pars_fragment>', SHADOW);
  }; m.customProgramCacheKey = () => 'leaf' + (far ? 'F' : '') + (G.lite ? 'L' : ''); return m;
}

export class Trees {
  static async load(renderer, url, lo) {
    const [bin, im] = await Promise.all([import('./trees-data.js').then((m) => Uint8Array.from(atob(m.default), (c) => c.charCodeAt(0)).buffer), fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }))]);
    const map = new THREE.Texture(im); map.flipY = false; map.colorSpace = THREE.SRGBColorSpace; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = 4; map.needsUpdate = true; return new Trees(renderer, bin, map, lo);
  }
  constructor(renderer, bin, map, lo) {
    this.lo = lo; this.bark = surface(); this.leaf = leafMaterial(map, false); this.kinds = {};
    for (const t of INDEX) {
      const g = (h, bark) => { const o = new THREE.BufferGeometry(), P = Float32Array.from(new Int16Array(bin, h.po, h.n * 3), (v) => v / 200), U = Float32Array.from(new Int16Array(bin, h.uo, h.n * 2), (v) => v / 4096); const N = new Int8Array(h.n * 4), n = new Int8Array(bin, h.no, h.n * 3); for (let i = 0; i < h.n; i++) { N[i * 4] = n[i * 3]; N[i * 4 + 1] = n[i * 3 + 1]; N[i * 4 + 2] = n[i * 3 + 2]; } o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2)); o.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, h.io, h.i), 1)); if (bark) { const T = new Uint8Array(h.n * 4); for (let i = 0; i < h.n; i++) { T[i * 4] = T[i * 4 + 1] = t.name === 'palem' ? 148 : 235; T[i * 4 + 2] = t.name === 'palem' ? 132 : 225; T[i * 4 + 3] = KIND[t.name === 'palem' ? 'concrete' : 'bark']; } o.setAttribute('tint', new THREE.BufferAttribute(T, 4, true)); } return o; };
      this.kinds[t.name] = { bark: g(t.bark, true), leaf: g(t.leaf, false) };
    }
    this.atlas = this.shoot(renderer, map); this.farMat = leafMaterial(this.atlas.texture, true); this.farMat.alphaTest = .38;
  }
  // Photograph every kind once, from the side, into one strip.
  shoot(r, map) {
    const S = this.lo ? 192 : 320, n = TYPES.length, rt = new THREE.WebGLRenderTarget(S * n, S, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, -40, 40), lm = new THREE.MeshBasicMaterial({ map, alphaTest: .3, side: THREE.DoubleSide, toneMapped: false }), bm = new THREE.MeshBasicMaterial({ color: '#6b5a48', toneMapped: false }), cc = r.getClearColor(new THREE.Color()).clone(), ca = r.getClearAlpha(), tm = r.toneMapping; r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(rt); r.setClearColor('#2c3a17', 0); r.clear(); r.autoClear = false; TYPES.forEach((t, i) => { const a = new THREE.Mesh(this.kinds[t].bark, bm), b = new THREE.Mesh(this.kinds[t].leaf, lm); sc.add(a, b); cam.left = -W[t] / 2; cam.right = W[t] / 2; cam.top = H[t]; cam.bottom = 0; cam.updateProjectionMatrix(); rt.viewport.set(i * S, 0, S, S); rt.scissor.set(i * S, 0, S, S); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(); r.render(sc, cam); sc.remove(a, b); }); r.autoClear = true; rt.scissorTest = false; rt.viewport.set(0, 0, S * n, S); r.setRenderTarget(null); r.setClearColor(cc, ca); r.toneMapping = tm; return rt;
  }
  // list: { t, x, z, y, s, r } in the order they were planted
  forest(list, { near = this.lo ? 26 : 90, radius = this.lo ? 45 : 95 } = {}) { return new Forest(this, list, near, radius); }
}

class Forest {
  constructor(T, list, near, radius) {
    this.T = T; this.list = list; this.near = near; this.R = radius; this.group = new THREE.Group(); this.sets = {}; const col = new THREE.Color(), o = this.o = new THREE.Object3D(); this.at = [1e9, 1e9];
    for (const t of TYPES) { if (!list.some((a) => a.t === t)) continue; const k = T.kinds[t], mk = (g, m) => { const i = new THREE.InstancedMesh(g, m, near); i.count = 0; i.castShadow = i.receiveShadow = true; i.frustumCulled = false; i.setColorAt(0, col.set('#fff')); this.group.add(i); return i; }; const s = this.sets[t] = { bark: mk(k.bark, T.bark), leaf: mk(k.leaf, T.leaf), n: 0, cast: 0 }; for (const m of [s.bark, s.leaf]) { m.onBeforeShadow = () => { m.count = s.cast; }; m.onAfterShadow = () => { m.count = s.n; }; } }
    // two crossed quads with normals that open outwards
    const P = [], N = [], U = [], I = []; for (const a of [0, Math.PI / 2]) { const c = Math.cos(a), s = Math.sin(a), k = P.length / 3; for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { P.push(x * c, y, x * s); const n = [x * 1.5 * c, y * .9 + .12, x * 1.5 * s], l = Math.hypot(...n); N.push(n[0] / l, n[1] / l, n[2] / l); U.push(x + .5, y); } I.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); this.col = new THREE.InstancedBufferAttribute(new Float32Array(list.length), 1); g.setAttribute('aCol', this.col);
    const f = this.far = new THREE.InstancedMesh(g, T.farMat, Math.max(1, list.length)); f.frustumCulled = false; f.castShadow = !T.lo; f.receiveShadow = false; f.setColorAt(0, col.set('#fff')); f.onBeforeShadow = (r, q, c, sun) => { f.count = sun.right < 120 ? 0 : this.nf; }; f.onAfterShadow = () => { f.count = this.nf; }; this.group.add(f);
    // full trees that stand a little way off throw the shadow of their picture, so the many leaves are drawn into the shadow map for the nearest ones only
    const g2 = g.clone(), b = this.back = new THREE.InstancedMesh(g2, T.farMat, near); g2.setAttribute('aCol', this.col2 = new THREE.InstancedBufferAttribute(new Float32Array(near), 1)); b.frustumCulled = false; b.castShadow = !T.lo; b.count = this.nb = 0; b.setColorAt(0, col.set('#fff')); b.onBeforeShadow = () => { b.count = this.nb; }; b.onAfterShadow = () => { b.count = 0; }; this.group.add(b);
    this.cells = new Map(); list.forEach((a, i) => { const q = 1 - .24 * ((i * 37 % 100) / 100), w = 1 - .1 * ((i * 53 % 100) / 100); a.c = [q * w, q, q * .92]; const k = Math.floor(a.x / 40) + ',' + Math.floor(a.z / 40); if (!this.cells.has(k)) this.cells.set(k, []); this.cells.get(k).push(a); }); this.fill(new Set());
  }
  // the pictures of all trees further away. Each tree keeps its numbers, so that a new list is nothing but copying
  fill(skip) {
    const { far: f, back: b, o } = this, put = (m, K, n, a) => { if (!a.m) { o.position.set(a.x, a.y || 0, a.z); o.rotation.set(0, a.r, 0); const s = a.s || 1; o.scale.set(W[a.t] * s, H[a.t] * s, W[a.t] * s); o.updateMatrix(); a.m = Float32Array.from(o.matrix.elements); a.k = TYPES.indexOf(a.t); } m.instanceMatrix.array.set(a.m, n * 16); m.instanceColor.array.set(a.c, n * 3); K.array[n] = a.k; };
    let n = 0, k = 0; for (const a of this.list) if (!skip.has(a)) put(f, this.col, n++, a); else if (a.back) put(b, this.col2, k++, a); f.count = this.nf = n; this.nb = k; for (const q of [f.instanceMatrix, f.instanceColor, this.col, b.instanceMatrix, b.instanceColor, this.col2]) q.needsUpdate = true;
  }
  update(x, z) {
    if (Math.hypot(x - this.at[0], z - this.at[1]) < 7) return; this.at = [x, z]; const R = this.R, pick = []; for (let i = Math.floor((x - R) / 40); i <= Math.floor((x + R) / 40); i++) for (let j = Math.floor((z - R) / 40); j <= Math.floor((z + R) / 40); j++) for (const a of this.cells.get(i + ',' + j) || []) { const d = Math.hypot(a.x - x, a.z - z) * (a.t === 'semak' ? 1.8 : 1); if (d < R) pick.push([d, a]); }
    for (const a of this.close || []) a.i = -1; pick.sort((p, q) => p[0] - q[0]); pick.length = Math.min(pick.length, this.near); const n = {}, o = this.o, col = new THREE.Color(), used = new Set(); for (const t in this.sets) this.sets[t].cast = 0; for (const [d, a] of pick) { const s = this.sets[a.t], i = n[a.t] = (n[a.t] ?? -1) + 1; a.back = d > 48; if (!a.back) s.cast++; o.position.set(a.x, a.y || 0, a.z); o.rotation.set(0, a.r, 0); o.scale.setScalar(a.s || 1); o.updateMatrix(); for (const m of [s.bark, s.leaf]) { m.setMatrixAt(i, o.matrix); m.setColorAt(i, col.setRGB(...a.c)); } a.i = i; used.add(a); }
    for (const t in this.sets) for (const m of [this.sets[t].bark, this.sets[t].leaf]) { m.count = this.sets[t].n = (n[t] ?? -1) + 1; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } this.close = used; this.fill(used);
  }
  // something has run into this one: it swings away from the blow and back
  shake(a, dx, dz, v) { const s = { a, dx, dz, v: Math.min(1, v), t: 0 }; (this.shaken ??= new Map()).set(a, s); }
  step(dt) {
    if (!this.shaken?.size) return; const o = this.o, q = this.q ??= new THREE.Quaternion(), ax = this.ax ??= new THREE.Vector3(); for (const [a, s] of this.shaken) { s.t += dt; const end = s.t > 2.4, k = end ? 0 : s.v * .11 * Math.exp(-s.t * 2.1) * Math.sin(s.t * 11 + .25), S = this.sets[a.t]; if (end) this.shaken.delete(a); if (!(a.i >= 0) || !S) continue; o.position.set(a.x, a.y || 0, a.z); o.rotation.set(0, a.r, 0); o.scale.setScalar(a.s || 1); o.quaternion.premultiply(q.setFromAxisAngle(ax.set(s.dz, 0, -s.dx), k)); o.updateMatrix(); for (const m of [S.bark, S.leaf]) { m.setMatrixAt(a.i, o.matrix); m.instanceMatrix.needsUpdate = true; } }
  }
}
