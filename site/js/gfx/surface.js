// One physically based material for everything solid. Each vertex says which photographed surface it wears,
// so a whole street with asphalt, plaster, tiles and glass is a single draw call.
import * as THREE from '../vendor/three.js';
import { LAYERS, TILES } from './layers.js';
import { G, HAZE, LAMPS, rollIn } from './shared.js';
import { liteSurface } from './lite.js';

export const KIND = Object.fromEntries(Object.entries(LAYERS).map(([n, l]) => [n, l.i]));
const LIST = Object.values(LAYERS), METAL = { rust: .25, zinc: .3, plate: .2, box: .1, curtain: .55, lobby: .45, glass: .35, paint: .05 };
const GROUND = new Set(['asphalt', 'asphaltOld', 'concrete', 'slab', 'paving', 'grassblock', 'gravel', 'plate', 'lane', 'mark', 'tactile', 'flatroof']);
const P = LIST.map((l, i) => { const n = Object.keys(LAYERS)[i]; return new THREE.Vector4(l.gain, METAL[n] || 0, GROUND.has(n) ? -1 : l.cells[0], l.cells[1]); });          // gain, metal, windows across (-1 marks ground), windows up
export const tex = { tCol: { value: null }, tNrm: { value: null } };
export const plan = { tPlan: { value: null }, uPlanBox: { value: new THREE.Vector4(0, 0, 1, 1) } };                // land use seen from above: grass, soil, concrete, tarmac

const FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tCol; uniform sampler2DArray tNrm; uniform sampler2D uNoise; uniform vec4 kP[${LIST.length}]; uniform float uWet, uLamp, uHome, uTime; uniform sampler2D uMirror; uniform float uMirrorOn; uniform vec2 uRes;
#ifdef K_BLEND
uniform sampler2D tPlan; uniform vec4 uPlanBox;
#endif
varying vec2 vUvK; flat varying float vKind; varying vec3 vTint; varying vec3 vW; flat varying float vSeed;
${HAZE}
${LAMPS}
vec4 kPar; vec4 kD; float kGlass; float kPuddle; float kUp;
float h21(vec2 p){ vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 kNormal(vec3 pos, vec3 n, vec2 uv, vec2 xy, float amount){
  vec3 q0 = dFdx(pos), q1 = dFdy(pos); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 q1p = cross(q1, n), q0p = cross(n, q0); vec3 T = q1p * s0.x + q0p * s1.x, B = q1p * s0.y + q0p * s1.y; float det = max(dot(T, T), dot(B, B)); float sc = det == 0. ? 0. : inversesqrt(det);
  vec3 m = vec3(xy * amount, 1.); m.z = sqrt(max(.05, 1. - dot(m.xy, m.xy))); return normalize(T * (m.x * sc) + B * (m.y * sc) + n * m.z);
}`;

// wheel: for vehicles, turns what Solid.axle has marked
export function surface({ side = THREE.FrontSide, double = false, mirror = false, blend = false, wheel = false, full = !G.lite, ...o } = {}) {
  if (!full) return liteSurface({ side, double, blend, wheel, ...o }, { KIND, P, tex, plan });
  const m = new THREE.MeshStandardMaterial({ side: double ? THREE.DoubleSide : side, envMapIntensity: 1, ...o }); m.defines = { STANDARD: '', K_FINE: '', ...(mirror ? { K_MIRROR: '' } : {}), ...(blend ? { K_BLEND: blend } : {}), ...(wheel ? { K_WHEEL: '' } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, tex, plan, { kP: { value: P } });
    s.vertexShader = rollIn(s.vertexShader).replace('#include <common>', `#include <common>
attribute vec4 tint; varying vec2 vUvK; flat varying float vKind; varying vec3 vTint; varying vec3 vW; flat varying float vSeed;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
float k_ = floor(tint.a * 255. + .5), pf_ = step(63.5, k_); vKind = k_ - pf_ * 64.; vTint = pow(tint.rgb, vec3(2.2)); vUvK = uv; vSeed = 0.;
#ifdef USE_INSTANCING_COLOR
vTint = mix(vTint, vTint * instanceColor, pf_);
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 w_ = vec4(transformed, 1.);
#ifdef USE_INSTANCING
w_ = instanceMatrix * w_; vSeed = fract(dot(instanceMatrix[3].xz, vec2(.137, .311)));
#endif
vW = (modelMatrix * w_).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}`)
      .replace('#include <map_fragment>', `
