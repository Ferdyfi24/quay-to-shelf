// The same surfaces, leaves and water for built-in graphics and phones: one light, one shadow lookup, sky light from a single
// blurred sample, reflections only on glass and wet ground. Looks alike from the driver's seat and costs about a third.
import * as THREE from '../vendor/three.js';
import { G, HAZE, LAMPS, rollIn } from './shared.js';

// Sun shadow with two taps instead of five turned ones, and no blending between the two distances.
export const SHADOW = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_SUN_LIGHT_SHADOWS > 0
#define SUN_LIGHT_CASCADES 2
uniform sampler2DShadow sunShadowMap[ NUM_SUN_LIGHT_SHADOWS ]; uniform mat4 sunShadowMatrix[ NUM_SUN_LIGHT_SHADOWS * 2 ]; uniform vec4 sunShadowCascade[ NUM_SUN_LIGHT_SHADOWS * 2 ]; varying vec4 vSunShadowWorldPosition; varying vec3 vSunShadowWorldNormal;
struct SunLightShadow { float shadowIntensity; float shadowBias; float shadowNormalBias; float shadowRadius; vec2 shadowMapSize; };
uniform SunLightShadow sunLightShadows[ NUM_SUN_LIGHT_SHADOWS ];
uniform sampler2DShadow uMove; uniform float uMoveOn;
float getSunShadow( sampler2DShadow m, SunLightShadow s, int k ) {
  float z = vSunShadowWorldPosition.w; if (z > sunShadowCascade[1].y) return 1.; vec4 p = vec4(vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * s.shadowNormalBias, 1.); vec2 t = vec2(.6, -.35) / s.shadowMapSize; vec3 c = (sunShadowMatrix[0] * p).xyz;
  if (sunShadowCascade[0].y > 0. && c.x > .003 && c.x < .497 && c.y > .006 && c.y < .994 && c.z < 1.) { c.z += s.shadowBias; float v = .5 * (texture(m, vec3(c.xy + t, c.z)) + texture(m, vec3(c.xy - t, c.z))); if (uMoveOn > .5) { vec3 d = vec3(c.x * 2., c.y, c.z), q = vec3(.0005, -.0003, 0.); v = min(v, .5 * (texture(uMove, d + q) + texture(uMove, d - q))); } return v; }
  c = (sunShadowMatrix[1] * p).xyz; c.z += s.shadowBias; if (c.z > 1. || c.x < 0. || c.x > 1. || c.y < 0. || c.y > 1.) return 1.; float v = .5 * (texture(m, vec3(c.xy + t, c.z)) + texture(m, vec3(c.xy - t, c.z))); return mix(v, 1., smoothstep(sunShadowCascade[1].z, sunShadowCascade[1].y, z));
}
#endif`;

const PARS = (n) => /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray tCol; uniform sampler2DArray tNrm; uniform sampler2D uNoise; uniform vec4 kP[${n}]; uniform float uWet, uLamp, uHome, uTime;
#ifdef K_BLEND
uniform sampler2D tPlan; uniform vec4 uPlanBox;
#endif
varying vec2 vUvK; flat varying float vKind; varying vec3 vTint; varying vec3 vW; varying vec3 vNW; flat varying float vSeed;
${HAZE}
${LAMPS}
vec4 kPar; vec4 kD; float kGlass; float kPuddle; float kUp;
float h21(vec2 p){ vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
#ifdef K_BUMP
vec3 kBump(vec3 pos, vec3 n, vec2 uv, vec2 xy){ vec3 q0 = dFdx(pos), q1 = dFdy(pos); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, n), b = cross(n, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); return normalize((T * xy.x + B * xy.y) * (d == 0. ? 0. : inversesqrt(d)) + n * sqrt(max(.05, 1. - dot(xy, xy)))); }
#endif`;

