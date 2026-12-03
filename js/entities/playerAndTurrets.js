// The roof-runner operative (procedural run, Verlet coat, magnetic dash and zip-line) and the three crewed turrets.
import * as THREE from 'three';
import { Forge, lancet } from '../core/forge.js';
import { moveBody, findLedge } from '../core/roofPhysics.js';
import { leadPoint } from '../core/ballistics.js';
import { MARK } from '../combat/ballisticsAndFX.js';
import { MOUNTS } from './ironVeinTrain.js';
import { clamp, damp, lerp, smooth, angDelta } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
export const dirFrom = (yaw, pitch, out) => out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));

// ---------------- Verlet coat ----------------
class Coat {
  constructor(scene) {
    this.cols = 15; this.rows = 14; const n = this.cols * this.rows; this.PR = 4; // pinned rows: shoulders to waist
    this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.pin = new Float32Array(this.cols * this.PR * 3);
    this.ready = false; this.acc = 0; this.t = 0;
    const g = new THREE.BufferGeometry(); this.geo = g;
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let r = 0; r < this.rows - 1; r++) for (let c = 0; c < this.cols - 1; c++) { if (r > 4 && c === 6) continue; const a = r * this.cols + c; idx.push(a, a + this.cols, a + 1, a + 1, a + this.cols, a + this.cols + 1); }
    g.setIndex(idx);
    const out = new THREE.MeshStandardMaterial({ color: 0x3a3d45, roughness: 0.82, metalness: 0.05, side: THREE.FrontSide });
    const lin = new THREE.MeshStandardMaterial({ color: 0xb01128, roughness: 0.7, metalness: 0, side: THREE.BackSide, emissive: 0x3a0309, emissiveIntensity: 0.5 });
    this.meshes = [new THREE.Mesh(g, out), new THREE.Mesh(g, lin)];
    for (const m of this.meshes) { m.frustumCulled = false; m.castShadow = true; scene.add(m); }
    this.meshes[1].castShadow = false;
    this.rest = 0.115; this.shape = [[0.44, 0.2, 0.15], [0.3, 0.262, 0.205], [0.14, 0.235, 0.2], [0.0, 0.225, 0.19]];
  }
  set visible(v) { for (const m of this.meshes) m.visible = v; }
  /** Pins from the torso world matrix, spheres = body colliders, wind in world space. */
  update(dt, torso, spheres, wind, speed) {
    const C = this.cols, R = this.rows, p = this.p, o = this.o;
    const K = this.PR;
    for (let row = 0; row < K; row++) for (let c = 0; c < C; c++) {
      const a = lerp(-2.6, 2.6, c / (C - 1)), [y, rx, rz] = this.shape[row];
      _a.set(Math.sin(a) * rx, y, Math.cos(a) * rz).applyMatrix4(torso);
      this.pin.set([_a.x, _a.y, _a.z], (row * C + c) * 3);
    }
    if (!this.ready) {
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const i = (r * C + c) * 3, k = Math.min(r, K - 1) * C * 3 + c * 3; for (let j = 0; j < 3; j++) p[i + j] = this.pin[k + j]; p[i + 1] -= Math.max(0, r - K + 1) * this.rest; o.set(p.subarray(i, i + 3), i); }
      this.ready = true;
    }
    this.acc = Math.min(this.acc + dt, 0.05);
    const h = 1 / 90;
    while (this.acc >= h) {
      this.acc -= h; this.t += h;
      for (let r = K; r < R; r++) for (let c = 0; c < C; c++) {
        const i = (r * C + c) * 3, k = (r - K + 1) / (R - K);
        // Long travelling waves only: high-frequency per-particle noise reads as crumpled foil, not heavy cloth.
        const gust = 0.8 + 0.22 * Math.sin(this.t * 9 + c * 0.25 - r * 0.55) + 0.1 * Math.sin(this.t * 17 + c * 0.4 - r * 0.8);
        const side = Math.sin(this.t * 7 - r * 0.6) * 8 * k + Math.sin(this.t * 12 - r * 0.9) * 4 * k;
        const ax = wind.x * gust + side, ay = -9 + wind.y * gust + Math.sin(this.t * 10 - r * 0.7 + c * 0.2) * 11 * k + speed * 0.1, az = wind.z * gust;
        for (let j = 0; j < 3; j++) { const v = (p[i + j] - o[i + j]) * 0.955; o[i + j] = p[i + j]; p[i + j] += v + (j === 0 ? ax : j === 1 ? ay : az) * h * h; }
      }
      for (let it = 0; it < 5; it++) {
        for (let k = 0; k < C * K * 3; k++) p[k] = this.pin[k];
        for (let r = K - 1; r < R; r++) for (let c = 0; c < C; c++) {
          const a = r * C + c;
          if (r >= K && c < C - 1 && !(r > 4 && c === 6)) this.link(a, a + 1, 0.078 + (r - K) * 0.011, false);
          if (r < R - 1) this.link(a, a + C, this.rest, r < K);
          if (r < R - 2) this.link(a, a + C * 2, this.rest * 2, r < K, 0.45); // bending stiffness
          if (r >= K && c < C - 2 && !(r > 4 && (c === 5 || c === 6))) this.link(a, a + 2, 0.156 + (r - K) * 0.022, false, 0.3);
          if (r < R - 1 && c < C - 1 && !(r > 3 && c === 6)) this.link(a, a + C + 1, 0.145 + (r - K) * 0.006, r < K);
        }
        for (let i = C * K * 3; i < p.length; i += 3) for (const s of spheres) {
          const dx = p[i] - s.x, dy = p[i + 1] - s.y, dz = p[i + 2] - s.z, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < s.r * s.r && d2 > 1e-8) { const d = Math.sqrt(d2), f = (s.r - d) / d; p[i] += dx * f; p[i + 1] += dy * f; p[i + 2] += dz * f; }
        }
      }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.computeVertexNormals();
  }
  link(a, b, rest, pinnedA, k = 1) {
    const p = this.p; a *= 3; b *= 3;
    const dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
    if (k === 1 && d <= rest * 0.8) return;
    const f = ((d - rest) / d) * k, wa = pinnedA ? 0 : 0.5, wb = pinnedA ? 1 : 0.5;
    p[a] += dx * f * wa; p[a + 1] += dy * f * wa; p[a + 2] += dz * f * wa; p[b] -= dx * f * wb; p[b + 1] -= dy * f * wb; p[b + 2] -= dz * f * wb;
  }
}

