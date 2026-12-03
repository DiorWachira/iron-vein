// The Iron-Vein: five articulated carriages, animated running gear, couplings, levers, and what happens when they let go.
import * as THREE from 'three';
import { Forge, lancet, shapeFrom } from '../core/forge.js';
import { sample, curvature } from '../core/track.js';
import { CAR_DEFS } from '../core/consist.js';
import { clamp, damp } from '../core/util.js';

const IRON = 0x9aa3aa, DARK = 0x5d656c, BRASS = 0xffffff, CRIM = 0x8e1c2c;
export const HALF_W = 2.2;
const P = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 }, Q = { ...P };
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _o = new THREE.Vector3(1, 1, 1);

const win = (f, x, y, z, w, h, ry) => {
  const s = shapeFrom(lancet(w, h, 6, 0.9));
  f.add(new THREE.ShapeGeometry(s), 'glass', { p: [x, y, z], r: [0, ry, 0], keepUV: true });
  const n = [Math.sin(ry) * 0.03, 0, Math.cos(ry) * 0.03];
  f.frame('brass', lancet(w, h, 6, 0.9), 0.07, 0.1, [x + n[0], y, z + n[2]], { ry, c: BRASS });
  f.box('iron', ry ? 0.06 : 0.05, h * 1.55, ry ? 0.05 : 0.06, [x + n[0], y + h * 0.72, z + n[2]], { c: DARK });
};
const pinnacle = (f, x, y, z, k = 1, m = 'iron') => { f.box(m, 0.26 * k, 0.5 * k, 0.26 * k, [x, y + 0.25 * k, z], { c: IRON }); f.cone(m, 0.22 * k, 0.8 * k, [x, y + 0.9 * k, z], { seg: 4, r: [0, Math.PI / 4, 0], c: IRON }); f.ball('brass', 0.07 * k, [x, y + 1.32 * k, z], { seg: 6 }); };

