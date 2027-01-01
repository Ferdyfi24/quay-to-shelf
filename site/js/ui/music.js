// The music of the port, played by its own machines. A truck engine runs the bass, a container that is set down is the big drum, twist
// locks and air brakes keep the beat, a reversing beeper plays the arpeggio, the hoist motor of a crane has the tune, ships and cars blow
// the chords. Nothing is recorded: every bar is put together a moment before it is heard, a little different each time round.
import { deck } from './sound.js';
import { raw, RATE } from './hear.js';
import { Rng, hash } from '../sim/rng.js';

const TAU = 6.28318530718, semi = (n) => 2 ** (n / 12), D1 = 36.708, clamp = (x, a, b) => Math.max(a, Math.min(b, x));
// ---- the drum kit: struck steel, air and relays, worked out once ------------------------------------------------------------------
const dice = (s) => () => { s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 2147483648 - 1; };
const hit = (sec, f, seed = 1, peak = .95) => { const n = Math.round(sec * RATE), d = new Float32Array(n), z = dice(seed), s = { lo: 0, hi: 0, x: 0 }; let m = 0; for (let i = 0; i < n; i++) { const t = i / RATE, w = z(); s.hi = .78 * (s.hi + w - s.x); s.x = w; s.lo += (w - s.lo) * .08; d[i] = f(t, s, w) * Math.min(1, (n - i) / 200); m = Math.max(m, Math.abs(d[i])); } for (let i = 0; i < n; i++) d[i] *= peak / (m || 1); return d; };
const ring = (L, t) => { let a = 0; for (const [f, k, v] of L) a += v * Math.sin(TAU * f * t) * Math.exp(-k * t); return a; };
export const KIT = {
  box: () => hit(.55, (t, s) => 1 * Math.sin(TAU * (47 * t + 4.6 * (1 - Math.exp(-24 * t)))) * Math.exp(-9.5 * t) + ring([[181, 15, .42], [309, 21, .3], [441, 27, .22], [668, 36, .15], [1130, 60, .1]], t) + s.lo * 4.2 * Math.exp(-46 * t), 2),     // a container lands on a chassis
  lock: () => hit(.5, (t, s, w) => ring([[742, 15, .5], [1187, 19, .4], [1871, 25, .28], [2633, 32, .2], [3409, 44, .14]], t) * (1 - Math.exp(-1400 * t)) + w * .5 * Math.exp(-120 * t) + s.lo * 1.6 * Math.exp(-30 * t), 3),                     // a twist lock snaps shut
  air: () => hit(.3, (t, s) => s.hi * (1 - Math.exp(-420 * t)) * Math.exp(-17 * t), 4), sigh: () => hit(.9, (t, s) => s.hi * (1 - Math.exp(-60 * t)) * Math.exp(-4.6 * t), 5),                                                                     // brakes let go
  tick: () => hit(.05, (t, s, w) => ring([[2120, 130, .6], [3350, 170, .5]], t) + w * .35 * Math.exp(-500 * t), 6), tock: () => hit(.05, (t, s, w) => ring([[1580, 130, .6], [2480, 170, .5]], t) + w * .3 * Math.exp(-500 * t), 7),            // the indicator of a truck
  roll: () => hit(.09, (t, s, w) => (s.hi * .5 + w * .2) * Math.exp(-60 * t) + ring([[930, 70, .25]], t), 8),                                                                                                                                         // a roller conveyor
  bell: () => hit(2.2, (t) => ring([[587.33, 1.9, .3], [1174.66, 2.4, .5], [1399, 4, .2], [2349, 5, .22], [3530, 8, .12]], t) * (1 - Math.exp(-800 * t)), 10), // D6, like the crossing bell
};
// ---- what is played where ----------------------------------------------------------------------------------------------------------
// chords as steps above D and their kind; one letter is a sixteenth. Every place has the same tune in it somewhere.
const min = [0, 3, 7], maj = [0, 4, 7], TUNE = [[[0, 0, 3], [3, 3, 3], [6, 5, 2], [8, 7, 7]], [[0, 10, 3], [3, 7, 3], [6, 5, 4], [10, 3, 2], [12, 5, 4]], [[0, 0, 3], [3, 3, 3], [6, 5, 2], [8, 12, 7]], [[0, 10, 4], [4, 7, 4], [8, 5, 7]]];
export const PLACES = {
  menu: { bpm: 78, len: 2, prog: [[0, min], [8, maj], [3, maj], [10, maj]], box: 'x.........x.....', lock: '............x...', tick: 'x...x...x...x...', bass: 'x.....x...x.....', horn: 1, lead: .8, beep: '..x...x....x..x.', stab: '', level: 1 },
  way: { bpm: 72, len: 2, prog: [[0, min], [8, maj], [5, min], [10, maj]], box: 'x...............', lock: '', tick: '', bass: '', horn: 1, lead: .7, beep: '....x.....x.....', stab: '', level: .8 },
  crane: { bpm: 88, len: 1, prog: [[0, min], [3, maj], [5, maj], [8, maj]], box: 'x.......x.x.....', lock: '....x.......x..x', tick: 'x.x.x.x.x.x.x.x.', bass: 'x..x....x..x..x.', horn: .7, lead: 1, beep: '', stab: '..........x.....', level: 1 },
  fork: { bpm: 98, len: 1, swing: .16, prog: [[5, min], [10, maj], [0, min], [0, min]], box: 'x..x....x..x....', lock: '....x.......x...', roll: 'x.xxx.xxx.xxx.xx', bass: 'x..x.xx...x.x.x.', horn: .3, lead: .6, beep: 'x..x..x...x.x...', stab: '', level: .95 },
  drive: { bpm: 112, len: 2, prog: [[0, min], [10, maj], [8, maj], [10, maj]], box: 'x...x...x...x...', lock: '....x.......x...', air: '..x...x...x...x.', tick: 'x...x...x...x...', bass: 'x.xxx.xxx.xxx.xx', low: .6, horn: .35, lead: .8, beep: '', stab: '..x..x....x..x..', level: .85 },
  race: { bpm: 132, len: 1, prog: [[0, min], [3, maj], [10, maj], [5, maj]], box: 'x...x...x...x...', lock: '....x.......x..x', air: '..x...x...x...x.', roll: 'x.xxx.xxx.xxx.xx', bass: 'x.xxx.xxx.xxx.xx', low: .8, horn: .3, lead: 1, beep: 'x..x..x.x..x..x.', stab: '..x..x....x..x..', level: .8 },
  control: { bpm: 92, len: 2, prog: [[0, min], [5, min], [8, maj], [7, min]], box: 'x.........x.....', lock: '........x.......', tick: '..x...x...x...xx', bass: 'x.....x.x.......', horn: .6, lead: .5, beep: 'x.....x.....x...', stab: '', level: .85 },
  tower: { bpm: 104, len: 2, prog: [[0, min], [3, maj], [8, maj], [10, maj]], box: 'x.......x.......', lock: '....x.......x...', tick: 'x.xxx.xxx.xxx.xx', air: '..............x.', bass: 'x..x..x.x..x..x.', horn: .5, lead: .6, beep: '..x..x....x..x..', stab: '', level: .9 },
};
const LAYERS = { drum: .5, hat: .62, bass: .33, pad: .42, lead: .27, arp: .24, stab: .2 };