// ---------------- Operative ----------------
const CHAR = 0x3b3f48, LEATHER = 0x3b2b22, STEEL = 0x8c959c, BR = 0xc79a4b, RED = 0xa3142a;
export class Operative {
  constructor(scene, mats, fx, train) {
    this.scene = scene; this.fx = fx; this.train = train;
    this.body = { x: 0, y: 3.4, z: 0, vx: 0, vy: 0, vz: 0, grounded: true };
    this.prev = { x: 0, y: 3.4, z: 0 }; this.world = new THREE.Vector3(); this.yaw = 0; this.pitch = -0.08; this.face = 0;
    this.hp = 100; this.hurtT = 0; this.state = 'foot'; this.turret = null; this.coyote = 0; this.dashCd = 0; this.dashT = 0; this.airDash = true; this.invuln = 0;
    this.zip = { from: new THREE.Vector3(), to: new THREE.Vector3(), t: 0, dur: 1, car: 0 }; this.zipCd = 0; this.mantle = { t: 0, from: new THREE.Vector3(), to: new THREE.Vector3(), car: null };
    this.downT = 0; this.phase = 0; this.run = 0; this.lean = 0; this.land = 0; this.fireCd = 0; this.recoil = 0; this.disarm = 0; this.leverHold = 0; this.seat = 0; this.events = []; this.buf = { jump: 0 };
    this.spheres = Array.from({ length: 5 }, () => ({ x: 0, y: 0, z: 0, r: 0.18 })); this.wind = new THREE.Vector3(); this.velW = new THREE.Vector3(); this.lastW = new THREE.Vector3();
    this.build(mats); this.coat = new Coat(scene); this.aim = new THREE.Vector3(); this.target = new THREE.Vector3();
    this.respawnOn(2);
  }
  build(mats) {
    const part = (fn) => { const f = new Forge(); fn(f); return f.build(mats); };
    const grp = (parent, x, y, z, mesh) => { const g = new THREE.Group(); g.position.set(x, y, z); if (mesh) g.add(mesh); parent.add(g); return g; };
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.hips = grp(this.root, 0, 0.92, 0, part((f) => { f.box('cloth', 0.32, 0.2, 0.22, [0, 0, 0], { c: CHAR }); f.box('cloth', 0.36, 0.08, 0.26, [0, 0.08, 0], { c: LEATHER }); f.box('brass', 0.09, 0.08, 0.02, [0, 0.08, -0.135], {}); for (const s of [-1, 1]) f.box('cloth', 0.08, 0.16, 0.13, [s * 0.2, -0.02, 0.02], { c: LEATHER }); }));
    this.torso = grp(this.hips, 0, 0.1, 0, part((f) => {
      f.lathe('cloth', [[0.15, 0], [0.18, 0.16], [0.21, 0.32], [0.19, 0.43], [0.09, 0.5]], [0, 0.02, 0], { seg: 12, s: [1.05, 1, 0.78], c: CHAR });
      f.box('iron', 0.3, 0.2, 0.06, [0, 0.28, -0.155], { c: STEEL }); f.box('iron', 0.24, 0.13, 0.05, [0, 0.12, -0.14], { c: STEEL });
      f.frame('brass', lancet(0.2, 0.08, 5, 0.8), 0.014, 0.02, [0, 0.18, -0.19], {}); f.box('glow', 0.03, 0.07, 0.02, [0, 0.3, -0.19], { c: 0x5aa2ff, k: 3 });
      for (const s of [-1, 1]) { f.ball('iron', 0.12, [s * 0.235, 0.4, 0], { s: [1, 0.8, 1], seg: 10, c: STEEL }); f.ring('brass', 0.1, 0.014, [s * 0.25, 0.38, 0], { r: [0, Math.PI / 2, 0], seg: 14, rs: 4 }); }
      f.box('iron', 0.2, 0.26, 0.12, [0, 0.26, 0.2], { c: 0x5d656c }); for (const s of [-1, 1]) f.cyl('brass', 0.045, 0.045, 0.3, [s * 0.07, 0.26, 0.28], { seg: 8 });
      f.ring('cloth', 0.12, 0.055, [0, 0.49, 0], { r: [Math.PI / 2, 0, 0], seg: 12, c: RED });
    }));
    this.head = grp(this.torso, 0, 0.55, 0, part((f) => {
      f.ball('cloth', 0.115, [0, 0.1, 0], { s: [0.92, 1.1, 1], c: 0x24211f, seg: 12 }); f.lathe('iron', [[0.135, 0], [0.135, 0.05], [0.11, 0.12], [0.05, 0.17], [0.01, 0.23]], [0, 0.1, 0], { seg: 10, c: 0x6f777e });
      f.ring('brass', 0.135, 0.014, [0, 0.11, 0], { r: [Math.PI / 2, 0, 0], seg: 18, rs: 4 }); f.box('iron', 0.02, 0.1, 0.03, [0, 0.16, -0.13], { c: STEEL });
      for (const s of [-1, 1]) { f.cyl('brass', 0.044, 0.05, 0.05, [s * 0.052, 0.09, -0.105], { r: [Math.PI / 2, 0, 0], seg: 12 }); f.cyl('glow', 0.034, 0.034, 0.01, [s * 0.052, 0.09, -0.133], { r: [Math.PI / 2, 0, 0], seg: 12, c: 0xffb050, k: 3.2 }); }
      f.box('cloth', 0.13, 0.08, 0.1, [0, 0.01, -0.075], { c: 0x2a2320 }); f.cyl('iron', 0.035, 0.045, 0.05, [0, 0.0, -0.14], { r: [Math.PI / 2, 0, 0], seg: 10, c: STEEL });
    }));
    const arm = (s) => {
      const u = grp(this.torso, s * 0.25, 0.4, 0, part((f) => { f.cyl('cloth', 0.078, 0.066, 0.31, [0, -0.15, 0], { seg: 9, c: CHAR }); }));
      const l = grp(u, 0, -0.3, 0, part((f) => { f.cyl('cloth', 0.07, 0.055, 0.27, [0, -0.13, 0], { seg: 9, c: CHAR }); f.ring('brass', 0.066, 0.012, [0, -0.24, 0], { r: [Math.PI / 2, 0, 0], seg: 10, rs: 4 }); f.cyl('iron', 0.074, 0.066, 0.14, [0, -0.14, 0], { seg: 8, c: STEEL }); f.box('cloth', 0.07, 0.1, 0.08, [0, -0.3, 0], { c: 0x1d1a18 }); }));
      return { u, l };
    };
    this.armL = arm(-1); this.armR = arm(1);
    const leg = (s) => {
      const u = grp(this.hips, s * 0.1, -0.06, 0, part((f) => { f.cyl('cloth', 0.118, 0.085, 0.44, [0, -0.21, 0], { seg: 9, c: 0x30333a }); f.box('iron', 0.12, 0.13, 0.06, [0, -0.41, -0.07], { c: STEEL }); }));
      const l = grp(u, 0, -0.42, 0, part((f) => { f.cyl('cloth', 0.088, 0.066, 0.41, [0, -0.2, 0], { seg: 9, c: LEATHER }); f.ring('brass', 0.085, 0.014, [0, -0.04, 0], { r: [Math.PI / 2, 0, 0], seg: 12, rs: 4 }); f.box('iron', 0.1, 0.26, 0.05, [0, -0.2, -0.07], { c: STEEL }); }));
      const ft = grp(l, 0, -0.41, 0, part((f) => { f.box('cloth', 0.12, 0.1, 0.29, [0, 0, -0.05], { c: 0x1d1a18 }); f.box('glow', 0.07, 0.015, 0.2, [0, -0.05, -0.04], { c: 0x5aa2ff, k: 1.6 }); f.box('brass', 0.11, 0.03, 0.08, [0, 0.02, 0.06], {}); }));
      return { u, l, ft };
    };
    this.legL = leg(-1); this.legR = leg(1);
    this.gun = grp(this.armR.l, 0, -0.31, 0, part((f) => { // magneto carbine, barrel along -y of the forearm (points forward when the arm is raised)
      f.box('iron', 0.05, 0.5, 0.07, [0, -0.16, 0.02], { c: 0x565d63 }); f.cyl('brass', 0.022, 0.022, 0.42, [0, -0.52, 0], { seg: 8 }); for (let k = 0; k < 4; k++) f.ring('brass', 0.034, 0.01, [0, -0.4 - k * 0.07, 0], { r: [Math.PI / 2, 0, 0], seg: 8, rs: 4 });
      f.box('cloth', 0.045, 0.16, 0.06, [0, 0.14, 0.05], { c: LEATHER }); f.box('glow', 0.02, 0.1, 0.02, [0.03, -0.2, 0.02], { c: 0x5aa2ff, k: 2.5 });
    }));
    this.muzzle = new THREE.Object3D(); this.muzzle.position.set(0, -0.76, 0); this.gun.add(this.muzzle);
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  respawnOn(i) {
    const c = this.train.cars[i]; const zc = c.z || 0;
    this.body.x = 0; this.body.z = zc + c.anchors[1].z; this.body.y = c.anchors[1].y; this.body.vx = this.body.vy = this.body.vz = 0; this.body.grounded = true;
    Object.assign(this.prev, { x: this.body.x, y: this.body.y, z: this.body.z });
    this.state = 'foot'; this.turret = null; this.hp = 100; this.hurtT = 0; this.invuln = 1.5; if (this.coat) this.coat.ready = false;
  }
  damage(n) {
    if (this.invuln > 0 || this.state === 'down' || !(n > 0)) return false;
    this.hp -= this.state === 'turret' ? n * 0.5 : n; this.hurtT = 5; this.emit('hurt', { n });
    if (this.hp <= 0) { this.hp = 0; this.dismount(); this.state = 'down'; this.downT = 3; this.emit('down', {}); }
    return true;
  }
  dismount() {
    if (!this.turret) return;
    const t = this.turret; t.manned = false; this.turret = null; this.state = 'foot';
    const c = t.car; this.body.x = 1.6; this.body.z = c.z + c.zOff + 1.2; this.body.y = t.seatY; this.body.vx = this.body.vy = this.body.vz = 0; this.body.grounded = true;
    Object.assign(this.prev, { x: this.body.x, y: this.body.y, z: this.body.z });
    this.emit('dismount', {});
  }
  mount(t) { this.turret = t; t.manned = true; this.state = 'turret'; this.seat = 0; t.heat = Math.min(t.heat, 0.6); this.emit('mount', { turret: t }); }
  startZip(target, car, cost) {
    this.zip.from.set(this.body.x, this.body.y, this.body.z); this.zip.to.copy(target); this.zip.t = 0; this.zip.car = car; this.zip.rel = target.z - (car.z + car.zOff);
    this.zip.dur = clamp(this.zip.from.distanceTo(target) / 36, 0.22, 1.5); this.state = 'zip'; this.zipCd = 0.35; this.invuln = Math.max(this.invuln, 0.3); this.emit('zip', { cost });
  }
  /** Best anchor in the look direction, or null. */
  findAnchor(yaw, maxD = 56) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = null, bs = Infinity;
    for (const c of this.train.cars) {
      if (c.state !== 'on' && !(c.state === 'rolling' && c.t < 0.4)) continue;
      for (const an of c.anchors) {
        const z = c.z + c.zOff + an.z, dz = z - this.body.z, dx = -this.body.x, d = Math.hypot(dx, dz);
        if (d < 4.5 || d > maxD) continue;
        const dot = (dx * fx + dz * fz) / d; if (dot < 0.35) continue;
        const s = d * (1.4 - dot); if (s < bs) { bs = s; best = { z, y: an.y, car: c, d }; }
      }
    }
    return best;
  }
  rescue(cost) {
    let best = null, bd = 1e9;
    for (const c of this.train.cars) { if (c.state !== 'on') continue; for (const an of c.anchors) { const d = Math.abs(c.z + an.z - this.body.z); if (d < bd) { bd = d; best = { z: c.z + an.z, y: an.y, car: c }; } } }
    if (!best) { this.hp = 0; this.state = 'down'; this.downT = 3; this.emit('down', {}); return; }
    this.startZip(_a.set(0, best.y, best.z), best.car, cost);
    this.hp = Math.max(1, this.hp - cost); this.hurtT = 4; this.emit('tether', {});
  }
  /** Fixed step. ctx: {input, consist, turrets, pods, speed} */
  step(dt, ctx) {
    const b = this.body, inp = ctx.input;
    Object.assign(this.prev, { x: b.x, y: b.y, z: b.z });
    this.invuln = Math.max(0, this.invuln - dt); this.hurtT = Math.max(0, this.hurtT - dt); this.zipCd = Math.max(0, this.zipCd - dt); this.dashCd = Math.max(0, this.dashCd - dt); this.fireCd = Math.max(0, this.fireCd - dt);
    if (this.hurtT <= 0 && this.state !== 'down') this.hp = Math.min(100, this.hp + 9 * dt);
    if (this.state === 'down') {
      this.downT -= dt;
      if (this.downT <= 0) { let tail = 0; for (const c of this.train.cars) if (c.state === 'on') tail = c.i; this.respawnOn(Math.min(2, tail)); this.emit('respawn', {}); }
      return;
    }
    if (this.state === 'turret') {
      const t = this.turret;
      if (t.car.state !== 'on') { this.dismount(); this.invuln = 0.8; return; }
      if (inp.took('use') || inp.took('jump')) this.dismount();
      return;
    }
    // Carry: standing on a car that is sliding away moves you with it.
    const under = this.train.carAt(b.z);
    if (under && under.state === 'rolling' && b.grounded) b.z += under.vz * dt;
    if (this.state === 'zip') {
      const z = this.zip; z.t += dt / z.dur; const tz = z.car.z + z.car.zOff + z.rel, k = smooth(z.t);
      b.x = lerp(z.from.x, z.to.x, k); b.z = lerp(z.from.z, tz, k); b.y = lerp(z.from.y, z.to.y, k) + Math.sin(k * Math.PI) * Math.min(2.6, z.dur * 3.2);
      this.face = damp(this.face, Math.atan2(-(z.to.x - z.from.x), -(tz - z.from.z)), 12, dt);
      if (z.t >= 1) { this.state = 'foot'; b.y = z.to.y; b.vx = 0; b.vy = 0; b.vz = Math.sign(tz - z.from.z) * 4; b.grounded = true; this.land = 0.6; this.airDash = true; this.emit('land', { impact: 6 }); }
      return;
    }
    if (this.state === 'mantle') {
      const m = this.mantle; m.t += dt / 0.2; const k = clamp(m.t, 0, 1), zo = m.car ? m.car.z + m.car.zOff - m.z0 : 0;
      b.y = lerp(m.from.y, m.to.y + 0.02, Math.min(1, k * 1.6)); b.x = lerp(m.from.x, m.to.x, smooth(clamp(k * 1.5 - 0.5, 0, 1))); b.z = lerp(m.from.z, m.to.z + zo, smooth(clamp(k * 1.5 - 0.5, 0, 1)));
      if (m.t >= 1) { this.state = 'foot'; b.y = m.to.y; b.grounded = true; b.vy = 0; this.airDash = true; b.vz = clamp(b.vz, -5, 5); }
      return;
    }
    // --- on foot ---
    const mx = inp.axis('right', 'left'), mz = inp.axis('back', 'fwd'), len = Math.hypot(mx, mz) || 1;
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw), wx = (mx * cy + mz * sy) / len, wz = (-mx * sy + mz * cy) / len, moving = mx || mz;
    const head = wz < -0.3 ? 0.93 : wz > 0.3 ? 1.06 : 1, top = 8.4 * head;
    if (this.dashT > 0) { this.dashT -= dt; }
    else {
      const acc = b.grounded ? 60 : 22, tx = moving ? wx * top : 0, tz = moving ? wz * top : 0, dx = tx - b.vx, dz = tz - b.vz, dl = Math.hypot(dx, dz), st = Math.min(dl, acc * dt);
      if (dl > 1e-4 && (moving || b.grounded)) { b.vx += (dx / dl) * st; b.vz += (dz / dl) * st; }
      b.vy -= 22 * dt; if (!b.grounded && b.vy > 0 && !inp.down.has('jump')) b.vy -= 16 * dt;
    }
    this.coyote = b.grounded ? 0.16 : Math.max(0, this.coyote - dt);
    if (inp.took('jump')) this.buf.jump = 0.14; else this.buf.jump = Math.max(0, this.buf.jump - dt);
    if (this.buf.jump > 0) {
      if (this.coyote > 0) { b.vy = 8.7; b.grounded = false; this.coyote = 0; this.buf.jump = 0; this.emit('jump', {}); }
      else if (this.airDash && this.dashCd <= 0) { // magnetic dash with homing
        this.buf.jump = 0; this.airDash = false; this.dashCd = 0.5; this.dashT = 0.26; this.invuln = 0.26;
        let dx = moving ? wx : -sy, dz = moving ? wz : -cy;
        const led = findLedge(ctx.boxes, b.x + dx * 4, b.y, b.z + dz * 4, dx, dz, 4.2); if (led) { const lx = led.x - b.x, lz = led.z - b.z, l = Math.hypot(lx, lz) || 1; dx = lx / l; dz = lz / l; b.vy = Math.max(3, (led.y - b.y) * 4.5); } else b.vy = 2.6;
        b.vx = dx * 17; b.vz = dz * 17; this.emit('dash', {});
      }
    }
    if (inp.took('zip') && this.zipCd <= 0) { const an = this.findAnchor(this.yaw); if (an) { this.startZip(_a.set(0, an.y, an.z), an.car, 0); return; } this.emit('noAnchor', {}); }
    const r = moveBody(b, ctx.boxes, dt, { dirX: moving ? wx : 0, dirZ: moving ? wz : 0, climb: true, lateral: 2.38 });
    if (r.landed) { this.land = clamp(r.impact / 12, 0.2, 1); this.airDash = true; this.emit('land', { impact: r.impact }); }
    if (r.ledge && this.state === 'foot') {
      this.mantle.t = 0; this.mantle.from.set(b.x, b.y, b.z); this.mantle.to.set(r.ledge.x, r.ledge.y, r.ledge.z); this.mantle.car = this.train.carAt(r.ledge.z); this.mantle.z0 = this.mantle.car ? this.mantle.car.z + this.mantle.car.zOff : 0;
      this.state = 'mantle'; this.dashT = 0; this.emit('mantle', {}); return;
    }
    if (b.y < -1.2) { this.rescue(12); return; }
    if (under && under.state === 'fall' && !b.grounded && b.y < 1) { this.rescue(20); return; }
    if (under && under.state === 'rolling' && under.t > under.derailAt - 0.35) { this.rescue(8); return; }
    if (Math.hypot(b.vx, b.vz) > 0.6 && this.dashT <= 0) this.face += angDelta(this.face, Math.atan2(-b.vx, -b.vz)) * (1 - Math.exp(-12 * dt));
    if (inp.fire) this.face += angDelta(this.face, this.yaw) * (1 - Math.exp(-20 * dt));
  }
  shoot(dt, aimPoint) {
    if (this.state !== 'foot' || this.fireCd > 0) return;
    this.fireCd = 0.135; this.recoil = 1; this.muzzle.getWorldPosition(_a); if (!Number.isFinite(_a.x)) return;
    _b.copy(aimPoint).sub(_a).normalize();
    this.fx.fire({ kind: 'carbine', p: _a, v: _c.copy(_b).multiplyScalar(420), life: 0.5, dmg: 10, len: 4, w: 0.045, color: [2.2, 4.2, 8] });
    this.fx.muzzle(_a, _b, 0.6, 2, 4, 8); this.emit('carbine', {});
  }
  /** Per-frame visuals. alpha interpolates the fixed step. */
  render(dt, alpha, speedKmh, aimPitch) {
    const b = this.body, v = speedKmh / 3.6;
    if (this.state === 'turret' && this.turret) {
      this.seat = Math.min(1, this.seat + dt / 0.3); this.turret.seatWorld(this.world); this.face = this.turret.yawWorld;
    } else {
      const jump = Math.abs(b.z - this.prev.z) > 3 ? 1 : alpha;
      this.train.toWorld(lerp(this.prev.x, b.x, jump), lerp(this.prev.y, b.y, jump), lerp(this.prev.z, b.z, jump), this.world);
    }
    this.root.position.copy(this.world); this.root.visible = this.state !== 'down' || this.downT > 2.2; this.coat.visible = this.root.visible;
    const spd = this.state === 'foot' && b.grounded ? Math.hypot(b.vx, b.vz) : 0, prevRun = this.run; this.run = damp(this.run, clamp(spd / 8, 0, 1), 10, dt);
    this.phase += spd * dt * 1.42; this.land = Math.max(0, this.land - dt * 3.2); this.recoil = Math.max(0, this.recoil - dt * 9);
    const accel = (this.run - prevRun) / Math.max(dt, 1e-3); this.lean = damp(this.lean, clamp(this.run * 0.28 + accel * 0.02, -0.2, 0.5), 8, dt);
    const s = Math.sin(this.phase), c = Math.cos(this.phase), R = this.run, air = this.state === 'zip' || this.state === 'mantle' || !b.grounded ? 1 : 0, t = this.time = (this.time || 0) + dt;
    const car = this.train.carAt(b.z); this.root.rotation.set(0, this.face, 0, 'YXZ'); if (car) { this.root.rotation.z = car.group.rotation.z * 0.5; }
    const fold = (x) => Math.pow(Math.max(0, x), 1.5), amp = 0.74 * R, idle = 1 - R;
    const pose = { hy: 0.92 + (Math.abs(c) * 0.06 - 0.03) * R - this.land * 0.16 - idle * 0.06, tl: -s * amp - 0.2 * R, tr: s * amp - 0.2 * R, kl: fold(c) * 1.75 * R + (0.24 + Math.max(0, -s) * 0.18) * R + 0.12 * idle + this.land * 0.6, kr: fold(-c) * 1.75 * R + (0.24 + Math.max(0, s) * 0.18) * R + 0.12 * idle + this.land * 0.6, lean: -this.lean - this.land * 0.2, ua: 0.15 };
    if (idle > 0.1) { pose.tl -= 0.16 * idle + this.land * 0.4; pose.tr += 0.1 * idle - this.land * 0.4; pose.lean -= 0.16 * idle; } // braced into the headwind
    let hipYaw = s * 0.16 * R, armL = s * 0.9 * R + 0.15, armR = -s * 0.9 * R + 0.15, elL = -1.1 * R - 0.35, elR = -1.1 * R - 0.35, rollL = -0.12, rollR = 0.12;
    if (air) { pose.tl = -0.9; pose.kl = 1.2; pose.tr = 0.35; pose.kr = 0.7; pose.lean = -0.25; armL = -0.4; rollL = -0.9; armR = 0.5; rollR = 0.5; hipYaw = 0; }
    if (this.state === 'zip') { armL = -2.7; rollL = -0.05; elL = -0.1; pose.lean = -0.75; pose.tl = 0.5; pose.tr = 0.75; pose.kl = 0.5; pose.kr = 0.8; }
    if (this.state === 'mantle') { armL = -2.4; armR = -2.4; elL = elR = -0.9; pose.lean = -0.5; }
    if (this.dashT > 0) { pose.lean = -0.95; pose.tl = 0.6; pose.tr = 0.2; armL = 0.8; armR = 0.8; }
    if (this.state === 'turret') { const k = this.seat; pose.hy = lerp(0.92, 0.62, k); pose.tl = -1.35; pose.tr = -1.35; pose.kl = 1.4; pose.kr = 1.4; pose.lean = -0.15; armL = -1.25; armR = -1.25; elL = elR = -0.5; rollL = 0.15; rollR = -0.15; hipYaw = 0; }
    if (this.state === 'down') { pose.lean = -1.4; pose.hy = 0.35; }
    const aiming = this.state === 'foot' && (this.fireHeld || this.recoil > 0) && this.dashT <= 0;
    this.aimK = damp(this.aimK || 0, aiming ? 1 : 0, 14, dt);
    if (this.aimK > 0.01) { const k = this.aimK; armR = lerp(armR, -1.5 - aimPitch + pose.lean - this.recoil * 0.1, k); elR = lerp(elR, -0.06, k); rollR = lerp(rollR, -0.1, k); armL = lerp(armL, -1.3 - aimPitch + pose.lean, k); elL = lerp(elL, -0.55, k); rollL = lerp(rollL, 0.5, k); hipYaw *= 1 - k * 0.6; }
    const D = (g, x, y, z, r = 18) => { g.rotation.x = damp(g.rotation.x, x, r, dt); g.rotation.y = damp(g.rotation.y, y, r, dt); g.rotation.z = damp(g.rotation.z, z, r, dt); };
    this.hips.position.y = damp(this.hips.position.y, pose.hy, 20, dt); D(this.hips, pose.lean * 0.35, hipYaw, 0); D(this.torso, pose.lean * 0.65, -hipYaw * 1.9, 0);
    D(this.head, -pose.lean * 0.9 + (this.aimK > 0.5 ? aimPitch * 0.5 : 0), hipYaw * 0.9 + (this.state === 'foot' ? clamp(angDelta(this.face, this.yaw), -0.9, 0.9) * 0.7 : 0), 0);
    // Poses above use negative = forward; this rig faces -Z, where a positive X rotation swings a hanging limb forward.
    D(this.legL.u, -pose.tl, 0, 0, 26); D(this.legR.u, -pose.tr, 0, 0, 26); D(this.legL.l, -pose.kl, 0, 0, 26); D(this.legR.l, -pose.kr, 0, 0, 26);
    D(this.legL.ft, clamp((pose.tl + pose.kl) * 0.8, -0.5, 0.7), 0, 0, 26); D(this.legR.ft, clamp((pose.tr + pose.kr) * 0.8, -0.5, 0.7), 0, 0, 26);
    D(this.armL.u, -armL, 0, rollL); D(this.armL.l, -elL, 0, 0); D(this.armR.u, -armR, 0, rollR, 24); D(this.armR.l, -elR, 0, 0, 24);
    this.root.updateMatrixWorld(true);
    // Coat wind: headwind plus the runner's own motion.
    this.velW.copy(this.world).sub(this.lastW).multiplyScalar(1 / Math.max(dt, 1e-3)); this.lastW.copy(this.world); if (this.velW.lengthSq() > 3000) { this.velW.set(0, 0, 0); this.coat.ready = false; }
    this.wind.set(-this.velW.x * 2.2, -this.velW.y * 1.4 + 2, v * 1.35 - this.velW.z * 2.2);
    const S = this.spheres, put = (i, g, x, y, z, r) => { _d.set(x, y, z).applyMatrix4(g.matrixWorld); S[i].x = _d.x; S[i].y = _d.y; S[i].z = _d.z; S[i].r = r; };
    put(0, this.hips, 0, 0, 0, 0.2); put(1, this.legL.u, 0, -0.2, 0, 0.12); put(2, this.legR.u, 0, -0.2, 0, 0.12); put(3, this.legL.l, 0, -0.15, 0, 0.1); put(4, this.legR.l, 0, -0.15, 0, 0.1);
    if (this.root.visible) this.coat.update(dt, this.torso.matrixWorld, S, this.wind, v);
    if (this.state === 'zip') { _a.set(-0.06, -0.3, 0).applyMatrix4(this.armL.l.matrixWorld); this.train.toWorld(this.zip.to.x, this.zip.to.y + 1.2, this.zip.car.z + this.zip.car.zOff + this.zip.rel, _b); this.fx.arcs.add(_a, _b, 0.035, 0.12, 0.05, 2.6, 1.9, 0.8); this.fx.arcHit(_b); }
  }
}

