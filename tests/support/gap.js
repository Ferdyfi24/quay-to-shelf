// How far a point is from the nearest thing a truck can hit; 0 inside.
export function gap(ground, x, z) {
  let best = 9; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const o of ground.near(x + i * 2, z + j * 2)) { let d; if (o.r !== undefined) d = Math.hypot(x - o.x, z - o.z) - o.r; else { const u = Math.abs((x - o.x) * o.c - (z - o.z) * o.s) - o.a, v = Math.abs((x - o.x) * o.s + (z - o.z) * o.c) - o.b; d = Math.hypot(Math.max(u, 0), Math.max(v, 0)); } if (d < best) best = d; } return best;
}