// One arrangement. It fades in when a place begins and out when you leave; the next one starts in its own time.
class Band {
  constructor(ac, out, hall, name, seed) {
    Object.assign(this, { ac, name, P: PLACES[name] || PLACES.menu, n: 0, r: new Rng(hash(name + seed)) }); const g = this.g = ac.createGain(); g.gain.value = 0; g.connect(out); this.bus = {}; for (const k in LAYERS) { const b = ac.createGain(); b.gain.value = 0; b.connect(g); this.bus[k] = b; if (hall && k !== 'bass' && k !== 'hat') { const s = ac.createGain(); s.gain.value = { drum: .1, pad: .3, lead: .45, arp: .4, stab: .35 }[k]; b.connect(s).connect(hall); } }
    this.beat = 60 / this.P.bpm / 4; this.next = ac.currentTime + .08; g.gain.setTargetAtTime(this.P.level, ac.currentTime, .5); this.heat(.4, .05);
  }
  get bar() { return this.beat * 16; }
  // how busy it is around you, 0 to 1: more of the band joins in
  heat(h, sec = .9) { const t = this.ac.currentTime, on = (a, b) => clamp((h - a) / (b - a), 0, 1), K = { drum: .3 + .7 * on(.15, .55), hat: .25 + .75 * on(.3, .8), bass: .4 + .6 * on(.05, .45), pad: 1 - .35 * on(.5, 1), lead: .55 + .45 * on(.2, .6), arp: .5 + .5 * on(.1, .7), stab: on(.45, .85) }; for (const k in LAYERS) this.bus[k].gain.setTargetAtTime(LAYERS[k] * K[k], t, sec); }
  note(buf, t, v, rate, bus, pan = 0) { const a = this.ac, s = a.createBufferSource(), g = a.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = v; let e = g; if (pan && a.createStereoPanner) { e = a.createStereoPanner(); e.pan.value = pan; g.connect(e); } s.connect(g); e.connect(this.bus[bus]); s.start(t); }
  // writes the next bar
  write(K) {
    const { P, r, n, beat: q, ac } = this, t0 = this.next, [root, kind] = P.prog[Math.floor(n / P.len) % P.prog.length], lap = n % 32, part = lap < 4 ? 0 : lap < 12 ? 1 : lap < 20 ? 2 : lap < 24 ? 3 : 2, at = (i) => t0 + (i + (P.swing && i % 2 ? P.swing : 0)) * q, each = (p, f) => { for (let i = 0; i < 16; i++) if (p?.[i] === 'x') f(i, at(i)); }, soft = part === 3, last = n % 4 === 3;
    each(P.box, (i, t) => { if (soft && i) return; this.note(K.box, t, i ? .82 : 1, r.range(.985, 1.015), 'drum'); }); each(P.lock, (i, t) => { if (part && !soft) this.note(K.lock, t, i % 4 ? .28 : .5, r.range(.97, 1.03), 'drum', .15); }); if (last && part && !soft) for (const i of r.pick([[13, 14, 15], [10, 13], [14, 15]])) this.note(K.lock, at(i), r.range(.16, .3), r.range(1.12, 1.5), 'drum', -.3);
    each(P.air, (i, t) => this.note(K.air, t, r.range(.3, .5), r.range(.94, 1.1), 'hat', -.2)); each(P.tick, (i, t) => this.note(i % 8 ? K.tock : K.tick, t, i % 4 ? .22 : .42, 1, 'hat', .25)); each(P.roll, (i, t) => this.note(K.roll, t, i % 4 ? r.range(.14, .3) : .42, r.range(.9, 1.15), 'hat', -.3)); if (lap % 8 === 7) this.note(K.sigh, at(14), .5, 1, 'hat', .3);
    // the bass: a diesel, one pulse of its cylinders for every wave of the note, and a plain tone under it for small speakers
    each(P.bass, (i, t) => { const up = i % 8 === 6 && r.chance(.4) ? 12 : i === 14 && last ? kind[2] : 0, k = root > 7 ? root - 12 : root, f = D1 * semi(k + up), L = q * (P.bass[(i + 1) % 16] === 'x' ? .95 : 1.7), s = ac.createBufferSource(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(), v = (i % 4 ? .62 : .95) * (P.low || 1); s.buffer = K.diesel; s.loop = true; s.playbackRate.value = f / 48; o.type = 'triangle'; o.frequency.value = f * 2; og.gain.value = .55; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .008); g.gain.setTargetAtTime(v * .55, t + .02, .07); g.gain.setTargetAtTime(0, t + L, .022); s.connect(g); o.connect(og).connect(g); g.connect(this.low(1250)); s.start(t); o.start(t); s.stop(t + L + .2); o.stop(t + L + .2); });
    // the chords: ships far out
    if (P.horn && n % P.len === 0) { const L = this.bar * P.len, f = ac.createBiquadFilter(), g = ac.createGain(), v = .2 * P.horn * (part === 3 ? 1.3 : 1); f.type = 'lowpass'; f.Q.value = .6; f.frequency.setValueAtTime(260, t0); f.frequency.linearRampToValueAtTime(1150, t0 + L * .45); f.frequency.linearRampToValueAtTime(420, t0 + L); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + Math.min(.9, L * .3)); g.gain.setValueAtTime(v, t0 + L - .5); g.gain.linearRampToValueAtTime(0, t0 + L + .5); f.connect(g).connect(this.bus.pad); const k = root > 7 ? root - 12 : root; for (const [x, a] of [[k + 12, 1], [k + 12 + kind[2], .7], [k + 24, .6], [k + 24 + kind[1], .55], [k + 24 + kind[2], .4]]) for (const d of [-.06, .07]) { const o = ac.createOscillator(), og = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = D1 * 2 * semi(x + d - 12); og.gain.value = a * .5; o.connect(og).connect(f); o.start(t0); o.stop(t0 + L + .6); } }
    // the beeper of something that is reversing
    each(P.beep, (i, t) => { const T = [0, kind[2], 12, 12 + kind[1], 12 + kind[2], 24], x = T[(i * 3 + n * 2 + (r.chance(.25) ? 1 : 0)) % T.length]; this.beep(t, D1 * 8 * semi(root + x - (root > 5 ? 12 : 0)), r.range(.35, .6), Math.sin(i + n) * .5); });
    each(P.stab, (i, t) => { if (part !== 2) return; for (const x of [kind[1], kind[2]]) this.horn(t, D1 * 8 * semi(root + x - (root > 5 ? 12 : 0)), q * 1.5); });
    // the tune, on the hoist motor: it glides, because a motor cannot jump
    if (P.lead && part === 2) { const L = TUNE[n % 4], s = ac.createBufferSource(), g = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(), f = this.low(1700, 'lead'); s.buffer = K.elec; s.loop = true; o.type = 'triangle'; og.gain.value = .55; g.gain.setValueAtTime(0, t0); let first = true; for (const [i, x, len] of L) { const t = at(i), hz = D1 * 8 * semi(x), e = t + len * q; if (first) { s.playbackRate.setValueAtTime(hz / 186 * .94, t0); o.frequency.setValueAtTime(hz * .94, t0); first = false; } s.playbackRate.setTargetAtTime(hz / 186, t, .028); o.frequency.setTargetAtTime(hz, t, .028); g.gain.setTargetAtTime(P.lead, t, .018); g.gain.setTargetAtTime(P.lead * .5, t + .09, .2); g.gain.setTargetAtTime(0, e - .03, .03); } s.connect(g); o.connect(og).connect(g); g.connect(f); s.start(t0); o.start(t0); s.stop(t0 + this.bar + .3); o.stop(t0 + this.bar + .3); }
    if (P.lead && part === 3 && n % 2 === 0) this.note(K.bell, t0 + q * 8, .3, semi(root > 7 ? root - 12 : root), 'arp', .4); this.n++; this.next += this.bar;
  }
  low(hz, bus = 'bass') { const k = 'f' + bus; if (this[k]) return this[k]; const f = this[k] = this.ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = hz; f.Q.value = .7; f.connect(this.bus[bus]); return f; }
  beep(t, hz, v, pan) { const a = this.ac, g = a.createGain(), p = a.createStereoPanner?.(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .003); g.gain.setValueAtTime(v, t + .07); g.gain.setTargetAtTime(0, t + .07, .03); for (const [m, x] of [[1, 1], [3, .16]]) { const o = a.createOscillator(), q = a.createGain(); o.frequency.value = hz * m; q.gain.value = x; o.connect(q).connect(g); o.start(t); o.stop(t + .3); } if (p) { p.pan.value = pan; g.connect(p).connect(this.bus.arp); } else g.connect(this.bus.arp); }
  // somebody leans on a car horn, in key
  horn(t, hz, len) { const a = this.ac, o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.value = hz; f.type = 'lowpass'; f.frequency.value = 2300; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.4, t + .008); g.gain.setValueAtTime(.34, t + len * .6); g.gain.linearRampToValueAtTime(0, t + len); o.connect(f).connect(g).connect(this.bus.stab); o.start(t); o.stop(t + len + .02); }
  end(sec = .5) { const t = this.ac.currentTime; this.g.gain.cancelScheduledValues(t); this.g.gain.setTargetAtTime(0, t, sec / 3); setTimeout(() => this.g.disconnect(), sec * 1000 + 1500); }
}