function underframe(f, L) {
  f.box('iron', 3.6, 0.5, L - 0.6, [0, 1.25, 0], { c: DARK });
  for (const sx of [-1, 1]) {
    f.box('iron', 0.18, 0.5, L - 0.2, [sx * 1.95, 1.4, 0], { c: IRON });
    f.box('brass', 0.06, 0.07, L - 0.4, [sx * 2.06, 1.55, 0], { c: BRASS });
    // Truss rods: a pointed queen-post truss under the sole bar.
    f.strut('iron', [sx * 1.7, 1.1, -L / 2 + 4.6], [sx * 1.7, 0.5, 0], 0.05, { c: IRON }); f.strut('iron', [sx * 1.7, 1.1, L / 2 - 4.6], [sx * 1.7, 0.5, 0], 0.05, { c: IRON });
    f.strut('iron', [sx * 1.7, 1.1, 0], [sx * 1.7, 0.5, 0], 0.06, { c: IRON });
    for (const e of [-1, 1]) {
      const bz = e * (L / 2 - 3.2);
      f.box('iron', 0.2, 0.32, 3.4, [sx * 1.5, 0.62, bz], { c: IRON });
      f.frame('iron', lancet(1.1, 0.02, 5, 0.7).map(([x, y]) => [x, y * 0.6]), 0.09, 0.1, [sx * 1.62, 0.62, bz], { ry: Math.PI / 2, c: DARK });
      for (const a of [-1.05, 1.05]) f.box('brass', 0.14, 0.24, 0.3, [sx * 1.63, 0.52, bz + a], { c: BRASS });
      // Buffers.
      f.cyl('iron', 0.1, 0.13, 0.7, [sx * 1.15, 1.25, e * (L / 2 + 0.35)], { r: [Math.PI / 2, 0, 0], seg: 8, c: IRON });
      f.cyl('iron', 0.3, 0.3, 0.09, [sx * 1.15, 1.25, e * (L / 2 + 0.72)], { r: [Math.PI / 2, 0, 0], seg: 14, c: 0xb9c0c5 });
    }
  }
  for (const e of [-1, 1]) f.box('iron', 4.1, 0.75, 0.22, [0, 1.3, e * (L / 2 - 0.1)], { c: DARK });
}
function coupler(f, L) { // rear magnetic coupling: solenoid drum, jaw and gangway plate across the gap
  f.cyl('iron', 0.24, 0.24, 1.9, [0, 0.98, L / 2 + 1.1], { r: [Math.PI / 2, 0, 0], seg: 10, c: IRON });
  for (let i = 0; i < 5; i++) f.ring('brass', 0.3, 0.06, [0, 0.98, L / 2 + 0.5 + i * 0.2], { seg: 12, rs: 5 });
  f.ring('glow', 0.27, 0.035, [0, 0.98, L / 2 + 1.62], { c: 0x5aa2ff, k: 3.4, seg: 16, rs: 4 });
  f.box('iron', 0.9, 0.06, 2.3, [0, 1.32, L / 2 + 1.25], { c: DARK });
}
function flatbed(L, i) {
  const f = new Forge(); underframe(f, L); coupler(f, L);
  f.box('tread', 4.4, 0.3, L, [0, 1.65, 0], { uv: 1.4, c: 0xb5bbbf });
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 9; k++) f.frame('iron', lancet(1.5, 0.05, 5, 0.62).map(([x, y]) => [x, y * 0.55]), 0.06, 0.06, [sx * 2.16, 1.8, -8 + k * 2], { ry: Math.PI / 2, c: IRON });
    f.box('brass', 0.07, 0.06, L - 1.2, [sx * 2.16, 2.36, 0], { c: BRASS });
    for (const e of [-1, 1]) { // end bulkheads with lancet firing slits
      f.box('iron', 0.95, 1.5, 0.2, [sx * 1.7, 2.5, e * (L / 2 - 0.35)], { c: IRON });
      f.frame('brass', lancet(0.5, 0.45, 5), 0.05, 0.28, [sx * 1.7, 2.05, e * (L / 2 - 0.35)], { c: BRASS });
      pinnacle(f, sx * 2.08, 3.2, e * (L / 2 - 0.35), 0.8);
      // Ready-use lockers.
      f.box('iron', 0.8, 0.7, 1.7, [sx * 1.7, 2.15, e * 6.2], { c: i === 3 ? 0x7a6a58 : 0x6b7781, uv: 1 });
      f.box('brass', 0.84, 0.05, 0.1, [sx * 1.7, 2.4, e * 5.8], { c: BRASS }); f.box('brass', 0.84, 0.05, 0.1, [sx * 1.7, 2.4, e * 6.6], { c: BRASS });
    }
  }
  f.cyl('iron', 1.35, 1.6, 0.6, [0, 2.1, 0], { seg: 20, c: IRON }); f.ring('brass', 1.4, 0.07, [0, 2.36, 0], { r: [Math.PI / 2, 0, 0], seg: 28 });
  for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4 + 0.39; f.box('iron', 0.16, 0.5, 0.4, [Math.cos(a) * 1.55, 2.05, Math.sin(a) * 1.55], { r: [0, -a, 0], c: DARK }); }
  if (i === 1) for (const sx of [-1, 1]) { f.cyl('iron', 0.3, 0.3, 3.4, [sx * 1.75, 2.1, -2.2], { r: [Math.PI / 2, 0, 0], seg: 10, c: 0x7f8c99 }); for (let k = 0; k < 6; k++) f.ring('brass', 0.32, 0.04, [sx * 1.75, 2.1, -3.6 + k * 0.56], { seg: 12, rs: 4 }); f.ring('glow', 0.2, 0.05, [sx * 1.75, 2.1, -3.92], { c: 0x5aa2ff, k: 3, seg: 12, rs: 4 }); }
  return f;
}
function closedCar(L, cargo) {
  const f = new Forge(); underframe(f, L); if (!cargo) coupler(f, L);
  const len = cargo ? L - 2.6 : L - 0.6, cz = cargo ? -1.1 : 0, wall = cargo ? 0x7c3038 : 0x8a949c;
  f.box('iron', 4.0, 1.75, len, [0, 2.4, cz], { c: wall });
  f.box('tread', 4.4, 0.16, len + 0.4, [0, 3.32, cz], { uv: 1.4, c: 0xa7adb1 });
  f.box('iron', 4.5, 0.18, len + 0.5, [0, 3.18, cz], { c: DARK });
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 6; k++) { const z = cz - len / 2 + 1.7 + (k * (len - 3.4)) / 5; win(f, sx * 2.02, 1.75, z, 0.95, 0.72, (sx * Math.PI) / 2); }
    for (let k = 0; k < 7; k++) { // wall buttresses with set-offs
      const z = cz - len / 2 + 0.15 + (k * (len - 0.3)) / 6;
      f.box('iron', 0.26, 1.9, 0.34, [sx * 2.1, 2.2, z], { c: IRON }); f.box('iron', 0.42, 0.7, 0.4, [sx * 2.1, 1.6, z], { c: DARK });
      pinnacle(f, sx * 2.16, 3.1, z, 0.5);
    }
    f.box('brass', 0.05, 0.08, len, [sx * 2.2, 3.18, cz], { c: BRASS });
    f.frame('brass', [[-len / 2, 0], [len / 2, 0]], 0.05, 0.08, [sx * 2.06, 1.62, cz], { ry: Math.PI / 2, c: BRASS });
  }
  if (cargo) {
    f.box('iron', 2.4, 1.3, 3.2, [0, 4.0, 2.4], { c: wall }); f.box('tread', 2.7, 0.12, 3.5, [0, 4.7, 2.4], { uv: 1.4 });
    for (const sx of [-1, 1]) for (const z of [1.5, 3.3]) win(f, sx * 1.22, 3.65, z, 0.7, 0.45, (sx * Math.PI) / 2);
    win(f, 0, 3.65, 4.02, 0.9, 0.45, 0); win(f, 0, 3.65, 0.78, 0.9, 0.45, Math.PI);
    f.cyl('iron', 0.2, 0.26, 1.4, [1.2, 4.0, -5], { seg: 10, c: DARK }); f.cone('iron', 0.4, 0.3, [1.2, 4.85, -5], { seg: 10, c: DARK });
    f.box('tread', 4.2, 0.2, 2.0, [0, 1.7, L / 2 - 1.0], { uv: 1.4 });
    for (const sx of [-1, 1]) { f.frame('iron', lancet(1.8, 0.3, 6, 0.62), 0.07, 0.07, [sx * 1.1, 1.75, L / 2 - 0.1], { c: IRON }); f.box('glow', 0.2, 0.26, 0.2, [sx * 1.9, 2.6, L / 2 - 0.15], { c: 0xff2436, k: 5 }); pinnacle(f, sx * 2.05, 1.7, L / 2 - 0.15, 0.8); }
    win(f, 0, 1.8, L / 2 - 2.35, 1.0, 0.7, 0);
    for (let k = 0; k < 3; k++) f.box('iron', 1.1, 0.5, 1.4, [(k - 1) * 0.9, 3.65, -7.6 + (k & 1) * 1.6], { c: 0x6f6252, uv: 1 });
  } else {
    // Generator hall: paired accumulators, cobalt bus bars, pedestal for the arc coil.
    f.cyl('iron', 1.15, 1.3, 0.9, [0, 3.85, 0], { seg: 18, c: IRON }); f.ring('brass', 1.18, 0.07, [0, 4.24, 0], { r: [Math.PI / 2, 0, 0], seg: 26 });
    for (const z of [-6.6, 6.6]) {
      f.lathe('brass', [[0.8, 0], [0.82, 0.2], [0.55, 0.5], [0.5, 0.9], [0.01, 1.15]], [0, 3.4, z], { seg: 16 });
      for (let k = 0; k < 3; k++) f.ring('glow', 0.62 - k * 0.07, 0.04, [0, 3.72 + k * 0.2, z], { r: [Math.PI / 2, 0, 0], c: 0x5aa2ff, k: 3.2, seg: 20, rs: 4 });
      for (const sx of [-1, 1]) f.tube('brass', [[sx * 0.6, 3.45, z], [sx * 1.6, 3.5, z * 0.8], [sx * 1.6, 3.5, z * 0.35], [sx * 1.0, 3.6, z * 0.12]], 0.07, { len: 18 });
    }
  }
  return f;
}
function locomotive(L) {
  const f = new Forge();
  // Frames, running boards, buffer beam.
  f.box('iron', 2.0, 0.6, L - 2, [0, 1.25, 0.2], { c: DARK });
  for (const sx of [-1, 1]) {
    f.box('tread', 0.75, 0.12, 15.6, [sx * 1.85, 1.95, -3.4], { uv: 1.4 });
    f.box('brass', 0.06, 0.1, 15.6, [sx * 2.23, 1.95, -3.4], { c: BRASS });
    for (let k = 0; k < 4; k++) f.add(new THREE.TorusGeometry(1.0, 0.1, 5, 14, Math.PI), 'iron', { p: [sx * 1.5, 0.95, -6 + k * 2.4], r: [0, Math.PI / 2, 0], c: CRIM });
    // Cylinder block and valve chest.
    f.cyl('iron', 0.52, 0.52, 2.1, [sx * 1.62, 0.95, -9.3], { r: [Math.PI / 2, 0, 0], seg: 16, c: IRON }); f.cyl('brass', 0.56, 0.56, 0.14, [sx * 1.62, 0.95, -10.3], { r: [Math.PI / 2, 0, 0], seg: 16 }); f.cyl('brass', 0.56, 0.56, 0.14, [sx * 1.62, 0.95, -8.3], { r: [Math.PI / 2, 0, 0], seg: 16 });
    f.box('iron', 0.7, 0.5, 1.8, [sx * 1.62, 1.6, -9.3], { c: DARK }); f.tube('brass', [[sx * 1.62, 1.8, -9.6], [sx * 1.7, 2.6, -10], [sx * 1.0, 3.6, -9.9]], 0.16, { len: 12, rs: 8 });
    f.box('iron', 0.1, 0.12, 2.6, [sx * 1.5, 1.22, -7.2], { c: 0xc7ced3 }); f.box('iron', 0.1, 0.12, 2.6, [sx * 1.5, 0.68, -7.2], { c: 0xc7ced3 });
    // Flying buttresses carrying the boiler gallery.
    for (let k = 0; k < 7; k++) {
      const z = -8.6 + k * 2;
      f.box('iron', 0.22, 2.5, 0.26, [sx * 2.1, 3.15, z], { c: IRON }); pinnacle(f, sx * 2.1, 4.35, z, 0.62);
      f.tube('iron', [[sx * 2.1, 3.3, z], [sx * 1.75, 3.9, z], [sx * 1.2, 4.12, z]], 0.07, { len: 6, c: IRON }); f.tube('iron', [[sx * 2.1, 2.5, z], [sx * 1.8, 2.9, z], [sx * 1.4, 3.1, z]], 0.06, { len: 6, c: IRON });
    }
    for (let k = 0; k < 6; k++) f.frame('brass', lancet(1.7, 0.05, 5, 0.62).map(([x, y]) => [x, y * 0.4]), 0.05, 0.06, [sx * 2.1, 4.3, -7.6 + k * 2], { ry: Math.PI / 2, c: BRASS });
  }
  // Boiler, lagging bands, smokebox.
  f.cyl('iron', 1.5, 1.5, 12, [0, 2.75, -2.6], { r: [Math.PI / 2, 0, 0], seg: 28, c: 0x7d878f });
  for (let k = 0; k < 7; k++) f.ring('brass', 1.51, 0.06, [0, 2.75, -8 + k * 1.9], { seg: 32, rs: 5 });
  f.cyl('iron', 1.62, 1.62, 2.6, [0, 2.75, -9.9], { r: [Math.PI / 2, 0, 0], seg: 28, c: 0x3c4247 });
  f.box('tread', 4.0, 0.1, 13.2, [0, 4.26, -2.7], { uv: 1.4, c: 0xa3aaae });
  // Rose window smokebox door.
  f.ring('brass', 1.5, 0.12, [0, 2.75, -11.25], { seg: 36 }); f.ring('brass', 0.5, 0.07, [0, 2.75, -11.3], { seg: 20 });
  const disc = new THREE.CircleGeometry(1.45, 32); f.add(disc, 'glass', { p: [0, 2.75, -11.22], r: [0, Math.PI, 0], keepUV: true });
  for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; f.box('iron', 0.09, 1.0, 0.1, [Math.cos(a) * 0.98, 2.75 + Math.sin(a) * 0.98, -11.28], { r: [0, 0, a + Math.PI / 2], c: IRON }); f.ring('iron', 0.24, 0.045, [Math.cos(a + 0.26) * 1.14, 2.75 + Math.sin(a + 0.26) * 1.14, -11.28], { seg: 10, rs: 4, c: IRON }); }
  f.ball('glow', 0.42, [0, 2.75, -11.35], { c: 0xffd9a0, k: 9, seg: 12 });
  for (const sx of [-1, 1]) { f.cyl('brass', 0.26, 0.3, 0.5, [sx * 1.75, 2.35, -11.5], { r: [Math.PI / 2, 0, 0], seg: 12 }); f.ball('glow', 0.2, [sx * 1.75, 2.35, -11.75], { c: 0xffd9a0, k: 7, seg: 8 }); }
  // Front platform and portcullis pilot.
  f.box('tread', 4.2, 0.14, 2.4, [0, 1.78, -11.9], { uv: 1.4 }); f.box('iron', 4.2, 0.7, 0.3, [0, 1.35, -12.9], { c: CRIM });
  for (let k = -5; k <= 5; k++) f.strut('iron', [k * 0.36, 1.1, -12.9], [k * 0.2, 0.12, -14.1 + Math.abs(k) * 0.18], 0.07, { c: IRON, seg: 5 });
  f.strut('iron', [-1.1, 0.14, -13.4], [0, 0.12, -14.15], 0.08, { c: IRON }); f.strut('iron', [1.1, 0.14, -13.4], [0, 0.12, -14.15], 0.08, { c: IRON });
  // Figurehead spire over the smokebox, dome, chimneys.
  for (const sx of [-1, 1]) f.lathe('iron', [[0.42, 0], [0.36, 0.3], [0.3, 1.0], [0.34, 1.5], [0.5, 1.75], [0.5, 1.9], [0.36, 1.92]], [sx * 0.46, 4.2, -9.9], { seg: 14, c: 0x3c4247 });
  for (const sx of [-1, 1]) { f.ring('brass', 0.5, 0.06, [sx * 0.46, 6.02, -9.9], { r: [Math.PI / 2, 0, 0], seg: 20 }); f.cyl('glow', 0.34, 0.34, 0.04, [sx * 0.46, 6.04, -9.9], { seg: 12, c: 0xff6a22, k: 3 }); }
  f.lathe('brass', [[0.75, 0], [0.75, 0.25], [0.62, 0.55], [0.6, 0.85], [0.3, 1.15], [0.12, 1.2], [0.01, 1.5]], [0, 4.28, -3.2], { seg: 18 });
  for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2 + 0.78; pinnacle(f, Math.cos(a) * 0.85, 4.28, -3.2 + Math.sin(a) * 0.85, 0.55, 'brass'); }
  for (const sx of [-1, 1]) f.lathe('brass', [[0.18, 0], [0.12, 0.3], [0.2, 0.55], [0.01, 0.7]], [sx * 0.5, 4.28, 0.6], { seg: 10 });
  // Cab with clerestory windows, and the fire door glaring out of the back.
  f.box('iron', 4.1, 2.8, 5.0, [0, 3.1, 6.2], { c: 0x7c868e }); f.box('tread', 4.5, 0.2, 5.4, [0, 4.6, 6.2], { uv: 1.4 }); f.box('iron', 4.6, 0.16, 5.5, [0, 4.46, 6.2], { c: DARK });
  for (const sx of [-1, 1]) { for (let k = 0; k < 3; k++) win(f, sx * 2.07, 2.7, 4.7 + k * 1.5, 1.0, 0.7, (sx * Math.PI) / 2); for (const z of [3.8, 8.6]) pinnacle(f, sx * 2.15, 4.6, z, 0.75); }
  f.add(new THREE.ShapeGeometry(shapeFrom(lancet(1.5, 0.5, 8))), 'glow', { p: [0, 2.1, 8.72], c: 0xff7a2f, k: 4.5 });
  f.frame('brass', lancet(1.6, 0.5, 8), 0.12, 0.16, [0, 2.1, 8.74], {}); for (let k = -2; k <= 2; k++) f.box('iron', 0.07, 1.5, 0.08, [k * 0.28, 2.8, 8.76], { c: DARK });
  // Tender / accumulator bunker.
  f.box('iron', 4.1, 1.7, 4.0, [0, 2.45, 10.9], { c: 0x727c84 }); f.box('tread', 4.4, 0.16, 4.1, [0, 3.32, 10.9], { uv: 1.4 });
  f.box('tread', 2.4, 0.5, 0.8, [0, 3.62, 9.4], { uv: 1.4 }); f.box('tread', 2.4, 0.45, 0.5, [0, 4.1, 9.05], { uv: 1.4 });
  for (const sx of [-1, 1]) { f.box('brass', 0.06, 0.08, 4, [sx * 2.2, 3.2, 10.9], {}); win(f, sx * 2.07, 1.9, 10.0, 0.8, 0.5, (sx * Math.PI) / 2); win(f, sx * 2.07, 1.9, 11.8, 0.8, 0.5, (sx * Math.PI) / 2); pinnacle(f, sx * 2.1, 3.36, 12.7, 0.6); }
  for (const sx of [-1, 1]) { f.cyl('iron', 0.3, 0.3, 0.09, [sx * 1.15, 1.25, 13.6], { r: [Math.PI / 2, 0, 0], seg: 14, c: 0xb9c0c5 }); f.cyl('iron', 0.1, 0.13, 0.7, [sx * 1.15, 1.25, 13.3], { r: [Math.PI / 2, 0, 0], seg: 8 }); }
  coupler(f, L);
  return f;
}

