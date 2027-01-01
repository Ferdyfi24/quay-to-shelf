// Cars that are knocked out of their place. They slide on locked tyres, turn, run into whatever stands around, push others, rock on their
// springs and come to rest. After a light knock the driver goes on; after a hard one the car stays there with its hazard lights on.
// Pure numbers, like the rest of the driving.
import { touch, HIT } from './physics.js';
import { nearest, bezier, Line } from './net.js';

const hyp = Math.hypot, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// how heavy they are, in tonnes: the traffic by kind, trucks with their load
export const TONS = [1.35, 1.05, 1.8, .22, 1.3, 4.4, 12, 17], LOADED = { mpv: 1.7, cde: 5.4, cdd: 9, wingbox: 19, trailer: 32 };
export const tons = (k) => (k.load !== undefined ? 15 + k.load / 1000 : LOADED[k.type] || 8);                             // a tractor, its chassis and the box weigh fifteen by themselves
const turns = (c) => (c.len * c.len + c.wid * c.wid) / 12;                                      // how far out the weight sits, squared

export function turned(c) { c.fx = Math.cos(c.ry); c.fz = -Math.sin(c.ry); if (c.len > 2.6) { const h = c.len / 2 - c.r, n = c.len > 8 ? 5 : 3; c.pts = Array.from({ length: n }, (_, i) => { const u = -h + 2 * h * i / (n - 1); return [c.fx * u, c.fz * u]; }); } else c.pts = [[0, 0]]; return c; }
// from now on it is a thing that slides, not a car that keeps to its lane
export function loosen(c) { return (c.free ??= { vx: c.fx * (c.v || 0), vz: c.fz * (c.v || 0), w: 0, t: 0, s: 0, still: 0, top: 0, roll: 0, pitch: 0, vr: 0, vp: 0, tip: 0, vt: 0, state: 'slide', sev: 0, hits: [] }); }
// a push that changes its speed by (dx, dz), given at the point (x, z)
export function shove(c, x, z, dx, dz) {
  const F = loosen(c), rx = x - c.x, rz = z - c.z, d = hyp(dx, dz), a = dx * c.fx + dz * c.fz, b = -dx * c.fz + dz * c.fx; F.vx += dx; F.vz += dz; F.w = clamp(F.w + (rz * dx - rx * dz) / turns(c) * .8, -4.6, 4.6); F.vp -= a * .11; F.vr += b * .24; F.still = 0; F.state = 'slide'; c.v = 0; c.path = null;
  if (c.kind === 3 && !F.vt && d > .8) F.vt = (Math.sign(b) || 1) * (.8 + Math.min(2.4, d * .4)); if (d > 1.4) (F.dents ??= []).push([rx * c.fx + rz * c.fz, -rx * c.fz + rz * c.fx, a / d, b / d, d]); if (d > F.top) { F.top = d; F.at = [rx * c.fx + rz * c.fz, -rx * c.fz + rz * c.fx]; F.n = [a / (d || 1), b / (d || 1)]; } return F;
}
// How bad it is: 0 a scratch, 1 a dent and words, 2 it does not drive any more.
export const harm = (c) => { const F = c.free; return c.kind === 3 ? 2 : F.top < 2.2 ? 0 : F.top < (c.kind > 4 ? 4.5 : 6.5) ? 1 : 2; };

