// Closed-form, looping track. Every spatial frequency divides LOOP, so distance can be wrapped forever
// without a seam, and heading / lateral position are exact antiderivatives of curvature: zero drift.
export const LOOP = 28800;
const TAU = Math.PI * 2;
// [whole cycles per loop, curvature amplitude (1/m), phase]
export const CURVES = [[24, 0.00085, 0.3], [14, 0.00045, 2.1], [41, 0.00035, 4.4]]
  .map(([n, a, p]) => ({ k: (TAU * n) / LOOP, a, p }));
// [whole cycles per loop, height amplitude (m), phase]
export const GRADES = [[16, 5, 1.1], [9, 7, 0.2]].map(([n, a, p]) => ({ k: (TAU * n) / LOOP, a, p }));
export const BANK_GAIN = 72;

export const wrap = (s) => ((s % LOOP) + LOOP) % LOOP;

export function curvature(s) { let v = 0; for (const c of CURVES) v += c.a * Math.cos(c.k * s + c.p); return v; }
export function heading(s) { let v = 0; for (const c of CURVES) v += (c.a / c.k) * Math.sin(c.k * s + c.p); return v; }
export function lateral(s) { let v = 0; for (const c of CURVES) v -= (c.a / (c.k * c.k)) * Math.cos(c.k * s + c.p); return v; }
export function height(s) { let v = 0; for (const g of GRADES) v += g.a * Math.sin(g.k * s + g.p); return v; }
export function grade(s) { let v = 0; for (const g of GRADES) v += g.a * g.k * Math.cos(g.k * s + g.p); return v; }
export function bank(s) { return curvature(s) * BANK_GAIN; }

/**
 * Sample the track in the stationary train frame (forward = -Z, right = +X, up = +Y).
 * @param s distance of the train origin, u metres ahead of it, off lateral offset of a parallel line
 */
export function sample(s, u, off, out) {
  const h0 = heading(s), h1 = heading(s + u);
  const rel = h1 - h0;
  const x = lateral(s + u) - lateral(s) - h0 * u;
  const g0 = grade(s);
  out.x = x + off * Math.cos(rel);
  out.y = height(s + u) - height(s) - g0 * u;
  out.z = -u + off * Math.sin(rel);
  out.yaw = -rel;
  out.roll = -bank(s + u);
  out.pitch = grade(s + u) - g0;
  return out;
}
