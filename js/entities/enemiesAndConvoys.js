// Interceptor drones, gunships and their missiles, saboteur pods, parallel war-trains, and the Dreadnought with its zeppelin.
import * as THREE from 'three';
import { Forge, lancet, shapeFrom } from '../core/forge.js';
import { sample } from '../core/track.js';
import { LINE_OFFSET } from '../world/viaductStreamer.js';
import { clamp, damp, lerp, smooth } from '../core/util.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const P = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 };
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[(Math.random() * a.length) | 0];
const E = 0x4a4f56, E2 = 0x2c3036, RUST = 0x6b3c2c;

// ---------- Models (built once, cloned) ----------
function droneModel(mats) {
  const f = new Forge();
  f.lathe('iron', [[0.02, -1.5], [0.28, -0.9], [0.42, -0.1], [0.34, 0.6], [0.14, 1.2], [0.02, 1.5]], [0, 0, 0], { r: [-Math.PI / 2, 0, 0], seg: 10, c: E });
  f.ball('glow', 0.17, [0, 0.02, -1.32], { c: 0xff1c30, k: 6, seg: 8 }); f.ring('iron', 0.24, 0.05, [0, 0.02, -1.2], { seg: 12, rs: 4, c: E2 });
  for (const s of [-1, 1]) { // ribbed, pointed wings
    const w = shapeFrom([[0, -0.5], [0.9, -0.75], [2.5, -0.1], [1.75, 0.08], [1.55, 0.6], [1.0, 0.3], [0.75, 0.95], [0, 0.6]]);
    f.add(new THREE.ExtrudeGeometry(w, { depth: 0.05, bevelEnabled: false }), 'iron', { p: [s * 0.25, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [s, 1, 1], c: E2 });
    for (let k = 0; k < 3; k++) f.strut('iron', [s * 0.3, 0.08, -0.4 + k * 0.4], [s * (2.4 - k * 0.5), 0.08, -0.1 + k * 0.32], 0.035, { c: E });
    f.cyl('iron', 0.2, 0.24, 0.9, [s * 0.75, 0, 0.5], { r: [Math.PI / 2, 0, 0], seg: 10, c: E }); f.cyl('glow', 0.16, 0.1, 0.1, [s * 0.75, 0, 0.98], { r: [Math.PI / 2, 0, 0], seg: 10, c: 0xff6a3c, k: 4.5 });
    f.strut('iron', [s * 0.35, -0.15, -0.2], [s * 0.35, -0.15, -1.5], 0.05, { c: E });
  }
  f.add(new THREE.ExtrudeGeometry(shapeFrom([[0, 0], [0.7, 0], [0.95, 0.9], [0.5, 0.5]]), { depth: 0.05, bevelEnabled: false }), 'iron', { p: [0, 0.2, 0.3], r: [0, -Math.PI / 2, 0], c: E2 });
  const g = f.build(mats, { receive: false }); g.scale.setScalar(1.15); return g;
}
function gunshipModel(mats) {
  const f = new Forge();
  f.box('iron', 2.2, 1.6, 5.2, [0, 0, 0], { c: E }); f.cone('iron', 1.35, 2.6, [0, 0, -3.8], { r: [-Math.PI / 2, 0, 0], seg: 4, c: E2 }); f.box('iron', 1.5, 1, 2.8, [0, 0.2, 3.6], { c: E2 });
  for (const s of [-1, 1]) {
    f.box('iron', 2.4, 0.2, 1.6, [s * 2.1, 0.3, 0.4], { c: E2 }); f.ring('iron', 1.35, 0.16, [s * 3.9, 0.3, 0.4], { r: [Math.PI / 2, 0, 0], seg: 22, c: E }); f.ring('glow', 1.15, 0.05, [s * 3.9, 0.2, 0.4], { r: [Math.PI / 2, 0, 0], seg: 22, rs: 4, c: 0xff6a3c, k: 2.2 });
    for (let k = 0; k < 4; k++) f.strut('iron', [s * 3.9 + Math.cos(k * 0.785) * 1.3, 0.3, 0.4 + Math.sin(k * 0.785) * 1.3], [s * 3.9 - Math.cos(k * 0.785) * 1.3, 0.3, 0.4 - Math.sin(k * 0.785) * 1.3], 0.06, { c: E2 });
    for (let k = 0; k < 3; k++) f.cyl('iron', 0.22, 0.22, 1.4, [s * 1.5, -0.8, -1 + k * 0.1 + k * 0.6], { r: [Math.PI / 2, 0, 0], seg: 8, c: RUST });
    f.add(new THREE.ShapeGeometry(shapeFrom(lancet(0.5, 0.3))), 'glow', { p: [s * 1.12, -0.2, -1.4], r: [0, (s * Math.PI) / 2, 0], c: 0xff1c30, k: 4 });
  }
  f.ball('glow', 0.3, [0, 0.35, -2.9], { c: 0xff1c30, k: 6, seg: 10 }); for (const x of [-0.5, 0, 0.5]) f.cone('iron', 0.14, 1.2 + (x === 0 ? 0.6 : 0), [x, 1.3, 0.6], { seg: 4, c: E2 });
  return f.build(mats, { receive: false });
}
function podModel(mats) {
  const f = new Forge();
  f.lathe('iron', [[0.02, -1.3], [0.55, -0.9], [0.78, -0.2], [0.78, 0.5], [0.45, 0.95], [0.02, 1.3]], [0, 0.5, 0], { seg: 10, c: RUST });
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.4; f.strut('iron', [Math.cos(a) * 0.6, 0.5, Math.sin(a) * 0.6], [Math.cos(a) * 1.25, 0.2, Math.sin(a) * 1.25], 0.09, { c: E2 }); f.strut('iron', [Math.cos(a) * 1.25, 0.2, Math.sin(a) * 1.25], [Math.cos(a) * 1.05, -0.75, Math.sin(a) * 1.05], 0.07, { c: E2, r1: 0.02 }); }
  f.ring('glow', 0.8, 0.07, [0, 0.6, 0], { r: [Math.PI / 2, 0, 0], c: 0xff1c30, k: 5, seg: 24, rs: 5 }); f.ring('glow', 0.6, 0.05, [0, 1.1, 0], { r: [Math.PI / 2, 0, 0], c: 0xff1c30, k: 5, seg: 24, rs: 5 }); f.cyl('glow', 0.2, 0.2, 0.2, [0, 1.8, 0], { c: 0xff1c30, k: 5, seg: 8 });
  return f.build(mats);
}
function missileModel(mats) { const f = new Forge(); f.cyl('iron', 0.16, 0.16, 1.4, [0, 0, 0], { r: [Math.PI / 2, 0, 0], seg: 8, c: RUST }); f.cone('glow', 0.17, 0.4, [0, 0, -0.9], { r: [-Math.PI / 2, 0, 0], seg: 8, c: 0xff2436, k: 4 }); for (let k = 0; k < 4; k++) f.box('iron', 0.5, 0.03, 0.3, [0, 0, 0.6], { r: [0, 0, (k * Math.PI) / 4], c: E2 }); f.cyl('glow', 0.12, 0.06, 0.2, [0, 0, 0.8], { r: [Math.PI / 2, 0, 0], seg: 8, c: 0xffa050, k: 7 }); return f.build(mats, { receive: false }); }
function bombModel(mats) { const f = new Forge(); f.lathe('iron', [[0.02, -1.1], [0.45, -0.7], [0.5, 0.1], [0.2, 0.8], [0.02, 0.9]], [0, 0, 0], { seg: 10, c: RUST }); f.ring('glow', 0.5, 0.06, [0, -0.2, 0], { r: [Math.PI / 2, 0, 0], c: 0xff1c30, k: 5, seg: 16, rs: 4 }); for (let k = 0; k < 4; k++) f.box('iron', 0.9, 0.5, 0.04, [0, 0.9, 0], { r: [0, (k * Math.PI) / 4, 0], c: E2 }); return f.build(mats); }
function warWheels(f, L, w) { for (const s of [-1, 1]) for (let z = -L / 2 + 1.6; z <= L / 2 - 1.4; z += 1.7) f.cyl('iron', 0.55, 0.55, 0.16, [s * w, 0.55, z], { r: [0, 0, Math.PI / 2], seg: 14, c: 0x8a9096 }); }
function rivalModel(mats, loco, k = 1) {
  const f = new Forge(), L = loco ? 20 : 15;
  warWheels(f, L, 1.2); f.box('iron', 3.2, 0.7, L, [0, 1.2, 0], { c: E2 });
  if (loco) {
    f.cyl('iron', 1.5, 1.5, 11, [0, 2.9, -2.5], { r: [Math.PI / 2, 0, 0], seg: 18, c: E }); f.box('iron', 3.8, 3.4, 6, [0, 3.2, 6], { c: E }); f.cone('iron', 2.0, 4.4, [0, 2.1, -11], { r: [-Math.PI / 2, Math.PI / 4, 0], seg: 4, c: E2 });
    for (let i = 0; i < 4; i++) f.ring('iron', 1.6, 0.12, [0, 2.9, -7 + i * 2.8], { seg: 22, c: RUST }); for (const z of [-6, -4]) f.cyl('iron', 0.35, 0.5, 2.4, [0, 5.2, z], { seg: 10, c: E2 });
    f.ball('glow', 0.5, [0, 3.1, -8.2], { c: 0xff1c30, k: 5, seg: 12 }); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) f.add(new THREE.ShapeGeometry(shapeFrom(lancet(0.7, 0.6))), 'glow', { p: [s * 1.92, 3, 4.2 + i * 1.8], r: [0, (s * Math.PI) / 2, 0], c: 0xff3a28, k: 2.4 });
  } else {
    f.box('iron', 3.8, 2.6, L - 1, [0, 2.8, 0], { c: E }); f.box('iron', 4.4, 0.4, L - 0.4, [0, 4.1, 0], { c: E2 });
    for (const s of [-1, 1]) { for (let i = 0; i < 5; i++) { f.add(new THREE.ShapeGeometry(shapeFrom(lancet(0.6, 0.7))), 'glow', { p: [s * 1.93, 2.4, -5 + i * 2.5], r: [0, (s * Math.PI) / 2, 0], c: 0xff3a28, k: 2 }); f.box('iron', 0.4, 3, 0.4, [s * 2, 2.8, -6.2 + i * 2.5], { c: RUST }); f.cone('iron', 0.32, 1.2, [s * 2, 4.8, -6.2 + i * 2.5], { seg: 4, c: E2 }); } }
  }
  const g = f.build(mats); g.scale.setScalar(k); g.rotation.order = 'YXZ'; return g;
}
function gunModel(mats, big) { const f = new Forge(), b = big ? 1.5 : 1; f.cyl('iron', 1.0 * b, 1.25 * b, 0.9 * b, [0, 0.3 * b, 0], { seg: 12, c: E }); f.ball('iron', 0.95 * b, [0, 0.8 * b, 0], { seg: 12, c: E2 }); for (const s of [-1, 1]) f.cyl('iron', 0.14 * b, 0.18 * b, 3 * b, [s * 0.35 * b, 0.95 * b, -1.6 * b], { r: [Math.PI / 2, 0, 0], seg: 8, c: 0x6a7077 }); f.ball('glow', 0.2 * b, [0, 1.25 * b, -0.8 * b], { c: 0xff1c30, k: 5, seg: 8 }); return f.build(mats); }
function spireModel(mats) { const f = new Forge(); f.cyl('iron', 0.6, 1.1, 3, [0, 1.5, 0], { seg: 8, c: E }); f.cone('iron', 0.8, 4, [0, 5, 0], { seg: 8, c: E2 }); for (let k = 0; k < 4; k++) f.ring('glow', 1.2 - k * 0.2, 0.08, [0, 1.6 + k * 0.9, 0], { r: [Math.PI / 2, 0, 0], c: 0xff2c50, k: 3.4, seg: 22, rs: 5 }); f.ball('glow', 0.45, [0, 7.1, 0], { c: 0xff2c50, k: 6, seg: 12 }); return f.build(mats); }
function dreadModel(mats, kind) {
  const f = new Forge(), L = kind === 'prow' ? 34 : 26; warWheels(f, L, 1.9); f.box('iron', 6, 1, L, [0, 1.4, 0], { c: E2 });
  f.box('iron', 6.6, 4.4, L - 2, [0, 4, 0], { c: E, uv: 3 }); f.box('iron', 7.6, 0.6, L - 1, [0, 6.3, 0], { c: E2 });
  for (const s of [-1, 1]) {
    for (let i = 0; i < Math.floor(L / 4); i++) { const z = -L / 2 + 2.4 + i * 4; f.box('iron', 0.9, 5, 0.8, [s * 3.5, 3.9, z], { c: RUST }); f.cone('iron', 0.7, 2.6, [s * 3.5, 7.7, z], { seg: 4, c: E2 }); f.add(new THREE.ShapeGeometry(shapeFrom(lancet(1.5, 1.6))), 'glow', { p: [s * 3.33, 2.8, z + 2], r: [0, (s * Math.PI) / 2, 0], c: 0xff3a28, k: 2 }); f.frame('iron', lancet(1.7, 1.6), 0.2, 0.2, [s * 3.36, 2.8, z + 2], { ry: Math.PI / 2, c: E2 }); }
  }
  if (kind === 'prow') { f.cone('iron', 4.2, 11, [0, 3.4, -20], { r: [-Math.PI / 2, Math.PI / 4, 0], seg: 4, c: E2 }); f.ring('iron', 2.4, 0.3, [0, 4.4, -17.2], { seg: 24, c: RUST }); f.cyl('glow', 2, 2, 0.2, [0, 4.4, -17], { r: [Math.PI / 2, 0, 0], seg: 24, c: 0xff2c30, k: 4 }); for (let k = 0; k < 8; k++) f.box('iron', 0.25, 4.6, 0.3, [0, 4.4, -17.3], { r: [0, 0, (k * Math.PI) / 8], c: E2 }); f.box('iron', 4.6, 4, 10, [0, 8.4, 8], { c: E }); for (const x of [-1.8, 1.8]) for (const z of [4, 8, 12]) { f.cyl('iron', 0.7, 1, 5, [x, 12, z], { seg: 10, c: E2 }); f.cyl('glow', 0.6, 0.6, 0.1, [x, 14.5, z], { seg: 10, c: 0xff6a22, k: 4 }); } }
  const g = f.build(mats); g.rotation.order = 'YXZ'; return g;
}
function zeppelinModel(mats) {
  const f = new Forge();
  f.lathe('iron', [[0.05, -34], [3, -31], [6.4, -22], [8, -8], [8, 8], [6.6, 20], [3.4, 30], [0.6, 35]], [0, 0, 0], { r: [Math.PI / 2, 0, 0], seg: 20, c: 0x555b62, uv: 5 });
  for (let k = -5; k <= 5; k++) f.ring('iron', Math.sqrt(Math.max(1, 1 - (k / 6.2) ** 2)) * 8.15 * Math.sqrt(1 - (k / 6.4) ** 2), 0.2, [0, 0, k * 5], { seg: 28, rs: 5, c: RUST });
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; f.add(new THREE.ExtrudeGeometry(shapeFrom([[0, 0], [8, 2], [10, 9], [0, 12]]), { depth: 0.3, bevelEnabled: false }), 'iron', { p: [Math.cos(a) * 2, Math.sin(a) * 2, 18], r: [Math.PI / 2, 0, 0], s: [Math.cos(a) || 0.02, 1, 1], c: E2 }); f.box('iron', 0.4, 9, 9, [Math.cos(a) * 5.4, Math.sin(a) * 5.4, 26], { r: [0, 0, a + Math.PI / 2], c: E2 }); }
  f.box('iron', 4, 3, 22, [0, -9, -2], { c: E }); for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { f.add(new THREE.ShapeGeometry(shapeFrom(lancet(1, 0.9))), 'glow', { p: [s * 2.02, -9.4, -11 + i * 2.5], r: [0, (s * Math.PI) / 2, 0], c: 0xffa050, k: 2.4 }); f.strut('iron', [s * 1.8, -7.5, -10 + i * 2.6], [s * 4, -5.6, -10 + i * 2.6], 0.12, { c: E2 }); }
  f.ball('glow', 1, [0, -9, -13.4], { c: 0xff1c30, k: 5, seg: 12 }); f.cone('iron', 0.5, 6, [0, 10, 0], { seg: 4, c: E2 });
  return f.build(mats);
}

