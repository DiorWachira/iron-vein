import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../../js/core/track.js';
import { interceptTime, leadPoint, segmentSphere } from '../../js/core/ballistics.js';
import { Consist, CAR_DEFS, GAP, BOMB_SECONDS } from '../../js/core/consist.js';
import { moveBody, findLedge, supportAt } from '../../js/core/roofPhysics.js';
import { WAVES, WaveDirector, endlessWave } from '../../js/core/waves.js';

test('track is seamless over the loop and its integrals are consistent', () => {
  for (const s of [0, 137, 9000, 28799]) {
    for (const f of [T.curvature, T.heading, T.lateral, T.height]) assert.ok(Math.abs(f(s) - f(s + T.LOOP)) < 1e-6);
    const e = 0.5;
    assert.ok(Math.abs((T.heading(s + e) - T.heading(s - e)) / (2 * e) - T.curvature(s)) < 1e-6);
    assert.ok(Math.abs((T.lateral(s + e) - T.lateral(s - e)) / (2 * e) - T.heading(s)) < 1e-5);
  }
});
test('the train origin is always the frame origin', () => {
  const o = T.sample(12345, 0, 0, {});
  for (const k of ['x', 'y', 'z', 'yaw', 'pitch']) assert.ok(Math.abs(o[k]) < 1e-9, k);
});
test('no drift: frame after a million loops equals the first', () => {
  const a = T.sample(T.wrap(500), 300, 0, {}), b = T.sample(T.wrap(500 + T.LOOP * 1e6), 300, 0, {});
  assert.ok(Math.abs(a.x - b.x) < 1e-3);
});
test('intercept hits a crossing target', () => {
  const t = interceptTime(0, 0, 0, 100, 0, 0, 0, 0, -50, 200);
  const d = Math.hypot(100, -50 * t);
  assert.ok(Math.abs(d - 200 * t) < 1e-6);
  assert.equal(interceptTime(0, 0, 0, 100, 0, 0, 300, 0, 0, 200), -1);
});
test('lead point with drop: simulated shot passes through the target', () => {
  const o = { x: 0, y: 3, z: 0 }, p = { x: 80, y: 30, z: -60 }, v = { x: -12, y: 2, z: 35 }, out = {};
  assert.ok(leadPoint(o, p, v, null, 320, 9.81, out));
  const d = Math.hypot(out.x - o.x, out.y - o.y, out.z - o.z);
  const dir = { x: (out.x - o.x) / d, y: (out.y - o.y) / d, z: (out.z - o.z) / d };
  const t = out.t;
  const hit = { x: o.x + dir.x * 320 * t, y: o.y + dir.y * 320 * t - 0.5 * 9.81 * t * t, z: o.z + dir.z * 320 * t };
  const tgt = { x: p.x + v.x * t, y: p.y + v.y * t, z: p.z + v.z * t };
  assert.ok(Math.hypot(hit.x - tgt.x, hit.y - tgt.y, hit.z - tgt.z) < 0.05);
});
test('segment vs sphere', () => {
  assert.ok(Math.abs(segmentSphere(0, 0, 0, 10, 0, 0, 5, 0, 0, 1) - 0.4) < 1e-9);
  assert.equal(segmentSphere(0, 0, 0, 10, 0, 0, 5, 3, 0, 1), -1);
});
test('decoupling moves the active tail and spares the rest', () => {
  const c = new Consist(); assert.equal(c.tail, 4);
  c.arm(4); assert.ok(c.decouple(4)); assert.equal(c.tail, 3);
  const before = c.cars.slice(0, 4).map((x) => x.hp);
  for (let i = 0; i < 20 * 60; i++) c.tick(1 / 60);
  assert.deepEqual(c.cars.slice(0, 4).map((x) => x.hp), before);
  assert.ok(!c.decouple(4)); assert.ok(!c.decouple(0));
});
test('an unattended charge takes the car and hurts the next one', () => {
  const c = new Consist(); c.shield = 0; c.arm(4);
  for (let t = 0; t < BOMB_SECONDS + 0.5; t += 1 / 60) c.tick(1 / 60);
  assert.equal(c.tail, 3); assert.ok(c.cars[3].hp < c.cars[3].max);
  assert.ok(c.drain().some((e) => e.type === 'bombBlast'));
});
test('a charge mid-train drags everything behind it off', () => {
  const c = new Consist(); c.arm(2); for (let i = 0; i < 16 * 60; i++) c.tick(1 / 60);
  assert.equal(c.tail, 1); assert.equal(c.shield, 0);
});
test('overdrive is faster, then blows the boiler; brake is faster down than cruise', () => {
  const c = new Consist(); for (let i = 0; i < 600; i++) c.tick(1 / 60);
  const cruise = c.speed; c.setOverdrive(true); for (let i = 0; i < 240; i++) c.tick(1 / 60);
  assert.ok(c.speed > cruise + 40); assert.ok(c.slip < 0);
  for (let i = 0; i < 1200; i++) c.tick(1 / 60);
  assert.ok(c.drain().some((e) => e.type === 'boilerBlow')); assert.ok(!c.overdrive);
  const d = new Consist(); for (let i = 0; i < 600; i++) d.tick(1 / 60);
  assert.ok(d.brake()); for (let i = 0; i < 90; i++) d.tick(1 / 60);
  assert.ok(d.slip > 8); assert.ok(!d.brake());
});
test('shield eats most of a hit, every stat stays finite', () => {
  const c = new Consist(); c.damage(3, 20); assert.equal(c.cars[3].hp, c.cars[3].max - 5);
  assert.equal(c.damage(3, NaN), 0);
  for (const k of ['speed', 'heat', 'shield', 'arc', 'refSpeed']) assert.ok(Number.isFinite(c[k]));
});

