// Rain that stays around the camera: every streak wraps inside a box, so it costs one draw call and no work per frame.
import * as THREE from '../vendor/three.js';
import { G } from './shared.js';
export class Rain {
  constructor(n = 2600) {
    const p = new Float32Array(n * 2 * 4); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; for (let k = 0; k < 2; k++) p.set([...a, k], (i * 2 + k) * 4); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3)); g.setAttribute('seed', new THREE.BufferAttribute(p, 4));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime, uLamp: G.uLamp, uRain: G.uRain }, vertexShader: 'attribute vec4 seed; uniform float uTime, uRain; varying float a; void main(){ vec3 B = vec3(34., 18., 34.), c = cameraPosition; float v = 13. + seed.x * 5.; vec3 p = vec3(seed.x * B.x + uTime * 1.6, seed.y * B.y - uTime * v, seed.z * B.z); p = mod(p - c, B) - B * .5 + c; p += vec3(-.05, .55, 0.) * seed.w; vec4 q = viewMatrix * vec4(p, 1.); a = smoothstep(17., 4., -q.z) * smoothstep(.4, 1.6, -q.z) * (1. - seed.w * .8) * smoothstep(0., .12, uRain * 1.12 - seed.x); gl_Position = projectionMatrix * q; }', fragmentShader: 'varying float a; uniform float uLamp; void main(){ gl_FragColor = vec4(vec3(.62, .67, .7) * mix(1., .55, uLamp), a * .34); }' }); this.o = new THREE.LineSegments(g, m); this.o.frustumCulled = false; this.o.renderOrder = 70; this.o.visible = false;
  }
}