// ---------- Contacts ----------
class Contact {
  constructor(kind, hp, r) { this.kind = kind; this.hp = this.max = hp; this.r = r; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.prev = new THREE.Vector3(); this.dead = false; this.noAim = false; this.marked = 0; this.flash = 0; this.score = 10; this.obj = null; this.spheres = null; this.parent = null; this.boom = 0.6; }
}

const ARMOUR = { kind: 'armour', dead: false, noAim: true };

export class EnemyManager {
  constructor(scene, mats, fx, train) {
    this.scene = scene; this.fx = fx; this.train = train; this.root = new THREE.Group(); scene.add(this.root);
    this.protos = { drone: droneModel(mats), gunship: gunshipModel(mats), pod: podModel(mats), missile: missileModel(mats), bomb: bombModel(mats), rivalLoco: rivalModel(mats, true), rivalCar: rivalModel(mats, false), gun: gunModel(mats), bigGun: gunModel(mats, true), spire: spireModel(mats), prow: dreadModel(mats, 'prow'), dread: dreadModel(mats, 'mid'), zep: zeppelinModel(mats) };
    this.contacts = []; this.targets = []; this.convoys = []; this.wrecks = []; this.boss = null; this.events = []; this.t = 0; this.bolts = 0;
    this.pool = []; for (let i = 0; i < 160; i++) this.pool.push({ x: 0, y: 0, z: 0, r: 1, owner: null });
  }
  emit(type, d) { this.events.push({ type, ...d }); }
  clone(k) { const o = this.protos[k].clone(); this.root.add(o); return o; }
  reset() { this.root.clear(); this.contacts.length = 0; this.convoys.length = 0; this.wrecks.length = 0; this.boss = null; this.events.length = 0; }
  get alive() { let n = 0; for (const c of this.contacts) if (!c.dead && c.kind !== 'missile' && c.kind !== 'bomb') n++; return n + (this.boss && !this.boss.done ? 1 : 0); }
  push(c) { this.contacts.push(c); return c; }

