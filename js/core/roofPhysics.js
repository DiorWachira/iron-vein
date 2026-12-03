// Pure character mover in straight consist space (x lateral, y up, z rearward).
// Boxes: {x0,x1,y0,y1,z0,z1}. The feet are the body origin.
export const BODY = { hx: 0.34, hz: 0.34, h: 1.75, step: 0.5, mantle: 2.35, reach: 1.15 };

const over = (a0, a1, b0, b1) => a0 < b1 && a1 > b0;

/** Highest walkable top under the footprint within [y - below, y + above], or -Infinity. */
export function supportAt(boxes, x, z, y, above = 0.12, below = 0.25, pad = 0) {
  let best = -Infinity;
  for (const b of boxes) {
    if (b.y1 > y + above || b.y1 < y - below) continue;
    if (over(x - BODY.hx + pad, x + BODY.hx - pad, b.x0, b.x1) && over(z - BODY.hz + pad, z + BODY.hz - pad, b.z0, b.z1)) best = Math.max(best, b.y1);
  }
  return best;
}
export function blockedAt(boxes, x, y, z) {
  for (const b of boxes) {
    if (over(x - BODY.hx, x + BODY.hx, b.x0, b.x1) && over(z - BODY.hz, z + BODY.hz, b.z0, b.z1) && over(y + 0.02, y + BODY.h, b.y0, b.y1)) return b;
  }
  return null;
}
/** Find a ledge the body can be pulled onto. dirX/dirZ is the wish direction (may be 0). */
export function findLedge(boxes, x, y, z, dirX, dirZ, reach = BODY.reach) {
  let best = null, bestScore = Infinity;
  for (const b of boxes) {
    if (b.noLedge) continue;
    const rise = b.y1 - y;
    if (rise < -0.1 || rise > BODY.mantle) continue;
    const px = Math.max(b.x0 + 0.4, Math.min(b.x1 - 0.4, x));
    const pz = Math.max(b.z0 + 0.45, Math.min(b.z1 - 0.45, z));
    if (b.x1 - b.x0 < 0.8 || b.z1 - b.z0 < 0.9) continue;
    const dx = px - x, dz = pz - z, d = Math.hypot(dx, dz);
    if (d > reach + 0.8) continue;
    if (rise < 0.35 && d < 0.5) continue; // the floor you are already above is not a ledge
    const toward = d > 0.01 ? (dx * dirX + dz * dirZ) / d : 1;
    const wish = Math.hypot(dirX, dirZ);
    if (wish > 0.2 && toward < -0.35) continue;
    // The nearest spot may be behind a bulkhead: try toward the centre line, then a stride further in.
    let spot = null;
    const inz = Math.sign((b.z0 + b.z1) / 2 - z) || 1;
    for (const [tx, tz] of [[px, pz], [px * 0.3, pz], [px, pz + inz * 0.95], [0, pz + inz * 0.95]]) {
      if (tz < b.z0 || tz > b.z1 || blockedAt(boxes, tx, b.y1 + 0.02, tz)) continue;
      spot = { x: tx, y: b.y1, z: tz }; break;
    }
    if (!spot) continue;
    const score = d - toward * wish * 0.8 + Math.abs(rise) * 0.15;
    if (score < bestScore) { bestScore = score; best = spot; }
  }
  return best;
}

/** Move one fixed step. Returns flags {landed, ledge, offEdge}. */
export function moveBody(b, boxes, dt, opt = {}) {
  const res = { landed: false, ledge: null, impact: 0, hitWall: false };
  const wasGrounded = b.grounded;
  const tryAxis = (axis, d) => {
    if (!d) return;
    const nx = axis === 'x' ? b.x + d : b.x, nz = axis === 'z' ? b.z + d : b.z;
    const hit = blockedAt(boxes, nx, b.y, nz);
    if (!hit) {
      // Magnetic soles: while grounded, refuse to walk off the long sides (never blocks the coupling gaps).
      if (axis === 'x' && b.grounded && Math.abs(nx) > Math.abs(b.x) && supportAt(boxes, nx, b.z, b.y, 0.12, 0.6, 0.12) === -Infinity
        && supportAt(boxes, b.x, b.z, b.y, 0.12, 0.6) !== -Infinity) { b.vx = 0; return; }
      b.x = nx; b.z = nz; return;
    }
    const rise = hit.y1 - b.y;
    if (rise > 0 && rise <= BODY.step && !blockedAt(boxes, nx, hit.y1 + 0.01, nz)) { b.x = nx; b.z = nz; b.y = hit.y1; return; }
    res.hitWall = true;
    if (axis === 'x') b.vx = 0; else b.vz = 0;
  };
  tryAxis('x', b.vx * dt);
  tryAxis('z', b.vz * dt);

  // Boot magnets reach past the edge: in the air you can lean out, never drift off the train sideways.
  if (opt.lateral && !b.grounded && Math.abs(b.x) > opt.lateral) { b.x = Math.sign(b.x) * opt.lateral; if (b.vx * b.x > 0) b.vx = 0; }
  const ny = b.y + b.vy * dt;
  if (b.vy <= 0) {
    let top = -Infinity;
    for (const bx of boxes) {
      if (bx.y1 <= b.y + 0.06 && bx.y1 >= ny - 0.001 && over(b.x - BODY.hx, b.x + BODY.hx, bx.x0, bx.x1) && over(b.z - BODY.hz, b.z + BODY.hz, bx.z0, bx.z1)) top = Math.max(top, bx.y1);
    }
    if (top > -Infinity) { if (!wasGrounded) { res.landed = true; res.impact = -b.vy; } b.y = top; b.vy = 0; b.grounded = true; }
    else {
      // Stick to small steps down.
      const snap = wasGrounded ? supportAt(boxes, b.x, b.z, b.y, 0.05, BODY.step) : -Infinity;
      if (snap > -Infinity) { b.y = snap; b.vy = 0; b.grounded = true; }
      else { b.y = ny; b.grounded = false; }
    }
  } else {
    const hit = blockedAt(boxes, b.x, ny, b.z);
    if (hit && hit.y0 >= b.y + BODY.h - 0.1) b.vy = 0; else b.y = ny;
    b.grounded = false;
  }
  // Magnetic ledge assist: in the air (or pressing into a wall), pull onto any reachable ledge.
  const wish = Math.hypot(opt.dirX || 0, opt.dirZ || 0);
  if (!b.grounded && b.vy < 1.2) {
    const under = supportAt(boxes, b.x, b.z, b.y, 0.02, 1.4);
    if (under === -Infinity) res.ledge = findLedge(boxes, b.x, b.y, b.z, opt.dirX || 0, opt.dirZ || 0);
  }
  if (!res.ledge && res.hitWall && wish > 0.3 && (!b.grounded || opt.climb)) {
    const l = findLedge(boxes, b.x, b.y, b.z, opt.dirX, opt.dirZ);
    if (l && (!b.grounded || l.y - b.y > 1)) res.ledge = l; // on foot, slide past lockers; only roof-height walls auto-climb
  }
  return res;
}