int ki = int(vKind + .5); vec4 nz = texture2D(uNoise, vW.xz * .011), nz2 = texture2D(uNoise, vW.xz * .083 + vW.y * .05);
#ifdef K_BLEND
vec4 kc; { vec2 gq = (vW.xz + (nz2.rg - .5) * 9. + (texture2D(uNoise, vW.xz * .31).rg - .5) * 2.2 - uPlanBox.xy) / uPlanBox.zw; vec4 pw = texture2D(tPlan, gq) + (vec4(nz2.b, nz.g, nz2.r, nz.b) - .5) * .34;
  ivec4 kk = ivec4(${KIND.grass}, ${KIND.ground}, ${KIND.concrete}, ${KIND.asphaltOld}); vec4 kz = vec4(3.4, 4.5, 5., 6.); int a_ = 0, b_ = 1; if (pw[1] > pw[0]) { a_ = 1; b_ = 0; } if (pw[2] > pw[a_]) { b_ = a_; a_ = 2; } else if (pw[2] > pw[b_]) b_ = 2; if (pw[3] > pw[a_]) { b_ = a_; a_ = 3; } else if (pw[3] > pw[b_]) b_ = 3;
  float mx = clamp((pw[a_] - pw[b_]) * 5. + .5, 0., 1.); vec3 tc[4]; tc[0] = vec3(.86, .9, .74); tc[1] = vec3(1.); tc[2] = vec3(.31, .3, .275) * kP[${KIND.concrete}].x; tc[3] = vec3(.115, .114, .112) * kP[${KIND.asphaltOld}].x;
  ki = kk[a_]; kPar = kP[ki]; vec2 ua = vec2(vW.x, -vW.z) / kz[a_]; vec4 ca = texture(tCol, vec3(ua, float(kk[a_]))); kD = texture(tNrm, vec3(ua, float(kk[a_]))); ca.rgb *= tc[a_];
#if K_BLEND > 1
  vec2 ub = vec2(vW.x, -vW.z) / kz[b_]; vec4 cb = texture(tCol, vec3(ub, float(kk[b_]))); cb.rgb *= tc[b_]; ca = mix(cb, ca, mx); kD = mix(texture(tNrm, vec3(ub, float(kk[b_]))), kD, mx);
#endif
  kc = ca; diffuseColor.rgb = kc.rgb;
#ifdef K_FINE
  float fn_ = smoothstep(22., 4., length(vViewPosition)); if (fn_ > 0.) { vec3 ly = vec3(ua * 5.3, float(kk[a_])); vec4 f_ = texture(tNrm, ly); float g_ = texture(tCol, ly).g / max(textureLod(tCol, ly, 7.).g, .02); kD.xy = clamp(kD.xy + (f_.xy - .5) * .7 * fn_, 0., 1.); diffuseColor.rgb *= mix(1., clamp(g_, .6, 1.5), .45 * fn_); }
#endif
}
#else
kPar = kP[ki]; vec3 lay = vec3(vUvK, vKind); vec4 kc = texture(tCol, lay); kD = texture(tNrm, lay); diffuseColor.rgb = kc.rgb * mix(vec3(1.), vTint * kPar.x, kc.a);
#ifdef K_FINE
float fn_ = smoothstep(18., 3., length(vViewPosition)); if (fn_ > 0.) { if (kPar.z < -.5) { vec3 ly = vec3(vUvK * 5.3, vKind); vec4 f_ = texture(tNrm, ly); float g_ = texture(tCol, ly).g / max(textureLod(tCol, ly, 7.).g, .02); kD.xy = clamp(kD.xy + (f_.xy - .5) * .7 * fn_, 0., 1.); diffuseColor.rgb *= mix(1., clamp(g_, .6, 1.5), .45 * fn_); } else { vec4 g_ = texture2D(uNoise, vUvK * 3.1); diffuseColor.rgb *= 1. + (g_.b + g_.a * .5 - .75) * .11 * fn_; kD.z = clamp(kD.z + (g_.g - .5) * .12 * fn_, .02, 1.); } }
#endif
#endif
kGlass = kPar.z > .5 ? smoothstep(.24, .1, kD.z) : 0.; kUp = 0.; kPuddle = 0.;
#ifndef FLAT_SHADED
kUp = smoothstep(.75, .95, (vec4(normalize(vNormal), 0.) * viewMatrix).y);
#endif
#ifndef K_BLEND
if (ki == ${KIND.grass}) diffuseColor.rgb *= vec3(.82, .86, .7);
#endif
float grd = step(kPar.z, -.5); diffuseColor.rgb *= mix(1., .74 + .52 * nz.r, .75 * grd) * mix(1., .94 + .12 * nz2.g, .8);                      // broad wear, so tiles never read as tiles
if (uWet > 0.) { float w_ = uWet * mix(.45, 1., kUp); diffuseColor.rgb *= mix(1., mix(.62, .42, grd), w_ * (1. - kGlass) * step(.3, kD.z)); kPuddle = uWet * kUp * grd * smoothstep(.47, .6, nz.r * .55 + nz2.r * .45 + (uWet - 1.) * .2); }`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = kD.z; if (uWet > 0.) { roughnessFactor = mix(roughnessFactor, max(roughnessFactor * .62, .4), uWet * (.35 + .65 * kUp) * (1. - kGlass)); roughnessFactor = mix(roughnessFactor, .035, kPuddle); }`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = kPar.y; if (kPar.z > .5) { metalnessFactor = max(metalnessFactor, .42) * kGlass; diffuseColor.rgb = mix(diffuseColor.rgb, max(diffuseColor.rgb, vec3(.34, .39, .4)) , kGlass * .55); }`)
      .replace('#include <normal_fragment_maps>', `{ vec2 nx_ = kD.xy * 2. - 1.; nx_ -= .0039; float am = 1. - .92 * kPuddle; if (uWet > .5 && kPuddle > .01) { nx_ += (texture2D(uNoise, vW.xz * .9 + uTime * vec2(.21, .17)).gb - .5) * .05 * kPuddle; am = 1.; nx_ *= mix(1., .35, kPuddle); } normal = kNormal(-vViewPosition, normal, vUvK, nx_, am); }`)
      .replace('#include <emissivemap_fragment>', `