  spawn(kind, n = 1, o = {}) {
    for (let i = 0; i < n; i++) {
      if (kind === 'drone') this.spawnDrone(i, n); else if (kind === 'gunship') this.spawnGunship(i); else if (kind === 'pod') this.spawnPod(i); else if (kind === 'rival') this.spawnRival(o); else if (kind === 'boss') this.spawnBoss();
    }
    this.emit('spawn', { kind, n });
  }
  spawnDrone(i, n, at) {
    const c = this.push(new Contact('drone', 44, 1.45)); c.obj = this.clone('drone'); c.side = i & 1 ? 1 : -1; const back = Math.random() < 0.6;
    if (at) c.p.copy(at); else c.p.set(c.side * rnd(50, 110), rnd(20, 50), (back ? 1 : -1) * rnd(210, 270) + i * 9);
    c.state = 'orbit'; c.t = rnd(1, 2.5) + i * 0.5; c.a = rnd(0, 6.28); c.slot = { z: ((i + 0.5) / Math.max(1, n) - 0.5) * 80 + rnd(-8, 8), y: rnd(9, 22), x: rnd(17, 34) }; c.burst = 0; c.fireT = 0; c.tgt = new THREE.Vector3(); c.roll = 0; c.score = 25; c.vel = new THREE.Vector3(0, 0, back ? -50 : 50);
  }
  spawnGunship(i) {
    const c = this.push(new Contact('gunship', 300, 3.0)); c.obj = this.clone('gunship'); c.side = i & 1 ? -1 : 1; c.p.set(c.side * 90, 45, 240 + i * 30); c.t = 4 + i * 1.5; c.a = rnd(0, 6); c.slot = { x: rnd(40, 56), y: rnd(17, 28), z: rnd(-35, 35) }; c.vel = new THREE.Vector3(0, 0, -40); c.salvo = 0; c.gunT = 2; c.score = 120; c.boom = 1.5; c.roll = 0;
  }
  spawnPod(i) {
    const c = this.push(new Contact('pod', 84, 1.4)); c.obj = this.clone('pod'); c.p.set(rnd(-30, 30), rnd(40, 60), 230 + i * 30); c.vel = new THREE.Vector3(0, 0, -30); c.state = 'fly'; c.car = null; c.local = new THREE.Vector3(); c.a = rnd(0, 6); c.score = 80; c.boom = 0.9; this.podTarget(c);
  }
  podTarget(c) {
    const tail = this.train.attachedTail; if (tail < 1) { c.car = this.train.cars[0]; c.ram = true; return; }
    const opts = [tail, Math.max(1, tail - 1)].filter((i) => !this.contacts.some((o) => o !== c && !o.dead && o.kind === 'pod' && o.car && o.car.i === i));
    c.car = this.train.cars[opts.length ? pick(opts) : tail]; const e = Math.random() < 0.5 ? 0 : 1; c.local.set(rnd(-1, 1), c.car.deck[e] + 0.75, (e ? 1 : -1) * rnd(3.2, 4.6));
  }
  spawnMissile(from, v) {
    const c = this.push(new Contact('missile', 8, 1.3)); c.obj = this.clone('missile'); c.p.copy(from); c.vel = v.clone(); const on = this.train.cars.filter((k) => k.state === 'on'); c.car = pick(on); c.off = new THREE.Vector3(rnd(-1, 1), 2.2, rnd(-7, 7)); c.life = 8.5; c.score = 15; c.boom = 0.45;
  }
  spawnRival(o) {
    const side = o.side || 1, n = o.cars || 3, cv = { kind: 'rival', side, z: 320, tz: rnd(-14, 14), cars: [], t: 0, dead: false, v: 0 };
    let z = 0;
    for (let i = 0; i < n; i++) {
      const loco = i === 0, L = loco ? 20 : 15, hull = new Contact('rivalHull', loco ? 480 : 310, 2.9); hull.obj = this.clone(loco ? 'rivalLoco' : 'rivalCar'); hull.parent = cv; hull.rel = z; hull.L = L; hull.loco = loco; hull.idx = i; hull.score = loco ? 250 : 120; hull.boom = 2.2; hull.spheres = [-L * 0.32, 0, L * 0.32]; hull.smokeT = 0; this.push(hull);
      let gun = null;
      if (!loco || n < 3) { gun = new Contact('rivalGun', 110, 1.6); gun.obj = this.clone('gun'); hull.obj.add(gun.obj); gun.obj.position.set(0, loco ? 5 : 4.3, loco ? 6 : 0); gun.parent = cv; gun.hull = hull; gun.t = rnd(3, 6); gun.tele = 0; gun.score = 60; gun.boom = 1; this.push(gun); }
      cv.cars.push({ hull, gun }); z += L + 2 - (loco ? 2.5 : 0);
    }
    this.convoys.push(cv); this.emit('rival', { side });
  }
  spawnBoss() {
    if (this.boss && !this.boss.done) return;
    const b = { side: -1, z: 420, tz: 6, t: 0, phase: 1, cars: [], guns: [], spires: [], cells: [], done: false, lanceT: 13, lance: null, v: 0, podT: 9, hulkV: 0, zep: null, zt: 0, name: 'DREADNOUGHT' };
    let z = 0; const kinds = ['prow', 'dread', 'dread', 'dread'];
    kinds.forEach((k, i) => { const L = i === 0 ? 34 : 26; if (i) z += (i === 1 ? 31.5 : 27.5); const obj = this.clone(k); b.cars.push({ obj, rel: z, L, i }); });
    for (let i = 0; i < 5; i++) { const car = b.cars[i < 1 ? 0 : 1 + ((i - 1) % 3)], g = new Contact('bossGun', 360, 2.5); g.obj = this.clone('bigGun'); car.obj.add(g.obj); g.obj.position.set(1.6, 6.6, i < 1 ? -4 : i < 4 ? -7 : 7); g.parent = b; g.t = 2 + i * 1.1; g.tele = 0; g.score = 200; g.boom = 1.6; b.guns.push(this.push(g)); }
    for (let i = 0; i < 3; i++) { const s = new Contact('bossSpire', 420, 2.6); s.obj = this.clone('spire'); b.cars[1 + i].obj.add(s.obj); s.obj.position.set(0, 6.4, 0); s.parent = b; s.noAim = true; s.score = 250; s.boom = 1.8; s.off = 4; b.spires.push(this.push(s)); }
    b.zep = this.clone('zep'); b.zep.rotation.order = 'YXZ'; b.zepP = new THREE.Vector3(); this.boss = b; this.emit('boss', { phase: 1 });
  }
  /** Force the spawn of a boss phase (inspector). */
  bossPhase(n) { if (!this.boss) return; if (n >= 2) for (const g of this.boss.guns) if (!g.dead) this.kill(g); if (n >= 3) for (const s of this.boss.spires) if (!s.dead) this.kill(s); }