// ---------------- Turrets ----------------
export const TURRET_STATS = {
  FLAK: { name: 'Twin Rotary Flak', speed: 300, drop: 9.81, slew: 5.2, zoom: 36, hint: 'Hold to fire. Right-click tightens the cone.' },
  RAILGUN: { name: 'Tesla Railgun', speed: 900, drop: 0, slew: 3.4, zoom: 20, hint: 'Click to fire. Hold right-click to zoom and overcharge.' },
  TESLA: { name: 'Arc-Lightning', speed: 600, drop: 0, slew: 8, zoom: 48, hint: 'Hold to arc. Right-click spends 50 charge on a nova.' },
};
export const ARC_RANGE = 105;

export class Turret {
  constructor(id, car, mats, fx) {
    this.id = id; this.car = car; this.fx = fx; this.stats = TURRET_STATS[id]; this.mount = MOUNTS[id]; this.seatY = id === 'TESLA' ? 3.4 : 1.8;
    this.manned = false; this.yaw = 0; this.pitch = 0.05; this.heat = 0; this.locked = false; this.cd = 0; this.charge = 0; this.spin = 0; this.side = 0; this.kick = 0; this.tick = 0; this.yawWorld = 0;
    this.yawG = new THREE.Group(); this.yawG.position.set(0, this.mount.y, 0); car.group.add(this.yawG);
    this.pitchG = new THREE.Group(); this.yawG.add(this.pitchG); this.muzzles = [];
    const base = new Forge(), gun = new Forge(), B = 0xffffff, I = 0x9aa3aa, D = 0x5d656c;
    if (id === 'TESLA') {
      base.cyl('iron', 0.95, 1.05, 0.5, [0, 0.2, 0], { seg: 18, c: I }); base.ring('brass', 0.98, 0.06, [0, 0.44, 0], { r: [Math.PI / 2, 0, 0], seg: 26 });
      for (const s of [-1, 1]) base.box('iron', 0.2, 1.0, 0.5, [s * 0.62, 0.8, 0], { c: I });
      base.box('cloth', 0.6, 0.1, 0.5, [0, 0.0, 1.5], { c: 0x3b2b22 }); base.box('iron', 0.7, 0.1, 1.2, [0, -0.15, 1.2], { c: D });
      gun.lathe('iron', [[0.5, -0.4], [0.42, 0.2], [0.34, 1.0], [0.28, 1.7]], [0, 0, 0], { seg: 16, r: [-0.5, 0, 0], c: D });
      for (let k = 0; k < 9; k++) gun.ring('brass', 0.5 - k * 0.025, 0.05, [0, Math.cos(0.5) * (-0.1 + k * 0.19), -Math.sin(0.5) * (-0.1 + k * 0.19)], { r: [Math.PI / 2 - 0.5, 0, 0], seg: 22, rs: 5 });
      gun.ring('brass', 0.62, 0.2, [0, 1.62, -0.88], { r: [Math.PI / 2 - 0.5, 0, 0], seg: 26, rs: 10 }); gun.ball('brass', 0.3, [0, 1.8, -0.98], { seg: 14 }); gun.ball('glow', 0.14, [0, 2.08, -1.14], { c: 0x7ab8ff, k: 5, seg: 10 });
      for (const s of [-1, 1]) { gun.strut('brass', [s * 0.3, 1.5, -0.9], [s * 0.42, 1.5, -2.0], 0.05, {}); gun.ball('glow', 0.09, [s * 0.42, 1.5, -2.05], { c: 0x7ab8ff, k: 5, seg: 8 }); }
      this.pitchG.position.y = 0.9; this.muzzleAt(0, 1.6, -2.0);
    } else if (id === 'RAILGUN') {
      base.cyl('iron', 1.1, 1.25, 0.5, [0, 0.2, 0], { seg: 22, c: I }); base.ring('brass', 1.12, 0.06, [0, 0.44, 0], { r: [Math.PI / 2, 0, 0], seg: 28 });
      for (const s of [-1, 1]) { base.extrude('iron', (() => { const sh = new THREE.Shape(); sh.moveTo(-0.9, 0); sh.lineTo(-0.4, 1.3); sh.lineTo(0.4, 1.3); sh.lineTo(1.0, 0); return sh; })(), 0.16, [s * 0.72, 0.4, 0], { r: [0, Math.PI / 2, 0], c: I }); base.ring('brass', 0.24, 0.05, [s * 0.82, 1.35, 0], { r: [0, Math.PI / 2, 0], seg: 16 }); }
      base.box('iron', 1.7, 1.15, 0.14, [0, 1.0, -0.95], { c: 0x7c868e }); base.frame('brass', lancet(0.7, 0.4, 6), 0.06, 0.2, [0, 0.55, -0.98], {});
      base.box('cloth', 0.6, 0.12, 0.5, [0, 0.3, 1.5], { c: 0x3b2b22 }); base.box('iron', 0.8, 0.12, 1.4, [0, 0.12, 1.1], { c: D });
      for (const s of [-1, 1]) { gun.box('iron', 0.16, 0.42, 5.4, [s * 0.2, 0, -2.4], { c: 0x7f8c99 }); gun.box('glow', 0.03, 0.1, 5.2, [s * 0.1, 0, -2.4], { c: 0x5aa2ff, k: 1.8 }); for (let k = 0; k < 7; k++) gun.frame('brass', lancet(0.5, 0.1, 4, 0.7).map(([x, y]) => [s * (0.2 + y * 0.5), x]), 0.06, 0.1, [0, 0, -0.6 - k * 0.65], {}); }
      gun.box('iron', 0.9, 0.7, 1.6, [0, 0, 0.5], { c: I }); gun.cyl('brass', 0.2, 0.2, 1.3, [0.5, 0.35, 0.4], { r: [Math.PI / 2, 0, 0], seg: 12 }); gun.cyl('brass', 0.2, 0.2, 1.3, [-0.5, 0.35, 0.4], { r: [Math.PI / 2, 0, 0], seg: 12 });
      for (let k = 0; k < 4; k++) gun.ring('glow', 0.25, 0.03, [0.5, 0.35, k * 0.3], { c: 0x5aa2ff, k: 2.4, seg: 14, rs: 4 }), gun.ring('glow', 0.25, 0.03, [-0.5, 0.35, k * 0.3], { c: 0x5aa2ff, k: 2.4, seg: 14, rs: 4 });
      this.pitchG.position.y = 1.35; this.muzzleAt(0, 0, -5.2);
    } else {
      base.cyl('iron', 1.1, 1.25, 0.5, [0, 0.2, 0], { seg: 22, c: I }); base.ring('brass', 1.12, 0.06, [0, 0.44, 0], { r: [Math.PI / 2, 0, 0], seg: 28 });
      for (const s of [-1, 1]) base.box('iron', 0.18, 1.2, 0.7, [s * 0.52, 0.9, 0.1], { c: I });
      base.box('cloth', 0.6, 0.12, 0.5, [0, 0.3, 1.5], { c: 0x3b2b22 }); base.box('iron', 0.8, 0.12, 1.4, [0, 0.12, 1.1], { c: D });
      for (const s of [-1, 1]) { base.box('iron', 0.5, 0.8, 1.1, [s * 1.02, 0.75, 0.4], { c: 0x6f6252, uv: 1 }); base.box('brass', 0.54, 0.06, 1.14, [s * 1.02, 1.16, 0.4], {}); }
      gun.box('iron', 0.9, 0.3, 0.9, [0, 0, 0.3], { c: I }); gun.box('iron', 1.9, 0.75, 0.1, [0, 0.12, -0.45], { c: 0x7c868e });
      this.barrels = [];
      for (const s of [-1, 1]) {
        const bf = new Forge(); for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; bf.cyl('iron', 0.045, 0.05, 2.9, [Math.cos(a) * 0.15, Math.sin(a) * 0.15, -1.6], { r: [Math.PI / 2, 0, 0], seg: 7, c: 0xb9c0c5 }); }
        for (const z of [-0.6, -1.8, -2.9]) bf.cyl('brass', 0.23, 0.23, 0.12, [0, 0, z], { r: [Math.PI / 2, 0, 0], seg: 16 }); bf.cyl('iron', 0.3, 0.3, 0.8, [0, 0, 0.1], { r: [Math.PI / 2, 0, 0], seg: 14, c: D });
        const g = bf.build(mats); g.position.set(s * 0.62, 0.05, -0.2); this.pitchG.add(g); this.barrels.push(g); this.muzzleAt(s * 0.62, 0.05, -3.3);
      }
      this.pitchG.position.y = 1.3;
    }
    this.yawG.add(base.build(mats)); this.gunMesh = gun.build(mats); this.pitchG.add(this.gunMesh);
  }
  muzzleAt(x, y, z) { const o = new THREE.Object3D(); o.position.set(x, y, z); this.pitchG.add(o); this.muzzles.push(o); }
  pivot(out) { return this.pitchG.getWorldPosition(out); }
  seatWorld(out) { out.set(0, this.id === 'TESLA' ? -0.5 : -0.25, 1.45); this.yawG.localToWorld(out); return out; }
  get alive() { return this.car.state === 'on'; }
  reset() { this.manned = false; this.heat = 0; this.locked = false; this.charge = 0; this.cd = 0; this.yaw = 0; this.pitch = 0.05; }
  /** Slew toward a world direction. */
  slew(dt, dir) {
    _q.copy(this.car.group.quaternion).invert(); _a.copy(dir).applyQuaternion(_q);
    const ty = Math.atan2(-_a.x, -_a.z), tp = Math.asin(clamp(_a.y, -1, 1)), r = this.stats.slew * dt;
    this.yaw += clamp(angDelta(this.yaw, ty), -r, r) + angDelta(this.yaw, ty) * (1 - Math.exp(-6 * dt)) * 0.5; this.pitch += clamp(clamp(tp, this.id === 'TESLA' ? -0.9 : -0.35, 1.4) - this.pitch, -r, r);
  }
  update(dt) {
    this.cd = Math.max(0, this.cd - dt); this.kick = damp(this.kick, 0, 9, dt);
    this.heat = Math.max(0, this.heat - dt * (this.id === 'FLAK' ? 0.3 : 0.26)); if (this.locked && this.heat < 0.3) this.locked = false;
    if (!this.manned) { this.yaw = damp(this.yaw, 0, 1, dt); this.pitch = damp(this.pitch, 0.08, 1, dt); this.charge = 0; this.spin = damp(this.spin, 0, 2, dt); }
    this.yawG.rotation.y = this.yaw; this.pitchG.rotation.x = this.id === 'TESLA' ? this.pitch * 0.55 : this.pitch; this.gunMesh.position.z = this.kick * (this.id === 'RAILGUN' ? 0.9 : 0.1);
    if (this.barrels) for (const b of this.barrels) { b.rotation.z += this.spin * dt; b.position.z = -0.2 + this.kick * 0.15; }
    this.yawWorld = this.car.group.rotation.y + this.yaw;
  }
}