// What every band needs: the kit, the two engines, and a big empty hall to play in.
export function kit(ac) { const K = {}, put = (k, d) => { const b = ac.createBuffer(1, d.length, RATE); b.copyToChannel(d, 0); K[k] = b; }; for (const k in KIT) put(k, KIT[k]()); put('diesel', raw('diesel')); put('elec', raw('elec')); return K; }
export function hall(ac, out, sec = 1.9) { const n = Math.round(sec * ac.sampleRate), b = ac.createBuffer(2, n, ac.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c), z = dice(50 + c); let l = 0; for (let i = 0; i < n; i++) { const u = i / n; l += (z() - l) * (.5 - .4 * u); d[i] = i < 200 ? 0 : l * (1 - u) ** 2.6; } } const v = ac.createConvolver(), g = ac.createGain(); v.buffer = b; g.gain.value = .9; v.connect(g).connect(out); return v; }

class Music {
  constructor() { this.on = true; this.want = null; this.band = null; this.h = .4; this.quiet = 1; }
  // a place begins: 'menu', 'crane', 'drive' and so on; null for silence
  place(name) { this.want = name; if (this.band && this.band.name !== name) { this.band.end(name ? .7 : 1.2); this.band = null; } this.tick(); }
  set(on) { this.on = on; if (!on && this.band) { this.band.end(.3); this.band = null; } this.tick(); }
  // low: somebody is talking, or the game is paused
  duck(low) { const q = low ? .34 : 1; if (q === this.quiet) return; this.quiet = q; if (this.g) this.g.gain.setTargetAtTime(LOUD * q, this.ac.currentTime, .25); }
  tick() {
    clearTimeout(this.t); const D = deck(); if (!this.on || !this.want) return; if (!D || D.ac.state !== 'running' || document.hidden) { if (this.band && document.hidden) { this.band.end(.3); this.band = null; } this.t = setTimeout(() => this.tick(), 500); return; }
    if (this.ac !== D.ac) { this.ac = D.ac; this.g = D.ac.createGain(); this.g.gain.value = LOUD * this.quiet; this.g.connect(D.out); this.K = kit(D.ac); this.hall = matchMedia('(pointer:coarse)').matches ? null : hall(D.ac, this.g); }
    if (!this.band) this.band = new Band(D.ac, this.g, this.hall, this.want, this.laps = (this.laps || 0) + 1); const b = this.band; if (b.next < D.ac.currentTime - .04) b.next = D.ac.currentTime + .08; if (Math.abs(this.h - (b.h ?? -1)) > .06) b.heat(b.h = this.h); while (b.next < D.ac.currentTime + .7) b.write(this.K); this.t = setTimeout(() => this.tick(), 90);
  }
  // how much is going on in the game right now
  feel(m) { if (!m) return; const v = m.truck?.v, h = m.race ? .95 : v != null && m.state !== 'pick' ? .2 + Math.min(.8, Math.abs(v) / 15) : m.sim?.trucks ? .3 + Math.min(.7, m.sim.open.length * .26) : m.me?.hold || m.hold ? .8 : m.t?.v != null ? .4 + Math.min(.4, Math.abs(m.t.v) * .3) : .5; this.h += (h - this.h) * .25; }
}
const LOUD = .95;
export const music = new Music();
// For listening to it without a game: so many seconds of one place, as samples. Used to check the levels.
export async function sample(name, sec = 30, heat = .7, rate = 44100) { const ac = new OfflineAudioContext(2, sec * rate, rate), g = ac.createGain(); g.gain.value = LOUD; g.connect(ac.destination); const b = new Band(ac, g, hall(ac, g), name, 1), K = kit(ac), on = () => { b.write(K); const t = b.next - .2; if (t < sec) ac.suspend(Math.ceil(t * rate / 128) * 128 / rate).then(() => { on(); ac.resume(); }); }; b.next = .05; b.heat(heat, .01); on(); return ac.startRendering(); }
