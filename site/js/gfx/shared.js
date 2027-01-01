// Values every shader shares: time, haze, wetness, lamps. One object, so changing the weather is one assignment.
import * as THREE from '../vendor/three.js';

export const G = {
  bump: false,                                                                                                            // Max HD on a built-in chip: the cheaper materials, but corrugated steel still catches the light
  lite: false,                                                                                                            // built-in graphics and phones: cheaper materials, chosen before anything is built
  uTime: { value: 0 }, uWet: { value: 0 }, uRain: { value: 0 }, uLamp: { value: 0 }, uHome: { value: 1 }, uHour: { value: 9 }, uHaze: { value: new THREE.Vector3(.0011, .0045, 1) },       // density, thinning with height, strength
  uRing: { value: null }, uSunAz: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uNoise: { value: null }, uMirror: { value: null }, uMirrorOn: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
  uHead: { value: new THREE.Vector4() }, uHeadDir: { value: new THREE.Vector3(1, 0, 0) },                                   // the player's headlights: position and strength, direction
  uMove: { value: null }, uMoveOn: { value: 0 },                                                                          // the shadows of what moves
  uLeaf: { value: new THREE.Vector2(3, 5.5) },                                                                            // leaves closer than this to the eye are left out, so that they do not hide a truck
  uLampMap: { value: null }, uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) },                                      // street light seen from above: where it falls, in world metres
};

// Everything that throws a shadow and never moves. Built-in chips draw it into a map that is kept, and only what moves is drawn again for every picture.
export const STILL = new Set(); STILL.stir = 0;
export function still(o) { STILL.add(o); o.traverse((q) => q.layers.enable(1)); return o; }

// Where the picture is taken from, and how much the lens narrows the view: 1 for the usual one, less for a long lens.
export const EYE = { x: 0, y: 0, z: 0, k: 1 };

// Seamless noise in four channels: broad, medium, fine, very fine.
export function noiseTexture(n = 256) {
  const d = new Uint8Array(n * n * 4), h = (x, y, s) => { let a = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); a = Math.imul(a ^ (a >>> 13), 1103515245); return ((a ^ (a >>> 16)) >>> 0) / 4294967296; };
  const oct = (u, v, c, s) => { const x = u * c, y = v * c, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, f = a * a * (3 - 2 * a), g = b * b * (3 - 2 * b), H = (p, q) => h((p + c) % c, (q + c) % c, s); return (H(i, j) * (1 - f) + H(i + 1, j) * f) * (1 - g) + (H(i, j + 1) * (1 - f) + H(i + 1, j + 1) * f) * g; };
  const fb = (u, v, c, s, k) => { let a = 0, w = .5, t = 0; for (let i = 0; i < k; i++) { a += oct(u, v, c << i, s + i) * w; t += w; w *= .5; } return a / t; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, o = (y * n + x) * 4; d[o] = fb(u, v, 4, 1, 4) * 255; d[o + 1] = fb(u, v, 9, 11, 4) * 255; d[o + 2] = fb(u, v, 24, 21, 3) * 255; d[o + 3] = h(x, y, 31) * 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// Street lamps light everything near them. Their light is painted once into a map seen from above, so a thousand lamps cost one lookup.
export const LAMPS = /* glsl */`
uniform sampler2D uLampMap; uniform vec4 uLampBox; uniform vec4 uHead; uniform vec3 uHeadDir;
vec3 beam(vec3 w, vec3 nW){ if (uHead.w < .01) return vec3(0.); vec3 d = w - uHead.xyz; float l = length(d); d /= max(l, .2); vec3 q = normalize(vec3(d.x, (d.y + .02) * 1.9, d.z)); float c = dot(q, uHeadDir); return vec3(1., .95, .83) * uHead.w * smoothstep(.86, .985, c) * smoothstep(1., 4., l) * (.3 + .7 * max(dot(nW, -d), 0.) * 2.2) * 420. / (90. + l * l); }
vec3 lampLight(vec3 w, vec3 nW){ vec4 m = texture2D(uLampMap, (w.xz - uLampBox.xy) / uLampBox.zw); vec3 c = m.rgb * m.rgb; float top = mix(13., 46., smoothstep(-605., -625., w.z)); return c * (max(nW.y, 0.) * .75 + .3) * smoothstep(top, top * .24, w.y) + beam(w, nW); }`;
export function lampMap(lamps, box, px = 1.5) {
  const W = Math.min(2048, Math.ceil(box[2] / px)), H = Math.min(2048, Math.ceil(box[3] / px)), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), sx = W / box[2], sy = H / box[3]; x.fillStyle = '#000'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'lighter';
  for (const [a, b, r = 17, col = '255,176,92', k = .9] of lamps) { const u = (a - box[0]) * sx, v = (b - box[1]) * sy, g = x.createRadialGradient(u, v, 0, u, v, r * sx); g.addColorStop(0, `rgba(${col},${k})`); g.addColorStop(.35, `rgba(${col},${k * .62})`); g.addColorStop(.7, `rgba(${col},${k * .2})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(u - r * sx, v - r * sy, 2 * r * sx, 2 * r * sy); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; G.uLampMap.value?.dispose?.(); G.uLampMap.value = t; G.uLampBox.value.set(...box); return t;
}

// Wheels turn on the graphics card: each corner knows the axle it belongs to, each machine how far it has rolled and where its front wheels point.
export const WHEELS = /* glsl */`
#ifdef K_WHEEL
attribute vec4 wheelAt; attribute vec2 rolled;
vec3 wheelTurn(vec3 p, vec3 c){ float r = abs(wheelAt.w); if (r < .001) return p; p -= c; float a = -rolled.x / r, k = cos(a), s = sin(a); p.xy = vec2(k * p.x - s * p.y, s * p.x + k * p.y); if (wheelAt.w < 0.) { k = cos(rolled.y); s = sin(rolled.y); p.xz = vec2(k * p.x + s * p.z, k * p.z - s * p.x); } return p + c; }
#endif`;
export const rollIn = (v) => v.replace('#include <common>', '#include <common>' + WHEELS).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n#ifdef K_WHEEL\nobjectNormal = wheelTurn(objectNormal, vec3(0.));\n#endif').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef K_WHEEL\ntransformed = wheelTurn(transformed, wheelAt.xyz);\n#endif');

// Far things fade into the exact colour of the sky behind them, brighter towards the sun.
export const HAZE = /* glsl */`
uniform sampler2D uRing; uniform vec3 uHaze; uniform float uSunAz; uniform vec3 uSunDir; uniform vec3 uSunCol;
vec3 ringAt(vec3 d){ return texture2D(uRing, vec2(fract(.5 + (atan(d.z, d.x) - uSunAz) / 6.2831853), .5)).rgb; }
vec3 haze(vec3 c, vec3 w){
  vec3 v = w - cameraPosition; float d = length(v); v /= max(d, .001);
  float h0 = max(cameraPosition.y, 0.), k = uHaze.y, t = v.y * k, opt = uHaze.x * exp(-h0 * k) * (abs(t * d) < .001 ? d : (1. - exp(-t * d)) / t);
  float f = (1. - exp(-opt * (.35 + .65 * smoothstep(0., 420., d)))) * uHaze.z; vec3 r = ringAt(v); float s = pow(max(dot(v, uSunDir), 0.), 8.);
  return mix(c, r + uSunCol * s * .05, clamp(f, 0., 1.));
}`;