// Colliders in car space: [x0,x1,y0,y1,z0,z1, noLedge]
const W = HALF_W;
const COLLIDERS = {
  LOCO: [[-W, W, 0.8, 1.85, -13.1, -10.7], [-1.6, 1.6, 1.0, 4.2, -11.2, -9.3], [-2.0, 2.0, 1.0, 4.31, -9.3, 3.9], [-1.0, 1.0, 4.2, 6.1, -10.4, -9.4, 1], [-0.75, 0.75, 4.3, 5.6, -3.95, -2.45, 1], [-W, W, 1.0, 4.7, 3.7, 8.9], [-1.2, 1.2, 3.0, 4.33, 8.8, 9.3], [-1.2, 1.2, 3.0, 3.87, 9.0, 9.8], [-W, W, 0.8, 3.4, 8.9, 13]],
  RAILGUN: [[-W, W, 0.9, 1.8, -10, 10], [-1.15, 1.15, 1.8, 3.5, -1.15, 1.15, 1], [1.2, 2.2, 1.8, 3.2, 9.5, 9.8, 1], [-2.2, -1.2, 1.8, 3.2, 9.5, 9.8, 1], [1.2, 2.2, 1.8, 3.2, -9.8, -9.5, 1], [-2.2, -1.2, 1.8, 3.2, -9.8, -9.5, 1], [1.3, 2.1, 1.8, 2.5, 5.35, 7.05], [-2.1, -1.3, 1.8, 2.5, 5.35, 7.05], [1.3, 2.1, 1.8, 2.5, -7.05, -5.35], [-2.1, -1.3, 1.8, 2.5, -7.05, -5.35]],
  TESLA: [[-W, W, 0.9, 3.4, -9.9, 9.9], [-1.0, 1.0, 3.4, 7.2, -1.0, 1.0, 1], [-0.7, 0.7, 3.4, 4.5, -7.3, -5.9, 1], [-0.7, 0.7, 3.4, 4.5, 5.9, 7.3, 1]],
  CARGO: [[-W, W, 0.9, 3.4, -9.9, 7.75], [-W, W, 0.9, 1.8, 7.75, 10], [-1.35, 1.35, 3.4, 4.76, 0.65, 4.15], [-1.5, 1.5, 3.4, 3.9, -8.3, -5.3], [1.0, 1.4, 3.4, 5, -5.2, -4.8, 1]],
};
COLLIDERS.FLAK = COLLIDERS.RAILGUN;
/** Roof height at each end of a car: [front, rear] */
const DECK = { LOCO: [1.85, 3.4], RAILGUN: [1.8, 1.8], TESLA: [3.4, 3.4], FLAK: [1.8, 1.8], CARGO: [3.4, 1.8] };
export const MOUNTS = { RAILGUN: { y: 2.4, seat: 2.4 }, TESLA: { y: 4.3, seat: 1.6 }, FLAK: { y: 2.4, seat: 2.4 } };