  hit(c, dmg, how) {
    if (c.dead || c.noAim) return;
    let k = 1;
    if (c.kind === 'bossSpire') k = how === 'arc' || how === 'nova' ? 1.7 : 0.35;
    else if (c.kind === 'bossGun' || c.kind === 'rivalHull') k = how === 'slug' ? 1.25 : how === 'flak' ? 0.32 : how === 'carbine' ? 0.25 : 0.8;
    else if (c.kind === 'rivalGun') k = how === 'flak' ? 0.5 : 1;
    else if (c.kind === 'cell') k = how === 'flak' ? 1.15 : 0.8;
    else if (c.kind === 'pod') k = how === 'carbine' ? 1.1 : 0.9;
    c.hp -= dmg * k; c.flash = 1; this.emit('hit', { c, dmg: dmg * k, how });
    if (c.hp <= 0) this.kill(c, how);
  }
  kill(c, how) {
    if (c.dead) return; c.dead = true; const fx = this.fx;
    fx.explosion(c.p, c.boom); fx.shake.add(clamp(c.boom * 26 / Math.max(20, c.p.length()), 0.03, 0.6));
    this.emit('kill', { c, how });
    if (c.kind === 'pod' && c.state === 'clamped') this.emit('podGone', { car: c.car.i });
    if (c.kind === 'drone' || c.kind === 'gunship') this.wreck(c.obj, c.p, c.vel, c.kind === 'gunship' ? 1.4 : 0.7); else if (c.kind === 'rivalHull') this.loseHull(c); else if (c.obj && c.obj.parent) c.obj.parent.remove(c.obj);
  }
  wreck(obj, p, v, k) { this.wrecks.push({ obj, p: p.clone(), v: v.clone().add(_a.set(rnd(-6, 6), rnd(2, 7), 8)), w: new THREE.Vector3(rnd(-4, 4), rnd(-3, 3), rnd(-6, 6)), t: 0, k, sm: 0 }); }
  loseHull(h) {
    const cv = h.parent, cars = cv.cars; h.obj.updateMatrixWorld();
    for (let i = h.idx; i < cars.length; i++) { // everything behind a lost car goes with it
      const c = cars[i]; if (c.lost) continue; c.lost = true; c.hull.dead = true; if (c.gun && !c.gun.dead) { c.gun.dead = true; this.emit('kill', { c: c.gun, how: 'derail' }); }
      _a.setFromMatrixPosition(c.hull.obj.matrixWorld); this.fx.explosion(_a, i === h.idx ? 2.4 : 1.4);
      this.wrecks.push({ obj: c.hull.obj, p: _a.clone(), v: new THREE.Vector3(cv.side * rnd(3, 8), rnd(3, 7), 10 + rnd(0, 8)), w: new THREE.Vector3(rnd(-0.6, 0.6), rnd(-0.6, 0.6), -cv.side * rnd(0.7, 1.4)), t: 0, k: 1.8, sm: 0, big: true });
    }
    if (h.idx === 0) { cv.dead = true; this.emit('rivalDead', {}); }
  }
  mark(sec) { for (const c of this.contacts) if (!c.dead) c.marked = sec; }