export function slide(c, dt, ground, cars, wet = 0) {
  const F = c.free, m = c.soft, T = turns(c), n = Math.max(1, Math.ceil(dt / .02)), h = dt / n, hold = ground?.grip ? (ground.grip(c.x, c.z) < 1 ? 8.5 : 6.6 * (1 - .3 * wet)) : 6.6; F.t += dt;
  for (let q = 0; q < n; q++) {
    const v = hyp(F.vx, F.vz); if (v + Math.abs(F.w) > .02) {
      const k = Math.max(0, 1 - hold * (c.kind === 3 ? .75 : 1) * h / (v || 1)); F.vx *= k; F.vz *= k; F.w -= clamp(F.w, -hold * .62 * h, hold * .62 * h); c.x += F.vx * h; c.z += F.vz * h; c.ry += F.w * h; turned(c);
      if (ground) for (const p of c.pts) { const x = c.x + p[0], z = c.z + p[1]; for (const o of ground.near(x, z)) { if (!touch(o, x, z, c.r)) continue; const nx = HIT.x, nz = HIT.z; c.x += nx * HIT.pen; c.z += nz * HIT.pen; const rx = p[0] - nx * c.r, rz = p[1] - nz * c.r, vn = (F.vx + F.w * rz) * nx + (F.vz - F.w * rx) * nz; if (vn >= 0) continue; const s = rz * nx - rx * nz, J = -1.2 * vn / (1 + s * s / T); F.vx += J * nx; F.vz += J * nz; F.w += J * s / T; const a = J * (nx * c.fx + nz * c.fz), b = J * (-nx * c.fz + nz * c.fx); F.vp -= a * .1; F.vr += b * .2; if (vn < -1.3) F.hits.push({ what: o.n || 'wall', v: -vn, x: x - nx * c.r, z: z - nz * c.r, nx, nz, s: o }); } }
      for (const o of cars) {
        if (o === c || o.off || Math.abs(o.x - c.x) > 9 || Math.abs(o.z - c.z) > 9) continue; for (const a of c.pts) for (const b of o.pts || []) {
          const dx = c.x + a[0] - o.x - b[0], dz = c.z + a[1] - o.z - b[1], d = hyp(dx, dz), R = c.r + o.r; if (d >= R || d < 1e-4) continue; const nx = dx / d, nz = dz / d, M = o.soft || 2, G = o.free, ov = G ? 0 : o.v || 0, u = ((G ? G.vx : o.fx * ov) - F.vx) * nx + ((G ? G.vz : o.fz * ov) - F.vz) * nz, x = c.x + a[0] - nx * c.r, z = c.z + a[1] - nz * c.r; // u: how fast they come together
          if (!G && u < 1.3) { c.x += nx * (R - d); c.z += nz * (R - d); if (u > 0) { F.vx += nx * u; F.vz += nz * u; } o.bump?.(); continue; }
          const k = M / (M + m); c.x += nx * (R - d) * k; c.z += nz * (R - d) * k; o.x -= nx * (R - d) * (1 - k); o.z -= nz * (R - d) * (1 - k); if (u <= 0) continue; shove(c, x, z, nx * u * 1.12 * k, nz * u * 1.12 * k); shove(o, x, z, -nx * u * 1.12 * (1 - k), -nz * u * 1.12 * (1 - k)); if (u > 1.3) F.hits.push({ what: o.kind === 3 ? 'bike' : 'car', v: u, x, z, nx, nz, o });
        }
      }
    }
    F.vr -= (F.roll * 95 + F.vr * 5.5) * h; F.roll = clamp(F.roll + F.vr * h, -.15, .15); F.vp -= (F.pitch * 110 + F.vp * 6.5) * h; F.pitch = clamp(F.pitch + F.vp * h, -.09, .09);
    if (F.vt) { F.vt += Math.sin(F.tip) * 9 * h; F.tip += F.vt * h; if (Math.abs(F.tip) > 1.42) { F.tip = Math.sign(F.tip) * 1.42; F.vt = Math.abs(F.vt) > 1.4 ? F.vt * -.22 : 1e-9; } }
  }
  if (hyp(F.vx, F.vz) < .1 && Math.abs(F.w) < .1) { F.vx = F.vz = F.w = 0; F.still += dt; if (F.state === 'slide' && F.still > .25) { F.state = 'stand'; F.s = 0; F.sev = harm(c); } } else F.still = 0; if (F.state === 'stand') F.s += dt; return F;
}
// Back into the lane, in a gentle bend, if the car still points that way and there is street enough in front of it.
export function rejoin(c) {
  const n = nearest(c.x, c.z), e = n?.e; if (!e || e.port || n.d > e.full + 2) return false; const q = e.at(n.s), al = q.dx * c.fx + q.dz * c.fz, dir = c.e === e ? c.dir : al > 0 ? 1 : -1; if (al * dir < .35) return false;
  const lane = Math.min(c.lane || 0, e.n - 1), o = -dir * (e.lane(lane) + (c.jit || 0)), to = n.s + dir * (9 + Math.abs(n.o - o) * 2.4), lim = dir > 0 ? e.L - e.tb - 3 : e.ta + 3; if ((lim - to) * dir < 0) return false; const g = e.at(to, o), p = [c.x, c.z]; if (c.e !== e || c.dir !== dir) c.next = null;
  c.path = new Line([p, ...bezier(p, [c.fx, c.fz], [g.x, g.z], [g.dx * dir, g.dz * dir], .46, 12), [g.x, g.z]]); c.e = e; c.dir = dir; c.lane = lane; c.e1 = { e, dir, lane, s: to }; c.s = 0; c.v = 0; c.wait = 0; c.stuck = 0; c.go = 0; c.free = null; return true;
}