export class IronVeinTrain {
  constructor(scene, mats, fx) {
    this.scene = scene; this.fx = fx; this.mats = mats; this.root = new THREE.Group(); scene.add(this.root);
    this.dist = 0; this.time = 0; this.wheelAngle = 0; this.smokeT = 0; this.s = 0; this.speed = 120; this.brakeK = 0;
    this.onPlunge = null; this.onDerail = null;
    const builders = { LOCO: locomotive, RAILGUN: (L) => flatbed(L, 1), TESLA: (L) => closedCar(L, false), FLAK: (L) => flatbed(L, 3), CARGO: (L) => closedCar(L, true) };
    this.cars = CAR_DEFS.map((d, i) => {
      const group = builders[d.id](d.len).build(mats); group.rotation.order = 'YXZ'; group.matrixAutoUpdate = true; this.root.add(group);
      const car = { i, id: d.id, len: d.len, group, z: 0, zOff: 0, vz: 0, state: 'on', t: 0, vel: new THREE.Vector3(), ang: new THREE.Vector3(), sway: 0, swayV: 0, deck: DECK[d.id], hadBomb: false, boxes: [], inv: new THREE.Matrix4(), phase: i * 1.7, burn: 0, side: 1, smokeT: 0 };
      car.defs = COLLIDERS[d.id];
      car.boxes = car.defs.map((c) => ({ x0: c[0], x1: c[1], y0: c[2], y1: c[3], z0: 0, z1: 0, noLedge: !!c[6], car: i }));
      this.addLever(car); this.addAnchors(car);
      return car;
    });
    this.boxes = []; this.buildWheels(mats); this.buildRods(mats);
    this.fireLight = new THREE.PointLight(0xff7a2f, 60, 26, 1.8); this.fireLight.position.set(0, 3, 9.6); this.cars[0].group.add(this.fireLight);
    this.headLight = new THREE.PointLight(0xffd9a0, 110, 60, 1.6); this.headLight.position.set(0, 3.4, -15); this.cars[0].group.add(this.headLight);
    this.buildBeam();
  }
  addLever(car) {
    if (car.i === 4) return;
    const f = new Forge(); f.box('iron', 0.34, 0.16, 0.5, [0, 0.08, 0], { c: IRON }); f.ring('brass', 0.24, 0.05, [0, 0.2, 0], { seg: 14, arc: Math.PI, r: [0, Math.PI / 2, 0] });
    const base = f.build(this.mats); base.position.set(1.55, car.deck[1], car.len / 2 - 1.15); car.group.add(base);
    const h = new Forge(); h.box('iron', 0.07, 1.05, 0.07, [0, 0.55, 0], { c: 0xc7ced3 }); h.cyl('brass', 0.07, 0.07, 0.34, [0, 1.12, 0], { r: [0, 0, Math.PI / 2], seg: 10 }); h.ball('glow', 0.07, [0, 1.3, 0], { c: 0xff2436, k: 4, seg: 8 });
    car.lever = h.build(this.mats); car.lever.position.copy(base.position); car.lever.rotation.x = -0.5; car.group.add(car.lever); car.leverPull = 0;
  }
  addAnchors(car) {
    const f = new Forge();
    for (const e of [0, 1]) {
      const z = e ? car.len / 2 - 0.5 : -car.len / 2 + 0.5 + (car.i === 0 ? 0.6 : 0);
      for (const sx of [-1, 1]) { f.cyl('brass', 0.08, 0.14, 0.5, [sx * 2.02, car.deck[e] + 0.25, z], { seg: 8 }); f.ring('glow', 0.13, 0.03, [sx * 2.02, car.deck[e] + 0.56, z], { c: 0xd2a14b, k: 2.4, seg: 10, rs: 4 }); }
    }
    car.group.add(f.build(this.mats, { cast: false }));
    car.anchors = [0, 1].map((e) => ({ z: e ? car.len / 2 - 1.6 : -car.len / 2 + 1.6 + (car.i === 0 ? 0.6 : 0), y: car.deck[e] }));
  }
  buildWheels(mats) {
    const f = new Forge();
    for (const sx of [-1, 1]) { f.cyl('iron', 0.5, 0.5, 0.14, [sx * 1.15, 0, 0], { r: [0, 0, Math.PI / 2], seg: 18, c: 0xb9c0c5 }); f.cyl('iron', 0.56, 0.56, 0.05, [sx * 1.05, 0, 0], { r: [0, 0, Math.PI / 2], seg: 18, c: 0xd0d6da }); for (let k = 0; k < 3; k++) f.box('iron', 0.17, 0.86, 0.1, [sx * 1.16, 0, 0], { r: [(k * Math.PI) / 3, 0, 0], c: DARK }); }
    f.cyl('iron', 0.09, 0.09, 2.3, [0, 0, 0], { r: [0, 0, Math.PI / 2], seg: 8, c: IRON });
    this.axles = [];
    this.cars.forEach((c) => {
      if (c.i === 0) for (const z of [-11.4, -10.0, 4.6, 6.4, 10, 11.8]) this.axles.push({ c, z, r: 0.5 });
      else for (const e of [-1, 1]) for (const a of [-1.05, 1.05]) this.axles.push({ c, z: e * (c.len / 2 - 3.2) + a, r: 0.5 });
    });
    this.wheels = new THREE.InstancedMesh(f.geometry('iron'), mats.iron, this.axles.length); this.wheels.frustumCulled = false; this.wheels.castShadow = true; this.wheels.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(this.wheels);
    const d = new Forge();
    for (const sx of [-1, 1]) {
      d.ring('iron', 0.78, 0.09, [sx * 1.15, 0, 0], { r: [0, Math.PI / 2, 0], seg: 28, c: 0xd0d6da }); d.cyl('iron', 0.2, 0.2, 0.3, [sx * 1.15, 0, 0], { r: [0, 0, Math.PI / 2], seg: 12, c: IRON });
      for (let k = 0; k < 12; k++) { const a = (k * Math.PI) / 6; d.box('iron', 0.08, 0.62, 0.06, [sx * 1.15, Math.cos(a) * 0.44, Math.sin(a) * 0.44], { r: [a, 0, 0], c: CRIM }); }
      const cw = (sx > 0 ? 0 : Math.PI / 2) + Math.PI; d.box('iron', 0.12, 0.34, 0.7, [sx * 1.15, Math.cos(cw) * 0.5, Math.sin(cw) * 0.5], { r: [cw, 0, 0], c: DARK });
      const a = sx > 0 ? 0 : Math.PI / 2; d.cyl('brass', 0.1, 0.1, 0.4, [sx * 1.35, Math.cos(a) * 0.42, Math.sin(a) * 0.42], { r: [0, 0, Math.PI / 2], seg: 10 });
    }
    d.cyl('iron', 0.11, 0.11, 2.3, [0, 0, 0], { r: [0, 0, Math.PI / 2], seg: 8, c: IRON });
    this.drivers = [];
    for (let k = 0; k < 4; k++) { const g = new THREE.Group(); for (const key of d.bins.keys()) { const m = new THREE.Mesh(this['drv' + key] || (this['drv' + key] = d.geometry(key)), mats[key]); m.castShadow = true; g.add(m); } g.position.set(0, 0.87, -6 + k * 2.4); this.cars[0].group.add(g); this.drivers.push(g); }
  }
  buildRods(mats) {
    this.rods = [];
    for (const sx of [1, -1]) {
      const side = new Forge(); side.box('iron', 0.09, 0.2, 7.5, [0, 0, 0], { c: 0xdfe5e9 }); for (let k = 0; k < 4; k++) side.cyl('brass', 0.17, 0.17, 0.13, [0, 0, -3.6 + k * 2.4], { r: [0, 0, Math.PI / 2], seg: 12 });
      const g = side.build(mats); g.position.x = sx * 1.46; this.cars[0].group.add(g);
      const main = new Forge(); main.box('iron', 0.1, 0.18, 3.2, [0, 0, -1.6], { c: 0xe6ebee }); main.cyl('brass', 0.19, 0.19, 0.16, [0, 0, 0], { r: [0, 0, Math.PI / 2], seg: 12 });
      const mg = main.build(mats); mg.position.x = sx * 1.58; this.cars[0].group.add(mg);
      const pis = new Forge(); pis.box('iron', 0.2, 0.5, 0.4, [0, 0, 0], { c: IRON }); pis.cyl('iron', 0.07, 0.07, 1.6, [0, 0, -0.9], { r: [Math.PI / 2, 0, 0], seg: 8, c: 0xe6ebee });
      const pg = pis.build(mats); pg.position.set(sx * 1.58, 0.95, -7); this.cars[0].group.add(pg);
      this.rods.push({ sx, g, mg, pg, a0: sx > 0 ? 0 : Math.PI / 2 });
    }
  }
  buildBeam() {
    const g = new THREE.CylinderGeometry(0.5, 11, 60, 24, 1, true); g.rotateX(Math.PI / 2); g.translate(0, 0, -30);
    this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'varying float z; varying vec3 n; varying vec3 v; void main(){ z = -position.z/60.; vec4 mv = modelViewMatrix*vec4(position,1.); n = normalize(normalMatrix*normal); v = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }',
      fragmentShader: 'varying float z; varying vec3 n; varying vec3 v; void main(){ float a = pow(clamp(1.-z,0.,1.),2.2)*pow(clamp(abs(dot(n,v)),0.,1.),1.5)*.2; gl_FragColor = vec4(vec3(1.,.82,.55)*a,1.); }',
    }));
    this.beam.position.set(0, 2.75, -11.6); this.cars[0].group.add(this.beam);
  }
  reset() {
    for (const c of this.cars) { c.state = 'on'; c.zOff = 0; c.vz = 0; c.t = 0; c.group.visible = true; c.burn = 0; c.hadBomb = false; c.leverPull = 0; }
  }
  get attachedTail() { let t = 0; for (const c of this.cars) if (c.state === 'on') t = c.i; return t; }
  /** Consist says cars from..4 are gone. */
  detach(from, gone, cause) {
    for (const g of gone) {
      const c = this.cars[g.car]; c.state = 'rolling'; c.t = 0; c.hadBomb = g.bombT >= 0 || cause === 'bomb'; c.vz = 1.2; c.side = Math.sin(g.car * 3.1 + this.dist) > 0 ? 1 : -1;
      c.derailAt = cause === 'bomb' && g.car === from ? 0.02 : cause === 'destroyed' && g.car === from ? 0.25 : 2.1 + (g.car - from) * 0.28;
    }
    const lead = this.cars[from - 1]; if (lead && lead.lever) lead.leverPull = 1;
    this.couplingBurst(from);
  }
  couplingBurst(from) {
    const c = this.cars[from - 1]; if (!c) return;
    for (let i = 0; i < 14; i++) { _v.set(0, 1, c.len / 2 + 1.3).applyMatrix4(c.group.matrixWorld); this.fx.railSparks(_v.x, _v.y, _v.z, 1); this.fx.steam(_v.x, _v.y, _v.z, 0, 4, 6, 1.4); }
  }
  worldZ(i) { return this.cars[i].z + this.cars[i].zOff; }
  /** Straight consist coordinates -> world, blending between neighbouring cars inside a gap. */
  toWorld(x, y, z, out) {
    let a = null, b = null, t = 0;
    for (const c of this.cars) {
      if (c.state === 'gone' || c.state === 'fall') continue;
      const cz = c.z + c.zOff, f = cz - c.len / 2, r = cz + c.len / 2;
      if (z >= f && z <= r) { a = c; b = null; break; }
      if (z > r && (!a || cz > a.z + a.zOff)) a = c;
      if (z < f && (!b || cz < b.z + b.zOff)) b = c;
    }
    if (!a) { a = b; b = null; }
    if (!a) return out.set(x, y, z);
    if (b) { const ra = a.z + a.zOff + a.len / 2, fb = b.z + b.zOff - b.len / 2; t = fb - ra > 12 ? 0 : clamp((z - ra) / Math.max(0.01, fb - ra), 0, 1); }
    out.set(x, y, z - (a.z + a.zOff)).applyMatrix4(a.group.matrixWorld);
    if (b && t > 0) { _v2.set(x, y, z - (b.z + b.zOff)).applyMatrix4(b.group.matrixWorld); out.lerp(_v2, t); }
    return out;
  }
  /** Car whose footprint contains consist z (or the nearest). */
  carAt(z) { let best = null, bd = 1e9; for (const c of this.cars) { if (c.state === 'gone' || c.state === 'fall') continue; const d = Math.max(0, Math.abs(z - (c.z + c.zOff)) - c.len / 2); if (d < bd) { bd = d; best = c; } } return best; }
  /** World point inside a car hull? Returns the car or null. */
  hullAt(p) {
    for (const c of this.cars) {
      if (c.state !== 'on') continue;
      _v.copy(p).applyMatrix4(c.inv);
      const top = c.id === 'RAILGUN' || c.id === 'FLAK' ? 3.2 : 4.5;
      if (Math.abs(_v.x) < 2.35 && _v.y > 0.1 && _v.y < top && Math.abs(_v.z) < c.len / 2) return c;
    }
    return null;
  }
  update(dt, s, speed, consist, calm) {
    this.s = s; this.speed = speed; const v = speed / 3.6; this.time += dt; this.dist += v * dt; this.wheelAngle += (v / 0.5) * dt;
    const k = curvature(s), jitter = calm ? 0.35 : 1, sp = clamp(speed / 160, 0.3, 1.5);
    this.boxes.length = 0;
    for (const c of this.cars) {
      const cd = consist.cars[c.i]; c.z = cd.z;
      if (c.state === 'rolling') {
        c.t += dt; c.vz += (c.t < 0.5 ? 2.2 : 7.5) * dt; c.zOff += c.vz * dt; cd.zOff = c.zOff;
        if (Math.random() < 0.6) { _v.set(Math.random() < 0.5 ? 1.15 : -1.15, 0.05, (Math.random() - 0.5) * c.len * 0.8).applyMatrix4(c.group.matrixWorld); this.fx.railSparks(_v.x, _v.y, _v.z, 1.4); }
        if (c.t > c.derailAt) {
          c.state = 'fall'; c.t = 0; c.vel.set(c.side * (4 + Math.random() * 3), 2.5 + Math.random() * 2, c.vz + 6); c.ang.set((Math.random() - 0.5) * 0.7, c.side * -0.5, c.side * -(0.8 + Math.random() * 0.5));
          if (c.hadBomb) { c.vel.y += 7; c.ang.x += 0.6; }
          if (this.onDerail) this.onDerail(c, c.hadBomb);
        }
      }
      if (c.state === 'fall') {
        c.t += dt; c.vel.y -= 13 * dt; c.vel.z += (v - c.vel.z) * 0.55 * dt; c.group.position.addScaledVector(c.vel, dt);
        _e.set(c.ang.x * dt, c.ang.y * dt, c.ang.z * dt); _q.setFromEuler(_e); c.group.quaternion.premultiply(_q);
        c.smokeT -= dt;
        if (c.smokeT <= 0) { c.smokeT = 0.035; _v.set((Math.random() - 0.5) * 3, 2 + Math.random(), (Math.random() - 0.5) * c.len * 0.8).applyMatrix4(c.group.matrixWorld); this.fx.smoke(_v.x, _v.y, _v.z, 0, 2, c.vel.z * 0.4, 1.8, 1); }
        if (!c.blown && c.t > 1.5) { c.blown = true; if (this.onPlunge) this.onPlunge(c); }
        if (c.group.position.y < -95 || c.t > 7) { c.state = 'gone'; c.group.visible = false; c.blown = false; }
        c.group.updateMatrixWorld(true); continue;
      }
      if (c.state === 'gone') continue;
      const u = -(c.z + c.zOff), bog = c.len / 2 - 3.2;
      sample(s, u + bog, 0, P); sample(s, u - bog, 0, Q);
      const dx = P.x - Q.x, dy = P.y - Q.y, dz = P.z - Q.z, L = Math.hypot(dx, dy, dz);
      // Suspension: joint bounce, hunting, and body sway lagging the curve.
      const ph = this.dist * 0.52 + c.phase * 5, joint = Math.max(0, Math.sin(ph)) ** 10;
      const bounce = (Math.sin(this.time * 17 + c.phase * 9) * 0.006 + Math.sin(this.time * 7.3 + c.phase * 4) * 0.01 + joint * 0.016) * sp * jitter;
      const swayT = -k * v * v * 0.02 + Math.sin(this.time * 2.1 + c.phase * 3) * 0.006 * sp * jitter;
      c.swayV += ((swayT - c.sway) * 30 - c.swayV * 4.5) * dt; c.sway += c.swayV * dt;
      c.group.position.set((P.x + Q.x) / 2, (P.y + Q.y) / 2 + bounce, (P.z + Q.z) / 2);
      c.group.rotation.set(Math.asin(clamp(dy / L, -1, 1)) + joint * 0.0015 * sp * jitter, Math.atan2(-dx, -dz), (P.roll + Q.roll) / 2 + c.sway);
      c.group.updateMatrixWorld(true); c.inv.copy(c.group.matrixWorld).invert();
      const zc = c.z + c.zOff;
      for (let i = 0; i < c.boxes.length; i++) { const b = c.boxes[i], d = c.defs[i]; b.z0 = zc + d[4]; b.z1 = zc + d[5]; this.boxes.push(b); }
      if (c.lever) { const tgt = c.leverPull > 0 ? 0.75 : -0.5; c.lever.rotation.x = damp(c.lever.rotation.x, tgt, 10, dt); }
      // Damage smoke.
      const hurt = 1 - cd.hp / cd.max;
      if (hurt > 0.4) { c.smokeT -= dt; if (c.smokeT <= 0) { c.smokeT = 0.3 - hurt * 0.2; _v.set(Math.sin(c.phase * 7) * 1.4, 2.6, Math.cos(c.phase * 5) * 5).applyMatrix4(c.group.matrixWorld); this.fx.smoke(_v.x, _v.y, _v.z, 0, 3, 8, 0.9, hurt > 0.7 ? 0.9 : 0.25); } }
    }
    // Wheels.
    this.axles.forEach((a, i) => {
      if (a.c.state === 'gone') { _m2.makeScale(0, 0, 0); this.wheels.setMatrixAt(i, _m2); return; }
      _q.setFromAxisAngle(_v.set(1, 0, 0), -this.wheelAngle * (a.c.state === 'on' ? 1 : 0.6) * (this.brakeK > 0.5 ? 0.15 : 1)); _m.compose(_v2.set(0, 0.5, a.z), _q, _o); _m2.multiplyMatrices(a.c.group.matrixWorld, _m); this.wheels.setMatrixAt(i, _m2);
    });
    this.wheels.instanceMatrix.needsUpdate = true;
    const th = -this.dist / 0.87;
    for (const d of this.drivers) d.rotation.x = th;
    for (const r of this.rods) {
      const a = r.a0 + th, py = Math.cos(a) * 0.42, pz = Math.sin(a) * 0.42;
      r.g.position.y = 0.87 + py; r.g.position.z = -2.4 + pz;
      const crankY = 0.87 + py, crankZ = -3.6 + pz, rod = 3.2, hy = 0.95 - crankY, hz = Math.sqrt(rod * rod - hy * hy);
      r.mg.position.y = crankY; r.mg.position.z = crankZ; r.mg.rotation.x = Math.atan2(hy, hz); r.pg.position.z = crankZ - hz;
    }
    // Smoke, steam, fire.
    const loco = this.cars[0], heat = consist.heat; this.smokeT -= dt;
    if (this.smokeT <= 0) {
      this.smokeT = consist.overdrive ? 0.022 : 0.045;
      for (const sx of [-1, 1]) { _v.set(sx * 0.46, 6.1, -9.9).applyMatrix4(loco.group.matrixWorld); this.fx.chimney(_v.x, _v.y, _v.z, heat, consist.overdrive ? 1.25 : 1); }
      if (Math.sin(th * 2) > 0.7) for (const sx of [-1, 1]) { _v.set(sx * 1.9, 0.7, -10.4).applyMatrix4(loco.group.matrixWorld); this.fx.steam(_v.x, _v.y, _v.z, sx * 9, 1, 0, 1); }
      if (consist.ventT > 0) for (const sx of [-1, 1]) for (let q = 0; q < 2; q++) { _v.set(sx * 0.5, 5, 0.6).applyMatrix4(loco.group.matrixWorld); this.fx.steam(_v.x, _v.y, _v.z, sx * 8, 22, 0, 2.2); }
    }
    this.fireLight.intensity = (40 + heat * 1.6) * (0.85 + 0.15 * Math.sin(this.time * 23) * Math.sin(this.time * 9.1));
    this.brakeK = damp(this.brakeK, consist.brakeT > 0 ? 1 : 0, 8, dt);
    const braking = consist.brakeT > 0, flange = Math.abs(k) > 0.0011;
    for (const a of this.axles) {
      if (a.c.state !== 'on') continue;
      if (braking && Math.random() < 0.5 * this.fx.quality) for (const sx of [-1, 1]) { _v.set(sx * 1.15, 0.06, a.z).applyMatrix4(a.c.group.matrixWorld); this.fx.railSparks(_v.x, _v.y, _v.z, 1.2); }
      else if (flange && Math.random() < 0.03 * sp) { _v.set(k > 0 ? -1.15 : 1.15, 0.06, a.z).applyMatrix4(a.c.group.matrixWorld); this.fx.railSparks(_v.x, _v.y, _v.z, 1); }
    }
  }
}