export function liteSurface({ side = THREE.FrontSide, double = false, blend = false, wheel = false, ...o }, { KIND, P, tex, plan }) {
  const m = new THREE.MeshLambertMaterial({ side: double ? THREE.DoubleSide : side, ...o }); m.defines = { ...(blend ? { K_BLEND: 1 } : {}), ...(wheel ? { K_WHEEL: '' } : {}), ...(G.bump ? { K_BUMP: '' } : {}) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, tex, plan, { kP: { value: P } });
    s.vertexShader = rollIn(s.vertexShader).replace('#include <common>', `#include <common>
attribute vec4 tint; varying vec2 vUvK; flat varying float vKind; varying vec3 vTint; varying vec3 vW; varying vec3 vNW; flat varying float vSeed;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
float k_ = floor(tint.a * 255. + .5), pf_ = step(63.5, k_); vKind = k_ - pf_ * 64.; vTint = pow(tint.rgb, vec3(2.2)); vUvK = uv; vSeed = 0.;
#ifdef USE_INSTANCING_COLOR
vTint = mix(vTint, vTint * instanceColor, pf_);
#endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 w_ = vec4(transformed, 1.); vec3 n_ = objectNormal;
#ifdef USE_INSTANCING
w_ = instanceMatrix * w_; n_ = mat3(instanceMatrix) * n_; vSeed = fract(dot(instanceMatrix[3].xz, vec2(.137, .311)));
#endif
vW = (modelMatrix * w_).xyz; vNW = mat3(modelMatrix) * n_;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>${PARS(P.length)}`).replace('#include <shadowmap_pars_fragment>', SHADOW)
      .replace('#include <map_fragment>', `
int ki = int(vKind + .5); vec4 nz = texture2D(uNoise, vW.xz * .011);
#ifdef K_BLEND
vec4 kc; { vec4 nz2 = texture2D(uNoise, vW.xz * .083); vec2 gq = (vW.xz + (nz2.rg - .5) * 10. - uPlanBox.xy) / uPlanBox.zw; vec4 pw = texture2D(tPlan, gq) + (vec4(nz2.b, nz.g, nz2.r, nz.b) - .5) * .34;
  ki = ${KIND.grass}; float best = pw.x, kz = 3.4; vec3 tc = vec3(.86, .9, .74); if (pw.y > best) { best = pw.y; ki = ${KIND.ground}; kz = 4.5; tc = vec3(1.); } if (pw.z > best) { best = pw.z; ki = ${KIND.concrete}; kz = 5.; tc = vec3(.31, .3, .275) * kP[${KIND.concrete}].x; } if (pw.w > best) { ki = ${KIND.asphaltOld}; kz = 6.; tc = vec3(.115, .114, .112) * kP[${KIND.asphaltOld}].x; }
  kPar = kP[ki]; vec2 ua = vec2(vW.x, -vW.z) / 4.8; kc = texture(tCol, vec3(ua, float(ki))); kD = texture(tNrm, vec3(ua, float(ki))); diffuseColor.rgb = kc.rgb * tc; }
#else
kPar = kP[ki]; vec3 lay = vec3(vUvK, vKind); vec4 kc = texture(tCol, lay); kD = texture(tNrm, lay); diffuseColor.rgb = kc.rgb * mix(vec3(1.), vTint * kPar.x, kc.a);
#endif
#ifndef K_BUMP
diffuseColor.rgb *= 1. + (kD.x - kD.y) * .5;                                                                       // relief from the same picture, as shade
#endif
kGlass = kPar.z > .5 ? smoothstep(.24, .1, kD.z) : 0.; kUp = smoothstep(.75, .95, vNW.y); kPuddle = 0.; float grd = step(kPar.z, -.5);
#ifndef K_BLEND
if (ki == ${KIND.grass}) diffuseColor.rgb *= vec3(.82, .86, .7);
#endif
diffuseColor.rgb *= mix(1., .74 + .52 * nz.r, .75 * grd);
if (kGlass > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .5, kGlass);
if (uWet > 0.) { float w_ = uWet * mix(.45, 1., kUp); diffuseColor.rgb *= mix(1., mix(.62, .42, grd), w_ * (1. - kGlass) * step(.3, kD.z)); kPuddle = uWet * kUp * grd * smoothstep(.47, .6, nz.r * .55 + nz.g * .45 + (uWet - 1.) * .2); }`)
      .replace('#include <color_fragment>', '').replace('#include <normal_fragment_maps>', '#ifdef K_BUMP\nnormal = kBump(-vViewPosition, normal, vUvK, (kD.xy * 2. - 1.0039) * (1. - .92 * kPuddle));\n#endif')
      .replace('#include <emissivemap_fragment>', `
if (ki == ${KIND.lamp}) totalEmissiveRadiance += vTint * mix(.12, 7., uLamp);
if (kGlass > .01 && uLamp > .02) { vec2 cell = floor(vUvK * kPar.zw + vec2(.0001)); float r_ = h21(cell + floor(vW.xz * .02) * 7.3 + vSeed * 91.7 + vKind * 13.1), r2_ = h21(cell * 1.7 + 4.1 + vSeed * 37.);
  if (ki == ${KIND.curtain}) { cell.x = floor(cell.x * .5); r_ = h21(cell + floor(vW.xz * .02) * 7.3); r_ *= step(.5, fract(cell.y * .5)); } float lit = step(1. - .46 * uLamp * uLamp * uHome, r_); vec3 lc = mix(vec3(1., .66, .34), vec3(.82, .94, 1.), step(.62, r2_)); totalEmissiveRadiance += lc * lit * kGlass * (.3 + .9 * r2_) * (.35 + .65 * uLamp) * (kc.r * 1.8 + .3) * .95; }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
if (uLamp > .02) reflectedLight.directDiffuse += diffuseColor.rgb * lampLight(vW, vNW) * uLamp * uLamp * .62;`)
      .replace('#include <opaque_fragment>', `
{ float sh_ = kGlass + (1. - kGlass) * kPar.y * .5; if (sh_ > .02 || (uWet > .02 && grd * kUp > .3)) { vec3 v_ = normalize(vViewPosition); float f_ = pow(1. - max(dot(v_, normal), 0.), 5.), wg = uWet * grd * kUp; vec3 rr = getIBLRadiance(v_, normal, kGlass > .02 ? .12 : mix(.5, .06, kPuddle)); outgoingLight = mix(outgoingLight, rr, clamp(sh_ * (.34 + .66 * f_) + wg * (.05 + .95 * f_) * mix(.35, .95, kPuddle), 0., .95)); } }
outgoingLight = haze(outgoingLight, vW);
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'lite' + (blend ? 'B' : '') + (wheel ? 'W' : '') + (G.bump ? 'N' : ''); return m;
}

// Water: two moving layers of ripples, the sky in it, the sun on it.
export function liteWater({ color, deep, chop, scale, inland }, waves) {
  const m = new THREE.MeshLambertMaterial({ color }), u = { tWave: { value: waves }, uDeep: { value: new THREE.Color(deep) }, uChop: { value: chop }, uScl: { value: scale }, uIn: { value: inland } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D tWave, uNoise; uniform float uTime, uChop, uScl, uWet, uIn; uniform vec3 uDeep; float kR;${HAZE}`).replace('#include <shadowmap_pars_fragment>', SHADOW)
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vW.xz / uScl; float t = uTime, d = length(vViewPosition); vec2 g = (texture2D(tWave, p * .021 + t * vec2(.011, .006)).xy - .5) * 1.6 + (texture2D(tWave, p.yx * .063 + t * vec2(-.017, .021)).yx - .5) * 1.5; float inl = uIn * smoothstep(-640., -560., vW.z); g *= uChop * (.11 + .09 * uWet) * (1. - .5 * inl) / (1. + d * .0022 / uScl);
normal = normalize((viewMatrix * vec4(-g.x, 1., -g.y, 0.)).xyz); diffuseColor.rgb = mix(mix(uDeep, vec3(.019, .021, .009), inl), mix(diffuseColor.rgb, vec3(.066, .064, .027), inl), .35 + .65 * texture2D(uNoise, p * .004).r); kR = mix(.09, .3, smoothstep(60., 900., d / uScl)); }`)
      .replace('#include <opaque_fragment>', `{ vec3 v_ = normalize(vViewPosition); float f_ = .02 + .98 * pow(1. - max(dot(v_, normal), 0.), 5.); vec3 sv = normalize((viewMatrix * vec4(uSunDir, 0.)).xyz); float sp = pow(max(dot(normal, normalize(v_ + sv)), 0.), 420.); outgoingLight = mix(outgoingLight, getIBLRadiance(v_, normal, kR), f_ * (1. - kR * .6)) + uSunCol * sp * 2.4 * (f_ + .1); }
outgoingLight = haze(outgoingLight, vW);\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'liteWater'; return m;
}