const deck = (z0, z1, y = 3.4, w = 2.1) => ({ x0: -w, x1: w, y0: 0.8, y1: y, z0, z1 });
test('running off a side is refused, running off an end is not', () => {
  const boxes = [deck(0, 20)], b = { x: 0, y: 3.4, z: 10, vx: 8, vy: 0, vz: 0, grounded: true };
  for (let i = 0; i < 240; i++) { b.vx = 8; b.vy -= 22 / 120; moveBody(b, boxes, 1 / 120); }
  assert.ok(b.grounded && Math.abs(b.y - 3.4) < 1e-6 && b.x < 2.5);
  const e = { x: 0, y: 3.4, z: 18, vx: 0, vy: 0, vz: 8, grounded: true };
  for (let i = 0; i < 60; i++) { e.vz = 8; e.vy -= 22 / 120; moveBody(e, boxes, 1 / 120); }
  assert.ok(!e.grounded);
});
test('a sloppy jump across a coupling gap is always caught', () => {
  for (const [from, to] of [[3.4, 1.8], [1.8, 3.4], [3.4, 3.4], [1.8, 1.8]]) {
    for (let start = 16; start <= 19.6; start += 0.4) for (const jump of [true, false]) {
      const boxes = [deck(0, 20, from), deck(20 + GAP, 42, to)];
      const b = { x: 0.3, y: from, z: start, vx: 0, vy: 0, vz: 7.5, grounded: true };
      let caught = false, jumped = false;
      for (let i = 0; i < 400; i++) {
        b.vz = 7.5; b.vy -= 22 / 120;
        if (jump && !jumped && b.grounded && b.z > start + 0.2) { b.vy = 8.6; b.grounded = false; jumped = true; }
        const r = moveBody(b, boxes, 1 / 120, { dirX: 0, dirZ: 1 });
        if (r.ledge) { b.x = r.ledge.x; b.y = r.ledge.y; b.z = r.ledge.z; b.vy = 0; b.grounded = true; }
        if (b.grounded && b.z > 20 + GAP) { caught = true; break; }
      }
      assert.ok(caught, `from ${from} to ${to} start ${start} jump ${jump}`);
    }
  }
});
test('ledge finder refuses ledges behind the wish direction', () => {
  assert.equal(findLedge([deck(0, 20)], 0, 2, 21, 0, 1), null);
  assert.ok(findLedge([deck(0, 20)], 0, 2, 21, 0, -1));
  assert.equal(supportAt([deck(0, 20)], 0, 10, 3.4), 3.4);
});
test('waves: data is sane, director drains, thin sky pulls spawns forward', () => {
  assert.equal(WAVES.length, 8); assert.ok(WAVES[7].boss);
  for (const w of [...WAVES, endlessWave(8), endlessWave(12), endlessWave(30)]) for (const [t, k, n] of w.spawns) {
    assert.ok(Number.isFinite(t) && n > 0 && ['drone', 'gunship', 'pod', 'rival', 'boss'].includes(k));
  }
  const d = new WaveDirector(); d.begin(0); let n = 0;
  for (let i = 0; i < 60 * 24; i++) n += d.tick(1 / 60, 0).length;
  assert.equal(n, WAVES[0].spawns.length); assert.ok(d.cleared(0));
});
test('car layout is centred and gaps are uniform', () => {
  const c = new Consist(); const a = c.cars[0], z = c.cars[4];
  assert.ok(Math.abs(a.z - a.len / 2 + (z.z + z.len / 2)) < 1e-9);
  for (let i = 1; i < 5; i++) assert.ok(Math.abs((c.cars[i].z - c.cars[i].len / 2) - (c.cars[i - 1].z + c.cars[i - 1].len / 2) - GAP) < 1e-9);
  assert.equal(CAR_DEFS.length, 5);
});
test('strafing in the air never carries you off the side', () => {
  const boxes = [deck(0, 20)], b = { x: 1.8, y: 3.4, z: 10, vx: 8, vy: 8.6, vz: 0, grounded: false };
  for (let i = 0; i < 240; i++) { b.vx = 8; b.vy -= 22 / 120; moveBody(b, boxes, 1 / 120, { dirX: 1, dirZ: 0, lateral: 2.38 }); }
  assert.ok(b.grounded && Math.abs(b.y - 3.4) < 1e-6);
});
test('the deck underfoot is never offered as a ledge', () => {
  const boxes = [deck(0, 20), { x0: -1, x1: 1, y0: 3.4, y1: 7, z0: 5, z1: 7, noLedge: true }];
  assert.equal(findLedge(boxes, 0, 3.42, 7.4, 0, -1), null);
});
test('a bulkhead at the car end does not block the ledge behind it', () => {
  const boxes = [deck(20 + GAP, 42, 1.8), { x0: 1.2, x1: 2.2, y0: 1.8, y1: 3.2, z0: 20 + GAP + 0.2, z1: 20 + GAP + 0.5, noLedge: true }];
  for (const x of [1.3, 1.7, 2.2, 2.38]) assert.ok(findLedge(boxes, x, 0.8, 22, 0, 1), `x ${x}`);
});
