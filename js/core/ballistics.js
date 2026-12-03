// Pure gunnery maths. Everything is in the train frame, so the platform's own velocity never appears.
export const GRAVITY = 9.81;

/** Smallest positive time at which a projectile of `speed` fired from o can meet p + v t. -1 when impossible. */
export function interceptTime(ox, oy, oz, px, py, pz, vx, vy, vz, speed) {
  const rx = px - ox, ry = py - oy, rz = pz - oz;
  const a = vx * vx + vy * vy + vz * vz - speed * speed;
  const b = 2 * (rx * vx + ry * vy + rz * vz);
  const c = rx * rx + ry * ry + rz * rz;
  if (Math.abs(a) < 1e-6) return b < -1e-9 ? -c / b : -1;
  const d = b * b - 4 * a * c;
  if (d < 0) return -1;
  const q = Math.sqrt(d);
  const t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a);
  const lo = Math.min(t1, t2), hi = Math.max(t1, t2);
  return lo > 0 ? lo : hi > 0 ? hi : -1;
}

/**
 * Point to aim at so a shot meets a moving (optionally accelerating) target, with projectile drop compensated.
 * Writes x, y, z, t to out; returns false when no solution exists.
 */
export function leadPoint(o, p, v, accel, speed, drop, out) {
  let t = interceptTime(o.x, o.y, o.z, p.x, p.y, p.z, v.x, v.y, v.z, speed);
  if (t < 0) return false;
  const ax = accel ? accel.x : 0, ay = accel ? accel.y : 0, az = accel ? accel.z : 0;
  for (let i = 0; i < 4; i++) {
    const h = 0.5 * t * t;
    const fx = p.x + v.x * t + ax * h, fy = p.y + v.y * t + ay * h + drop * h, fz = p.z + v.z * t + az * h;
    const dx = fx - o.x, dy = fy - o.y, dz = fz - o.z;
    t = Math.sqrt(dx * dx + dy * dy + dz * dz) / speed;
  }
  const h = 0.5 * t * t;
  out.x = p.x + v.x * t + ax * h;
  out.y = p.y + v.y * t + ay * h + drop * h;
  out.z = p.z + v.z * t + az * h;
  out.t = t;
  return Number.isFinite(t);
}

/** First hit of segment a→b against a sphere, as 0..1 along the segment, or -1. */
export function segmentSphere(ax, ay, az, bx, by, bz, cx, cy, cz, r) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const mx = ax - cx, my = ay - cy, mz = az - cz;
  const c = mx * mx + my * my + mz * mz - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy + dz * dz;
  if (a < 1e-9) return -1;
  const b = mx * dx + my * dy + mz * dz;
  const d = b * b - a * c;
  if (d < 0) return -1;
  const t = (-b - Math.sqrt(d)) / a;
  return t >= 0 && t <= 1 ? t : -1;
}