  step(dt, ctx) {
    this.t += dt; const { consist, s } = ctx, slip = consist.slip, fx = this.fx;
    // Convoys.
    for (const cv of this.convoys) {
      cv.t += dt;
      if (!cv.dead) { const want = cv.tz + Math.sin(cv.t * 0.23) * 22; cv.v += ((want - cv.z) * 0.32 - cv.v * 0.75) * dt; cv.v = clamp(cv.v, -32, 32); cv.z += (cv.v - slip * 0.9) * dt; cv.z = clamp(cv.z, -190, 420); }
      for (const c of cv.cars) { if (c.lost) continue; this.placeOnLine(c.hull.obj, s, cv.z + c.hull.rel, cv.side * LINE_OFFSET, 0.5); c.hull.p.setFromMatrixPosition(c.hull.obj.matrixWorld); c.hull.p.y += 2.8; if (c.gun && !c.gun.dead) this.runGun(c.gun, dt, ctx, 12, 96, 1); if (c.hull.hp < c.hull.max * 0.6 || (c.gun && c.gun.dead)) { c.hull.smokeT -= dt; if (c.hull.smokeT <= 0) { c.hull.smokeT = 0.1; fx.smoke(c.hull.p.x, c.hull.p.y + 2, c.hull.p.z, 0, 3, 10, 1.3, 0.8); } } }
    }
    if (this.boss) this.stepBoss(dt, ctx);
    for (const c of this.contacts) {
      if (c.dead) continue;
      c.marked = Math.max(0, c.marked - dt); c.flash = Math.max(0, c.flash - dt * 8);
      if (c.kind === 'drone') this.stepDrone(c, dt, ctx, slip); else if (c.kind === 'gunship') this.stepGunship(c, dt, ctx, slip); else if (c.kind === 'pod') this.stepPod(c, dt, ctx, slip); else if (c.kind === 'missile') this.stepMissile(c, dt, ctx, slip); else if (c.kind === 'bomb') this.stepBomb(c, dt, ctx);
    }
    // Velocities for lead solutions (smoothed, includes slip).
    for (const c of this.contacts) { if (c.dead) continue; if (c.prevOk) { _a.copy(c.p).sub(c.prev).multiplyScalar(1 / dt); if (_a.lengthSq() < 40000) c.v.lerp(_a, 0.14); } c.prev.copy(c.p); c.prevOk = true; }
    // Wrecks.
    for (let i = this.wrecks.length - 1; i >= 0; i--) {
      const w = this.wrecks[i]; w.t += dt; w.v.y -= 12 * dt; w.v.z += (consist.speed / 3.6 - w.v.z) * 0.5 * dt; w.p.addScaledVector(w.v, dt); w.obj.position.copy(w.p); _q.setFromAxisAngle(_a.copy(w.w).normalize(), w.w.length() * dt); w.obj.quaternion.premultiply(_q);
      w.sm -= dt; if (w.sm <= 0) { w.sm = 0.045; fx.smoke(w.p.x, w.p.y + (w.big ? 2 : 0), w.p.z, 0, 1, w.v.z * 0.4, w.k, 1); }
      if (w.p.y < -80 || w.t > 8) { if (w.obj.parent) w.obj.parent.remove(w.obj); this.wrecks.splice(i, 1); }
    }
    if (this.convoys.length) this.convoys = this.convoys.filter((c) => !c.dead || c.cars.some((k) => !k.lost));
    // Compact the dead and rebuild hit spheres.
    let n = 0; for (const c of this.contacts) if (!c.dead) this.contacts[n++] = c; this.contacts.length = n;
    this.targets.length = 0; let k = 0;
    for (const c of this.contacts) {
      if (c.noAim) continue;
      if (c.spheres) for (const z of c.spheres) { if (k >= this.pool.length) break; const t = this.pool[k++]; _a.set(0, 2.9, z).applyMatrix4(c.obj.matrixWorld); t.x = _a.x; t.y = _a.y; t.z = _a.z; t.r = c.r; t.owner = c; this.targets.push(t); }
      else { if (k >= this.pool.length) break; const t = this.pool[k++]; t.x = c.p.x; t.y = c.p.y; t.z = c.p.z; t.r = c.r; t.owner = c; this.targets.push(t); }
    }
    this.addArmour(k);
  }
  /** Inert spheres along the Dreadnought hull, so shots spark off it instead of passing through. */
  addArmour(k) {
    const b = this.boss; if (!b || b.phase > 2) return;
    for (const c of b.cars) for (let z = -c.L / 2 + 3; z < c.L / 2; z += 5) { if (k >= this.pool.length) return; const t = this.pool[k++]; _a.set(0, 3.4, z).applyMatrix4(c.obj.matrixWorld); t.x = _a.x; t.y = _a.y; t.z = _a.z; t.r = 3; t.owner = ARMOUR; this.targets.push(t); }
  }
  placeOnLine(obj, s, z, off, rollK, bog = 6) {
    sample(s, -(z - bog), off, P); const ax = P.x, ay = P.y, az = P.z; sample(s, -(z + bog), off, P);
    const dx = ax - P.x, dy = ay - P.y, dz = az - P.z; obj.position.set((ax + P.x) / 2, (ay + P.y) / 2 - 0.6 + Math.sin(this.t * 9 + z) * 0.02, (az + P.z) / 2); obj.rotation.set(Math.asin(clamp(dy / Math.hypot(dx, dy, dz), -1, 1)), Math.atan2(-dx, -dz), P.roll * rollK); obj.updateMatrixWorld(true);
  }
  aimTarget(ctx, out, playerBias) {
    const on = this.train.cars.filter((c) => c.state === 'on');
    if (Math.random() < playerBias && ctx.player.state !== 'down') { out.copy(ctx.player.world); out.y += 1; return null; }
    const c = pick(on); out.set(rnd(-0.8, 0.8), 2.2, rnd(-0.36, 0.36) * c.len).applyMatrix4(c.group.matrixWorld); return c;
  }
  shell(from, to, speed, dmg, kind, spread = 0) {
    _c.copy(to).sub(from); const L = _c.length(); _c.multiplyScalar(1 / L); if (spread) { _c.x += rnd(-spread, spread); _c.y += rnd(-spread, spread); _c.z += rnd(-spread, spread); _c.normalize(); }
    this.fx.fire({ kind, friendly: false, p: from, v: _c.multiplyScalar(speed), life: Math.min(6, (L / speed) * 1.5), dmg, len: kind === 'shell' ? 4 : 3, w: kind === 'shell' ? 0.2 : 0.09, color: kind === 'shell' ? [10, 1.6, 0.8] : [8, 0.9, 1.1] });
  }
  runGun(g, dt, ctx, dmg, speed, k) {
    g.obj.getWorldPosition(g.p); g.p.y += 0.9 * k; _a.set(0, 3, clamp(g.p.z, -50, 50)); _b.copy(_a); g.obj.parent.worldToLocal(_b); const yaw = Math.atan2(-(_b.x - g.obj.position.x), -(_b.z - g.obj.position.z)); g.obj.rotation.y = damp(g.obj.rotation.y, yaw, 4, dt);
    g.t -= dt; if (Math.abs(g.p.z) > 140) return;
    if (g.t < 0.7 && !g.tele) { g.tele = 1; this.emit('telegraph', { p: g.p }); this.fx.light(g.p.x, g.p.y, g.p.z, 0xff2436, 120, 0.7, 30); }
    if (g.t <= 0) { g.tele = 0; g.n = (g.n || 0) + 1; this.aimTarget(ctx, _b, 0.2); this.shell(g.p, _b, speed, dmg, 'shell', 0.006); _c.copy(_b).sub(g.p).normalize(); this.fx.muzzle(g.p, _c, 2, 8, 2, 0.8); this.emit('enemyFire', { p: g.p, big: true }); g.t = g.n % 3 ? 0.32 : rnd(2.6, 4.2); }
  }
  steer(c, dt, tx, ty, tz, k, d, maxA, slip) {
    _a.set(tx, ty, tz).sub(c.p).multiplyScalar(k).addScaledVector(c.vel, -d); const L = _a.length(); if (L > maxA) _a.multiplyScalar(maxA / L);
    c.vel.addScaledVector(_a, dt); const sp = c.vel.length(); if (sp > 62) c.vel.multiplyScalar(62 / sp); c.p.addScaledVector(c.vel, dt); c.p.z -= slip * dt; c.ax = _a.x;
  }
  orient(c, dt, fwd) {
    c.roll = damp(c.roll, clamp(-c.ax * 0.028, -1.1, 1.1), 5, dt); _b.copy(fwd); if (_b.lengthSq() < 1e-4) _b.set(0, 0, -1); _m.lookAt(_c.set(0, 0, 0), _b, UP); _q.setFromRotationMatrix(_m); c.obj.quaternion.slerp(_q, 1 - Math.exp(-6 * dt)); c.obj.position.copy(c.p); c.obj.rotateZ(c.roll * 0.1);
  }
  stepDrone(c, dt, ctx, slip) {
    c.t -= dt; c.a += dt; c.jt = (c.jt || 0) - dt;
    if (c.jt <= 0) { c.jt = rnd(0.5, 1.2); c.jx = rnd(-1, 1); c.jy = rnd(-0.8, 0.8); c.jz = rnd(-1, 1); } // evasive jink: a lead is a bet, not a certainty
    c.vel.x += c.jx * 30 * dt; c.vel.y += c.jy * 24 * dt; c.vel.z += c.jz * 30 * dt;
    if (c.state === 'orbit') {
      const tx = c.side * (c.slot.x + Math.sin(c.a * 0.8) * 8), ty = c.slot.y + Math.sin(c.a * 1.3) * 4, tz = c.slot.z + Math.sin(c.a * 0.47) * 26;
      this.steer(c, dt, tx, ty, tz, 1.5, 1.5, 46, slip); _a.set(-c.side * 0.35 + c.vel.x * 0.02, 0, -1 + c.vel.z * 0.012); this.orient(c, dt, _a);
      if (c.t <= 0 && c.p.length() < 150) { c.state = 'attack'; c.t = 4.6; c.tcar = this.aimTarget(ctx, c.tgt, 0.34); c.hunt = !c.tcar; c.burst = 9; c.fireT = 0.7; }
    } else {
      if (c.hunt) { c.tgt.copy(ctx.player.world); c.tgt.y += 1; }
      const past = c.t < 2.1, tx = past ? -c.side * 36 : c.tgt.x + c.side * 5, ty = past ? 17 : c.tgt.y + 6.5, tz = c.tgt.z + (past ? -24 : 6);
      this.steer(c, dt, tx, ty, tz, 1.5, 1.25, 52, slip); _a.copy(past ? c.vel : c.tgt).sub(past ? _b.set(0, 0, 0) : c.p); this.orient(c, dt, _a);
      c.fireT -= dt; const d = c.p.distanceTo(c.tgt);
      if (!past && c.burst > 0 && c.fireT <= 0 && d < 100) { c.burst--; c.fireT = 0.1; this.shell(c.p, c.tgt, 130, c.hunt ? 4.5 : 4.6, 'bolt', 0.022); this.emit('enemyFire', { p: c.p }); }
      if (c.t <= 0) { c.state = 'orbit'; c.side = Math.sign(c.p.x) || 1; c.t = rnd(2.4, 5); }
    }
    if (Math.random() < 0.25) this.fx.spark.emit(this.fx.time, c.p.x, c.p.y, c.p.z + 1, 0, 0, 10, 0.25, 3, 0.9, 0.3, 0.22, 0.4, 0.05, 0, 0.05, 2, 0, this.fx.wind * 0.6, 0.01);
  }
  stepGunship(c, dt, ctx, slip) {
    c.a += dt; c.t -= dt; c.gunT -= dt;
    this.steer(c, dt, c.side * c.slot.x + Math.sin(c.a * 0.5) * 6, c.slot.y + Math.sin(c.a * 0.9) * 2.5, c.slot.z + Math.sin(c.a * 0.3) * 24, 0.7, 1.3, 22, slip); _a.set(-c.side * 0.5, -0.1, -1); this.orient(c, dt, _a);
    if (Math.abs(c.p.z) > 120) return;
    if (c.t <= 0) { _a.copy(c.p); _a.y -= 0.8; _a.x -= c.side * 1.5; _b.set(-c.side * 14, 12, -10); this.spawnMissile(_a, _b); this.emit('missile', { p: c.p }); c.salvo++; c.t = c.salvo % 3 ? 0.45 : rnd(6, 8.5); }
    if (c.gunT <= 0) { c.gunT = 0.2; c.gunN = ((c.gunN || 0) + 1) % 14; if (c.gunN < 5) { this.aimTarget(ctx, _b, 0.4); this.shell(c.p, _b, 125, 3.6, 'bolt', 0.018); this.emit('enemyFire', { p: c.p }); } }
    if (Math.random() < 0.3) this.fx.smoke(c.p.x, c.p.y, c.p.z + 3, 0, 0, 10, 0.5, c.hp < c.max * 0.5 ? 0.8 : 0);
  }
  stepPod(c, dt, ctx, slip) {
    const { consist } = ctx; c.a += dt;
    if (c.state === 'fly') {
      if (c.car.state !== 'on') { this.podTarget(c); if (c.car.state !== 'on') { this.kill(c); return; } }
      _b.copy(c.local); if (c.ram) _b.set(0, 4, 0); _b.applyMatrix4(c.car.group.matrixWorld); const d = c.p.distanceTo(_b), appr = clamp((d - 3) / 60, 0, 1);
      _c.set(_b.x + Math.sin(c.a * 2.4) * 11 * appr, _b.y + 2 + 12 * appr, _b.z + 14 * appr);
      if (d < 7) _c.copy(_b); this.steer(c, dt, _c.x, _c.y, _c.z, d < 12 ? 3 : 1.2, d < 12 ? 2.4 : 1.35, 60, slip * 0.8); c.obj.position.copy(c.p); c.obj.rotation.set(Math.sin(c.a * 2) * 0.3, c.a * 2, Math.cos(c.a * 2.4) * 0.3);
      if (Math.random() < 0.7) this.fx.smoke(c.p.x, c.p.y + 1, c.p.z, 0, 2, 12, 0.35, 0.9);
      if (d < 1.1) {
        if (c.ram) { consist.damage(0, 28); this.emit('trainHit', { p: c.p, car: 0, dmg: 28 }); this.kill(c); return; }
        c.state = 'clamped'; c.obj.rotation.set(0, c.a, 0); this.fx.impact(c.p, _a.set(0, -1, 0), 2.5); this.emit('clamp', { car: c.car.i, p: c.p }); c.beep = 0; consist.arm(c.car.i);
      }
    } else {
      if (c.car.state !== 'on') { c.p.copy(c.local).applyMatrix4(c.car.group.matrixWorld); c.obj.position.copy(c.p); if (c.car.state !== 'rolling') { c.dead = true; this.root.remove(c.obj); } return; }
      c.p.copy(c.local).applyMatrix4(c.car.group.matrixWorld); c.obj.position.copy(c.p); c.obj.quaternion.copy(c.car.group.quaternion);
      const t = consist.cars[c.car.i].bombT; if (t < 0) { c.dead = true; this.root.remove(c.obj); return; }
      c.beep -= dt; if (c.beep <= 0) { c.beep = clamp(t / 12, 0.12, 1); this.emit('beep', { p: c.p, t }); this.fx.light(c.p.x, c.p.y + 2, c.p.z, 0xff1c30, 160, 0.16, 22); }
    }
  }
  stepMissile(c, dt, ctx, slip) {
    c.life -= dt; if (c.car.state !== 'on') { const on = this.train.cars.filter((k) => k.state === 'on'); c.car = pick(on); }
    _b.copy(c.off).applyMatrix4(c.car.group.matrixWorld).sub(c.p); const d = _b.length(); _b.multiplyScalar(1 / d); const sp = c.vel.length() || 1; _a.copy(c.vel).multiplyScalar(1 / sp);
    const age = 8.5 - c.life, turn = age < 0.5 ? 0.3 : 1.5; _a.lerp(_b, 1 - Math.exp(-turn * dt)).normalize(); c.vel.copy(_a).multiplyScalar(Math.min(48, sp + 26 * dt)); c.p.addScaledVector(c.vel, dt); c.p.z -= slip * 1.5 * dt;
    _m.lookAt(_c.set(0, 0, 0), _a, UP); c.obj.quaternion.setFromRotationMatrix(_m); c.obj.position.copy(c.p); if (Math.random() < 0.6) this.fx.smoke(c.p.x, c.p.y, c.p.z, 0, 0, 6, 0.3, 1);
    const hull = this.train.hullAt(c.p);
    if (hull) { ctx.consist.damage(hull.i, 15); this.emit('trainHit', { p: c.p, car: hull.i, dmg: 15, big: true }); if (ctx.player.world.distanceTo(c.p) < 4.5) ctx.player.damage(18); c.score = 0; c.silent = true; this.kill(c, 'self'); } else if (c.life <= 0 || c.p.y < -40) { c.score = 0; c.silent = true; this.kill(c, 'self'); }
  }
  stepBomb(c, dt, ctx) {
    c.vel.y = Math.max(-26, c.vel.y - 9 * dt); c.p.addScaledVector(c.vel, dt); c.obj.position.copy(c.p); c.obj.rotation.y += dt * 2; const hull = this.train.hullAt(c.p);
    if (hull) { ctx.consist.damage(hull.i, 24); this.emit('trainHit', { p: c.p, car: hull.i, dmg: 24, big: true }); if (ctx.player.world.distanceTo(c.p) < 5) ctx.player.damage(26); c.score = 0; c.silent = true; this.kill(c, 'self'); } else if (c.p.y < -50) { c.dead = true; this.root.remove(c.obj); }
  }
  stepBoss(dt, ctx) {
    const b = this.boss, { consist, s } = ctx, fx = this.fx; b.t += dt; if (b.done) return;
    if (b.phase < 3) { const want = b.tz + Math.sin(b.t * 0.16) * 20; b.v += ((want - 45 - b.z) * 0.3 - b.v * 0.8) * dt; b.v = clamp(b.v, -34, 34); b.z += (b.v - consist.slip * 0.8) * dt; b.z = clamp(b.z, -230, 420); }
    else { b.hulkV += 9 * dt; b.z += b.hulkV * dt; }
    if (b.z < 560) for (const c of b.cars) { this.placeOnLine(c.obj, s, b.z + c.rel, b.side * LINE_OFFSET, 0.5, c.L * 0.35); if (b.phase === 3 && Math.random() < 0.3) { _a.setFromMatrixPosition(c.obj.matrixWorld); fx.smoke(_a.x + rnd(-2, 2), 8, _a.z + rnd(-10, 10), 0, 5, 10, 2.4, 1); } } else if (!b.hulkGone) { b.hulkGone = true; for (const c of b.cars) this.root.remove(c.obj); }
    if (b.phase < 3) { const c = b.cars[2].obj; b.zepP.set(0, 18, 0).applyMatrix4(c.matrixWorld); b.zep.position.copy(b.zepP); b.zep.rotation.y = c.rotation.y; }
    if (b.phase === 1) {
      let live = 0; for (const g of b.guns) if (!g.dead) { live++; this.runGun(g, dt, ctx, 12, 105, 1.5); }
      if (!live) { b.phase = 2; for (const sp of b.spires) sp.noAim = false; b.lance = null; b.podT = 5; this.emit('boss', { phase: 2 }); }
    }
    for (const sp of b.spires) if (!sp.dead) { sp.obj.getWorldPosition(sp.p); sp.p.y += 4; }
    if (b.phase === 2) {
      b.podT -= dt; if (b.podT <= 0) { b.podT = 17; this.spawnPod(0); const p = this.contacts[this.contacts.length - 1]; p.p.copy(b.cars[2].obj.position); p.p.y += 10; this.emit('spawn', { kind: 'pod', n: 1 }); }
      b.arcT = (b.arcT || 3) - dt; if (b.arcT <= 0) { b.arcT = rnd(1.6, 2.6); const sp = b.spires.find((q) => !q.dead); if (sp) { const car = this.aimTarget(ctx, _b, 0.15); fx.arcs.add(sp.p, _b, 0.16, 0.6, 0.35, 9, 1.6, 3.4); fx.arcHit(_b); if (car) { consist.damage(car.i, 8); this.emit('trainHit', { p: _b, car: car.i, dmg: 8 }); } else ctx.player.damage(10); this.emit('enemyArc', { p: sp.p }); } }
      if (b.spires.every((q) => q.dead)) {
        b.phase = 3; b.zt = 0; this.emit('boss', { phase: 3 }); for (const c of b.cars) { _a.setFromMatrixPosition(c.obj.matrixWorld); _a.y += 5; fx.explosion(_a, 2.6); } b.zepFrom = b.zep.position.clone();
        for (let i = 0; i < 6; i++) { const c = new Contact('cell', 420, 6.2); c.parent = b; c.slotZ = -23 + i * 9.2; c.score = 200; c.boom = 2.2; c.p.copy(b.zep.position); b.cells.push(this.push(c)); }
      }
    }
    // Siege lance: telegraphed, tracks one car, dodged by braking.
    if (b.phase === 1) {
      if (b.lance) {
        const L = b.lance; L.t -= dt; if (L.car.state !== 'on') { b.lance = null; b.lanceT = 8; } else {
          _a.set(0, 4.4, -18).applyMatrix4(b.cars[0].obj.matrixWorld); if (!L.missed) L.to.set(0, 3, 0).applyMatrix4(L.car.group.matrixWorld); if (consist.brakeT > 0 && L.t < 1.6) { L.missed = true; L.to.z -= 46 * dt; }
          fx.arcs.add(_a, L.to, 0.03 + (3 - L.t) * 0.012, 0, 0.05, 5, 0.5, 0.5);
          if (L.t <= 0) { fx.arcs.add(_a, L.to, 0.9, 0.03, 0.55, 14, 3, 2); fx.arcs.add(_a, L.to, 0.4, 0, 0.7, 20, 12, 9); fx.shake.add(0.7); fx.light(_a.x, _a.y, _a.z, 0xff4030, 1800, 0.5, 120); if (!L.missed) { fx.explosion(L.to, 1.8); consist.damage(L.car.i, 50); if (ctx.player.world.distanceTo(L.to) < 7) ctx.player.damage(35); this.emit('trainHit', { p: L.to, car: L.car.i, dmg: 50, big: true }); this.emit('lance', { missed: false }); } else this.emit('lance', { missed: true }); b.lance = null; b.lanceT = rnd(12, 16); }
        }
      } else { b.lanceT -= dt; if (b.lanceT <= 0 && Math.abs(b.z + 45) < 80) { const on = this.train.cars.filter((c) => c.state === 'on'); b.lance = { t: 3, car: pick(on), to: new THREE.Vector3(), missed: false }; this.emit('lanceLock', { car: b.lance.car.i }); } }
    }
    if (b.phase === 3) {
      b.zt += dt; const k = smooth(b.zt / 6); _a.set(Math.sin(b.zt * 0.21) * 26, 40 + Math.sin(b.zt * 0.5) * 2, Math.sin(b.zt * 0.16 + 1) * 34 - 10); b.zep.position.lerpVectors(b.zepFrom, _a, k); b.zep.position.z -= consist.slip * 0.4; b.zep.rotation.set(Math.sin(b.zt * 0.4) * 0.03, Math.sin(b.zt * 0.21 + 1.5) * -0.25, Math.sin(b.zt * 0.5) * 0.04); b.zep.updateMatrixWorld(true);
      let live = 0; for (const c of b.cells) { if (c.dead) { if (Math.random() < 0.35) { _b.set(rnd(-4, 4), rnd(0, 7), c.slotZ).applyMatrix4(b.zep.matrixWorld); fx.smoke(_b.x, _b.y, _b.z, 0, 5, 12, 2.4, 1); } continue; } live++; c.p.set(0, 0, c.slotZ).applyMatrix4(b.zep.matrixWorld); }
      b.bombT = (b.bombT ?? 5) - dt; if (b.bombT <= 0 && live) { b.bombT = lerp(0.7, 1.5, live / 6); _b.set(rnd(-2, 2), -11, rnd(-9, 8)).applyMatrix4(b.zep.matrixWorld); const c = this.push(new Contact('bomb', 14, 1.5)); c.obj = this.clone('bomb'); c.p.copy(_b); c.vel = new THREE.Vector3(clamp(-b.zep.position.x * 0.35, -9, 9), -4, 0); c.score = 20; c.boom = 0.7; this.emit('bombDrop', { p: _b }); }
      b.droneT = (b.droneT ?? 9) - dt; if (b.droneT <= 0) { b.droneT = 12; for (let i = 0; i < 2; i++) this.spawnDrone(i, 2, _b.copy(b.zep.position).add(_c.set(0, -10, 8))); }
      if (!live) { b.done = true; fx.explosion(b.zep.position, 4); fx.shake.add(1); this.wreck(b.zep, b.zep.position, _a.set(0, -2, 6), 4); this.wrecks[this.wrecks.length - 1].w.set(0.25, 0.1, 0.2); for (const c of b.cars) this.root.remove(c.obj); for (const c of this.contacts) if (c.kind === 'bomb' && !c.dead) { c.silent = true; c.score = 0; this.kill(c, 'self'); } this.emit('bossDead', { p: b.zep.position.clone() }); }
    }
  }
  /** Boss health 0..1 for the HUD. */
  bossHealth() { const b = this.boss; if (!b || b.done) return null; const list = b.phase === 1 ? b.guns : b.phase === 2 ? b.spires : b.cells; let h = 0, m = 0; for (const c of list) { m += c.max; h += c.dead ? 0 : Math.max(0, c.hp); } return { phase: b.phase, k: m ? h / m : 1, lance: b.lance ? b.lance.t : -1, car: b.lance ? b.lance.car.i : -1, dodged: b.lance ? b.lance.missed : false }; }
}