if (ki == ${KIND.lamp}) totalEmissiveRadiance += vTint * mix(.12, 7., uLamp);
if (kGlass > .01 && uLamp > .02) { vec2 cell = floor(vUvK * kPar.zw + vec2(.0001)); float r_ = h21(cell + floor(vW.xz * .02) * 7.3 + vSeed * 91.7 + vKind * 13.1), r2_ = h21(cell * 1.7 + 4.1 + vSeed * 37.);
  if (ki == ${KIND.curtain}) { cell.x = floor(cell.x * .5); r_ = h21(cell + floor(vW.xz * .02) * 7.3); r_ *= step(.5, fract(cell.y * .5)); } float lit = step(1. - .46 * uLamp * uLamp * uHome, r_); vec3 lc = mix(vec3(1., .66, .34), vec3(.82, .94, 1.), step(.62, r2_)); totalEmissiveRadiance += lc * lit * kGlass * (.3 + .9 * r2_) * (.35 + .65 * uLamp) * (kc.r * 1.8 + .3) * .95; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (uWet > 0.) { float dry_ = uWet * grd * kUp * (1. - kPuddle); reflectedLight.indirectSpecular *= mix(1., .1, dry_); reflectedLight.indirectDiffuse *= mix(1., .8, dry_); reflectedLight.directSpecular *= mix(1., .5, dry_); if (uMirrorOn > 0.) reflectedLight.indirectSpecular *= mix(1., .3, kPuddle); }
if (uLamp > .02) reflectedLight.directDiffuse += diffuseColor.rgb * (1. - metalnessFactor) * lampLight(vW, normalize((vec4(normal, 0.) * viewMatrix).xyz)) * uLamp * uLamp * .62;`)
      .replace('#include <opaque_fragment>', `
#ifdef K_MIRROR
if (uMirrorOn > 0.) { vec2 suv = gl_FragCoord.xy / uRes; suv += (normalize((vec4(normal, 0.) * viewMatrix).xyz).xz) * .045; float fr = pow(1. - max(dot(normalize(vViewPosition), normal), 0.), 5.); float wm = max(kPuddle, uWet * grd * kUp * .17); vec3 mr = textureLod(uMirror, clamp(suv, .002, .998), mix(4.2, .5, kPuddle)).rgb; outgoingLight = mix(outgoingLight, mr, clamp(wm * (.12 + .88 * fr), 0., .94) * uMirrorOn); }
#endif
outgoingLight = haze(outgoingLight, vW);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'surface' + (mirror ? 'M' : '') + (blend ? 'B' + blend : '') + (wheel ? 'W' : ''); return m;
}

// ---- loading ------------------------------------------------------------------------------------
async function pixels(url, w, h) { const b = await (await fetch(url)).blob(), im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(im.width, im.height) : Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); return { d: x.getImageData(0, 0, im.width, im.height).data, w: im.width, h: im.height }; }
export { pixels };
export async function loadTiles(dir, aniso, tick = () => {}) {
  const names = ['colour', 'paint', 'nx', 'ny', 'rough'], im = await Promise.all(names.map((n) => pixels(`${dir}${n}.webp`).then((p) => { tick(); return p; }))), S = im[0].w / TILES.cols, n = LIST.length, A = new Uint8Array(S * S * n * 4), B = new Uint8Array(S * S * n * 4), W = im[0].w;
  for (let i = 0; i < n; i++) { const ox = (i % TILES.cols) * S, oy = Math.floor(i / TILES.cols) * S; for (let y = 0; y < S; y++) { let s = ((oy + S - 1 - y) * W + ox) * 4, d = (i * S * S + y * S) * 4; for (let x = 0; x < S; x++, s += 4, d += 4) { A[d] = im[0].d[s]; A[d + 1] = im[0].d[s + 1]; A[d + 2] = im[0].d[s + 2]; A[d + 3] = im[1].d[s]; B[d] = im[2].d[s]; B[d + 1] = im[3].d[s]; B[d + 2] = im[4].d[s]; B[d + 3] = 255; } } }
  const make = (d, srgb) => { const t = new THREE.DataArrayTexture(d, S, S, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  tex.tCol.value = make(A, true); tex.tNrm.value = make(B, false);
}