/** Runs the manned turret: lead solutions, pips, soft magnetism and fire. */
export class Gunnery {
  constructor(fx) { this.fx = fx; this.lead = { x: 0, y: 0, z: 0, t: 0 }; this.best = null; this.bestLead = new THREE.Vector3(); this.locked = false; this.o = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.aimD = 220; this.p = new THREE.Vector3(); this.list = []; }
  /** Project pips for every live contact. camPos/camDir = the crosshair ray. */
  solve(t, contacts, camPos, camDir, markers) {
    this.best = null; this.locked = false; let bestDot = Math.cos(0.14); t.pivot(this.o); this.list.length = 0;
    for (const e of contacts) {
      if (e.dead || e.noAim) continue;
      const d = Math.hypot(e.p.x - this.o.x, e.p.y - this.o.y, e.p.z - this.o.z);
      if (d > 620 || (t.id === 'TESLA' && d > ARC_RANGE + 60)) continue;
      if (!leadPoint(this.o, e.p, e.v, e.acc || null, t.stats.speed, t.stats.drop, this.lead)) continue;
      _a.set(this.lead.x, this.lead.y, this.lead.z).sub(camPos); const L = _a.length(); _a.multiplyScalar(1 / L);
      const dot = _a.dot(camDir); if (dot < 0.3) continue;
      const far = clamp(1 - (d - 320) / 300, 0.25, 1), inRange = t.id !== 'TESLA' || d < ARC_RANGE;
      markers.add(this.lead.x, this.lead.y, this.lead.z, 0.021, MARK.PIP, far * (inRange ? 1 : 0.35));
      if (dot > bestDot) { bestDot = dot; this.best = e; this.bestLead.set(this.lead.x, this.lead.y, this.lead.z); }
    }
    if (this.best) {
      this.locked = bestDot > Math.cos(0.026); this.aimD = this.bestLead.distanceTo(camPos);
      if (this.locked) markers.add(this.bestLead.x, this.bestLead.y, this.bestLead.z, 0.03, MARK.LOCK, 1);
    } else this.aimD = damp(this.aimD, 240, 4, 1 / 60);
    // Barrel direction: converge on the crosshair at the solved range, with gentle magnetism onto a locked pip.
    this.p.copy(camPos).addScaledVector(camDir, this.aimD); if (this.locked) this.p.lerp(this.bestLead, 0.5);
    this.dir.copy(this.p).sub(this.o).normalize();
  }
  /** ctx: {fire, fireEdge, alt, altEdge, altUp, consist, contacts, targets, hit, emit} */
  operate(t, dt, ctx) {
    const rate = ctx.consist.fireRate, fx = this.fx;
    if (t.id === 'FLAK') {
      t.spin = damp(t.spin, ctx.fire && !t.locked ? 34 : 0, 5, dt);
      if (ctx.fire && !t.locked && t.cd <= 0 && t.spin > 8) {
        t.cd = 0.062 / rate; t.side ^= 1; const mz = t.muzzles[t.side]; mz.getWorldPosition(_a); const sp = ctx.alt ? 0.0035 : 0.009;
        _b.copy(this.dir); _b.x += (Math.random() - 0.5) * sp; _b.y += (Math.random() - 0.5) * sp; _b.z += (Math.random() - 0.5) * sp; _b.normalize();
        // Converge both barrels on the aim point.
        _c.copy(this.p).sub(_a).normalize().lerp(_b, 0.5).normalize();
        fx.fire({ kind: 'flak', p: _a, v: _d.copy(_c).multiplyScalar(t.stats.speed), life: 0.95, dmg: 10, drop: t.stats.drop, len: 5, w: 0.075, fuse: 2.0, splash: 4.6, color: [8, 4.2, 1.3] });
        fx.muzzle(_a, _c, 1.1, 8, 4, 1.2); t.heat += 0.0235; t.kick = 1; fx.shake.add(0.045); fx.shake.kick(0, 0.12, 0.35); ctx.emit('flak');
        if (t.heat >= 1) { t.locked = true; ctx.emit('overheat'); fx.steam(_a.x, _a.y, _a.z, 0, 6, 4, 2); }
      }
    } else if (t.id === 'RAILGUN') {
      if (ctx.alt && t.cd <= 0) { const was = t.charge; t.charge = Math.min(1, t.charge + (dt / 1.25) * rate); if (was < 1 && t.charge >= 1) ctx.emit('charged'); } else if (!ctx.alt) t.charge = Math.max(0, t.charge - dt * 1.5);
      if (ctx.fireEdge && t.cd <= 0) {
        const oc = t.charge; t.charge = 0; t.cd = (1.0 + oc * 0.35) / rate; t.kick = 1; t.heat = Math.min(0.95, t.heat + 0.12); t.muzzles[0].getWorldPosition(_a); _b.copy(this.p).sub(_a).normalize();
        fx.fire({ kind: 'slug', p: _a, v: _c.copy(_b).multiplyScalar(t.stats.speed), life: 0.8, dmg: 95 + 190 * oc, pierce: 1 + Math.round(oc * 3), len: 22, w: 0.1 + oc * 0.1, color: [2.4 + oc * 2, 4.4 + oc * 2, 9] });
        fx.arcs.add(_c.copy(_a).addScaledVector(_b, 3), _d.copy(_a).addScaledVector(_b, 340), 0.045 + oc * 0.07, 0, 0.3, 1, 1.9, 3.6); fx.arcs.add(_c, _d, 0.02, 0.05, 0.45, 2, 3.4, 6);
        fx.muzzle(_a, _b, 1.6 + oc, 1.6, 2.8, 4.8); fx.light(_a.x, _a.y, _a.z, 0x7ab8ff, 320, 0.2, 60); fx.shake.add(0.28 + oc * 0.3); fx.shake.kick(0, 0.8, 2.6 + oc * 2); ctx.emit('rail', { oc });
      }
    } else {
      t.tick -= dt; t.muzzles[0].getWorldPosition(_a);
      if (ctx.fire && !t.locked) {
        t.heat += dt * 0.46; if (t.heat >= 1) { t.locked = true; ctx.emit('overheat'); }
        if (t.tick <= 0) {
          t.tick = 0.085 / rate; let target = null, bd = Math.cos(0.11);
          for (const e of ctx.contacts) { if (e.dead) continue; _c.copy(e.p).sub(_a); const L = _c.length(); if (L > ARC_RANGE) continue; const dt2 = _c.multiplyScalar(1 / L).dot(this.dir); if (dt2 > bd) { bd = dt2; target = e; } }
          if (target) {
            let from = _a, cur = target, dmg = 11; const seen = this.list; seen.length = 0;
            for (let hop = 0; hop < 4 && cur; hop++) {
              seen.push(cur); fx.arcs.add(from, cur.p, 0.09 - hop * 0.015, 0.55, 0.11, 3.2, 6, 13); fx.arcs.add(from, cur.p, 0.035, 0.9, 0.09, 6, 9, 14); fx.arcHit(cur.p); ctx.hit(cur, dmg, 'arc'); dmg *= 0.65;
              let nx = null, nd = 30; for (const e of ctx.contacts) { if (e.dead || seen.includes(e)) continue; const d = e.p.distanceTo(cur.p); if (d < nd) { nd = d; nx = e; } } from = cur.p; cur = nx;
            }
            fx.light(target.p.x, target.p.y, target.p.z, 0x7ab8ff, 260, 0.1, 40);
          } else { _b.copy(_a).addScaledVector(this.dir, 26 + Math.random() * 18); _b.x += (Math.random() - 0.5) * 7; _b.y += (Math.random() - 0.5) * 7; fx.arcs.add(_a, _b, 0.05, 0.8, 0.09, 2, 4, 9); }
          fx.muzzle(_a, this.dir, 0.8, 3, 6, 12); fx.shake.add(0.03); ctx.emit('arc');
        }
      }
      if (ctx.altEdge && ctx.consist.arc >= 50 && t.cd <= 0) {
        ctx.consist.arc -= 50; t.cd = 0.8; fx.light(_a.x, _a.y, _a.z, 0x7ab8ff, 2200, 0.6, 120); fx.shake.add(0.5); let n = 0;
        for (const e of ctx.contacts) { if (e.dead) continue; const d = e.p.distanceTo(_a); if (d > 95) continue; if (n++ < 14) { fx.arcs.add(_a, e.p, 0.14, 0.5, 0.35, 4, 7, 14); fx.arcHit(e.p); } ctx.hit(e, 85, 'nova'); }
        for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; _b.set(_a.x + Math.cos(a) * 40, _a.y + Math.random() * 20, _a.z + Math.sin(a) * 40); fx.arcs.add(_a, _b, 0.07, 0.9, 0.3, 2, 4, 9); }
        ctx.emit('nova');
      }
    }
  }
}
