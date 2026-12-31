// Harbour water: murky body colour, sky and sun from the real lighting, ripples that die out with distance, foam at walls.
import * as THREE from '../vendor/three.js';
import { G, HAZE } from './shared.js';
import { liteWater } from './lite.js';

let waves = null;
export async function loadWaves() { if (waves) return waves; const im = await createImageBitmap(await (await fetch('assets/waves.png')).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const t = waves = new THREE.Texture(im); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; }
export function water({ color = '#23413c', deep = '#122a2b', chop = 1, scale = 1, inland = 0 } = {}) { // inland 1: canals and lakes south of the basins are browner and calmer than the harbour
  if (G.lite) return liteWater({ color, deep, chop, scale, inland }, waves);
  const m = new THREE.MeshStandardMaterial({ color, roughness: .09, metalness: 0, envMapIntensity: 1 }); const u = { tWave: { value: waves }, uDeep: { value: new THREE.Color(deep) }, uChop: { value: chop }, uScl: { value: scale }, uIn: { value: inland } }; m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, G, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform sampler2D tWave, uMirror, uNoise; uniform float uTime, uChop, uScl, uMirrorOn, uWet, uIn; uniform vec2 uRes; uniform vec3 uDeep; float kFr;${HAZE}`)
      .replace('#include <normal_fragment_maps>', `{ vec2 p = vW.xz / uScl; float t = uTime; vec3 a = texture2D(tWave, p * .021 + t * vec2(.011, .006)).xyz, b = texture2D(tWave, p.yx * .057 + t * vec2(-.017, .021)).xyz, c = texture2D(tWave, p * .19 + t * vec2(.05, -.037)).xyz; float d = length(vViewPosition); vec2 g = (a.xy - .5) * 1.5 + (b.yx - .5) * 1.15 + (c.xy - .5) * .75 * exp(-d * .012 / uScl); float inl = uIn * smoothstep(-640., -560., vW.z + .5 * abs(vW.x - 60.) * step(vW.x, 60.) * .1); g *= uChop * (.11 + .09 * uWet) * (1. - .5 * inl) / (1. + d * .0022 / uScl);
if (uWet > .3) g += (texture2D(uNoise, p * 1.3 + floor(t * 9.) * .37).ba - .5) * .06 * exp(-d * .03);
normal = normalize((viewMatrix * vec4(-g.x, 1., -g.y, 0.)).xyz); kFr = pow(1. - max(dot(normal, normalize(vViewPosition)), 0.), 5.); diffuseColor.rgb = mix(mix(uDeep, vec3(.019, .021, .009), inl), mix(diffuseColor.rgb, vec3(.066, .064, .027), inl), .35 + .65 * texture2D(uNoise, p * .004).r); roughnessFactor = mix(.07, .3, smoothstep(60., 900., d / uScl)); }`)
      .replace('#include <opaque_fragment>', `if (uMirrorOn > 0.) { vec2 suv = gl_FragCoord.xy / uRes + (normal.xy - (viewMatrix * vec4(0., 1., 0., 0.)).xy) * vec2(.35, .5); vec3 mr = textureLod(uMirror, clamp(suv, .002, .998), .8).rgb; outgoingLight = mix(outgoingLight, mr, clamp(.03 + .97 * kFr, 0., 1.) * uMirrorOn * .92); }
outgoingLight = haze(outgoingLight, vW);\n#include <opaque_fragment>`);
  }; m.customProgramCacheKey = () => 'water'; return m;
}
