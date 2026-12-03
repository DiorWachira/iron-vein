// Zero-dependency Web Audio: exhaust chug, rail joints, wind, steam, guns, and a dark-industrial pulse locked to train speed.
import { clamp, lerp } from '../core/util.js';

const MAX_VOICES = 64;
const ROOTS = [36.71, 36.71, 43.65, 32.7]; // D1 D1 F1 C1
const SCALE = [0, 3, 5, 7, 10, 12, 15];

export class LocomotiveAudio {
  constructor() { this.ctx = null; this.muted = false; this.volume = 0.8; this.music = 0.6; this.voices = 0; this.chugD = 0; this.jointD = 0; this.joint2 = -1; this.step = 0; this.nextStep = 0; this.lx = 0; this.lz = 0; this.rx = 1; this.rz = 0; this.intensity = 0; this.last = {}; }
  get ready() { return !!this.ctx && this.ctx.state === 'running'; }
  /** Must be called from a user gesture. */
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = (this.ctx = new AC());
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 5; this.comp.attack.value = 0.003; this.comp.release.value = 0.2;
    this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : this.volume; this.comp.connect(this.master); this.master.connect(c.destination);
    const bus = (g) => { const n = c.createGain(); n.gain.value = g; n.connect(this.comp); return n; };
    this.train = bus(0.75); this.sfx = bus(0.9); this.mus = bus(this.music * 0.5);
    // Iron-hall reverb from decaying noise.
    this.rev = c.createConvolver(); const L = c.sampleRate * 1.8, ir = c.createBuffer(2, L, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < L; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / L, 3.2); }
    this.rev.buffer = ir; const rg = c.createGain(); rg.gain.value = 0.22; this.rev.connect(rg); rg.connect(this.comp);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const nd = this.noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const loop = (type, f, q, g, dest) => { const s = c.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = c.createGain(); gn.gain.value = g; s.connect(fl); fl.connect(gn); gn.connect(dest); s.start(); return { f: fl.frequency, g: gn.gain }; };
    this.wind = loop('bandpass', 520, 0.8, 0, this.train); this.howl = loop('bandpass', 900, 9, 0, this.train); this.rumble = loop('lowpass', 95, 0.6, 0, this.train); this.hiss = loop('highpass', 3800, 0.5, 0, this.train); this.squeal = loop('bandpass', 2600, 14, 0, this.train); this.rain = loop('highpass', 6200, 0.4, 0, this.train);
    const osc = (type, f, g) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; const gn = c.createGain(); gn.gain.value = g; o.connect(gn); gn.connect(this.train); o.start(); return { f: o.frequency, g: gn.gain }; };
    this.whine = osc('sawtooth', 90, 0); this.arcHum = osc('square', 100, 0); this.charge = osc('sawtooth', 200, 0);
    this.nextStep = c.currentTime + 0.1;
  }
  setMuted(m) { this.muted = m; this.applyVolume(); }
  setVolume(v) { this.volume = v; this.applyVolume(); }
  setMusic(v) { this.music = v; if (this.ctx) this.mus.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.05); }
  applyVolume() { if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03); }
  suspend(on) { if (!this.ctx) return; this.paused = on; this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume * (on ? 0.18 : 1), this.ctx.currentTime, 0.1); }
  listener(cam, fwd) { this.lx = cam.x; this.ly = cam.y; this.lz = cam.z; const l = Math.hypot(fwd.x, fwd.z) || 1; this.rx = -fwd.z / l; this.rz = fwd.x / l; }
  place(p, ref) { if (!p) return [0, 1]; const dx = p.x - this.lx, dz = p.z - this.lz, d = Math.hypot(dx, p.y - (this.ly || 0), dz); return [clamp((dx * this.rx + dz * this.rz) / Math.max(8, d), -1, 1), ref / (ref + d)]; }
  gate(key, ms) { const t = performance.now(); if (t - (this.last[key] || 0) < ms) return false; this.last[key] = t; return true; }

  // ---- voices ----
  out(pan, g, dest, t, dur, wet) {
    const c = this.ctx, gn = c.createGain(), pn = c.createStereoPanner(); pn.pan.value = pan; gn.connect(pn); pn.connect(dest || this.sfx); if (wet) pn.connect(this.rev);
    this.voices++; setTimeout(() => { this.voices--; pn.disconnect(); }, (t - c.currentTime + dur) * 1000 + 120);
    gn.gain.setValueAtTime(g, t); return gn;
  }
  burst(o) { // filtered noise
    if (!this.ready || this.voices > MAX_VOICES) return; const c = this.ctx, t = o.t || c.currentTime, d = o.d, gn = this.out(o.pan || 0, 0.0001, o.dest, t, d, o.wet);
    const s = c.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = o.rate || 1; const f = c.createBiquadFilter(); f.type = o.type || 'lowpass'; f.Q.value = o.q || 0.7; f.frequency.setValueAtTime(o.f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1 || o.f0), t + d);
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(o.g, t + (o.a || 0.002)); gn.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(gn); s.start(t, Math.random() * 1.5); s.stop(t + d + 0.02);
  }
  tone(o) {
    if (!this.ready || this.voices > MAX_VOICES) return; const c = this.ctx, t = o.t || c.currentTime, d = o.d, gn = this.out(o.pan || 0, 0.0001, o.dest, t, d, o.wet);
    const s = c.createOscillator(); s.type = o.type || 'sine'; s.frequency.setValueAtTime(o.f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1 || o.f0), t + (o.glide || d)); if (o.detune) s.detune.value = o.detune;
    gn.gain.setValueAtTime(0.0001, t); gn.gain.linearRampToValueAtTime(o.g, t + (o.a || 0.003)); gn.gain.exponentialRampToValueAtTime(0.0001, t + d);
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); f.frequency.exponentialRampToValueAtTime(o.lp1 || o.lp, t + d); f.Q.value = o.lq || 1; s.connect(f); f.connect(gn); } else s.connect(gn);
    s.start(t); s.stop(t + d + 0.02);
  }
  clank(pan, g, base, d = 0.35, t, dest, wet = true) { const r = [1, 2.76, 5.4, 8.93]; for (let i = 0; i < 4; i++) this.tone({ t, type: 'sine', f0: base * r[i] * (0.98 + Math.random() * 0.04), d: d / (1 + i * 0.5), g: g / (1 + i * 1.2), pan, dest, wet: wet && i === 0 }); }

  // ---- train ----
  update(dt, s) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, k = clamp(s.speed / 220, 0, 1.15), v = s.speed / 3.6, tc = 0.12;
    this.wind.g.setTargetAtTime((0.05 + k * k * 0.34) * (0.85 + 0.15 * Math.sin(t * 0.7) + 0.1 * Math.sin(t * 2.3)), t, tc); this.wind.f.setTargetAtTime(380 + k * 620 + Math.sin(t * 0.9) * 120, t, tc);
    this.howl.g.setTargetAtTime(k * 0.1 * s.wind * (0.5 + 0.5 * Math.sin(t * 0.43)), t, tc); this.howl.f.setTargetAtTime(700 + Math.sin(t * 0.31) * 260 + k * 300, t, 0.3);
    this.rumble.g.setTargetAtTime(0.22 + k * 0.4, t, tc); this.hiss.g.setTargetAtTime(0.008 + (s.heat / 100) ** 2 * 0.05 + (s.vent ? 0.3 : 0), t, tc); this.rain.g.setTargetAtTime(s.rain * 0.06, t, 0.4);
    this.squeal.g.setTargetAtTime(s.brake ? 0.5 * k : clamp((Math.abs(s.curve) - 0.0011) * 260, 0, 1) * 0.1 * k, t, 0.06); this.squeal.f.setTargetAtTime(s.brake ? 1900 + k * 1400 : 3100, t, 0.1);
    this.whine.g.setTargetAtTime(s.overdrive ? 0.05 : 0.008, t, 0.3); this.whine.f.setTargetAtTime(40 + v * 2.6 + (s.overdrive ? 40 : 0), t, 0.2);
    this.arcHum.g.setTargetAtTime(s.arcing ? 0.045 : 0, t, 0.03); this.charge.g.setTargetAtTime(s.charge > 0.02 ? 0.03 + s.charge * 0.05 : 0, t, 0.04); this.charge.f.setTargetAtTime(140 + s.charge * 900, t, 0.04);
    if (!this.ready || this.paused) return;
    // Four exhaust beats per driver revolution; joints every 12 m, struck by each bogie in turn.
    const loud = s.onLoco ? 1 : 0.55;
    this.chugD += v * dt; const per = 5.47 / 4; let guard = 0;
    while (this.chugD >= per && guard++ < 4) { this.chugD -= per; this.beat = ((this.beat || 0) + 1) & 3; const acc = this.beat === 0 ? 1.25 : 1, fast = clamp((v - 25) / 40, 0, 1); this.burst({ f0: lerp(900, 1500, fast), f1: 220, d: lerp(0.2, 0.085, fast), g: 0.17 * acc * loud * (s.overdrive ? 1.35 : 1), type: 'bandpass', q: 0.8, dest: this.train }); if (this.beat === 0) this.tone({ f0: 74, f1: 38, d: 0.12, g: 0.16 * loud, dest: this.train }); }
    if (guard >= 4) this.chugD = 0;
    this.jointD += v * dt; guard = 0;
    while (this.jointD >= 12 && guard++ < 3) { this.jointD -= 12; const gap = 2.1 / Math.max(8, v), g = 0.2 * clamp(v / 40, 0.4, 1.2); for (const o of [0, gap, gap + 0.1, gap * 2 + 0.1]) this.railJoint(t + o, g * (o ? 0.8 : 1)); }
    if (guard >= 3) this.jointD = 0;
    this.sequence(t, s);
  }
  railJoint(t, g) { this.burst({ t, f0: 2400, f1: 500, d: 0.045, g, type: 'bandpass', q: 2.2, dest: this.train }); this.tone({ t, f0: 190, f1: 92, d: 0.07, g: g * 0.9, type: 'triangle', dest: this.train }); }
  sequence(t, s) {
    const want = s.boss ? 1 : clamp(s.threat, 0, 1); this.intensity += (want - this.intensity) * 0.02; const I = this.intensity, bpm = 96 + clamp(s.speed, 80, 240) * 0.17, d16 = 60 / bpm / 4; if (this.nextStep < t - 0.3) this.nextStep = t + 0.02;
    while (this.nextStep < t + 0.1) {
      const st = this.step % 16, bar = (this.step >> 4) % 4, T = this.nextStep, root = ROOTS[bar] * (s.boss ? 0.944 : 1), M = this.mus;
      if (st % 4 === 0 && I > 0.12) { this.tone({ t: T, f0: 130, f1: 40, d: 0.2, g: 0.5 * (0.5 + I * 0.5), glide: 0.07, dest: M }); this.burst({ t: T, f0: 3000, f1: 300, d: 0.02, g: 0.12, dest: M }); }
      if (st % 2 === 0 || I > 0.6) { const acc = [1, 0, 0.5, 0.7, 0.9, 0, 0.6, 0.8, 1, 0.3, 0.5, 0.7, 0.9, 0.2, 0.7, 0.6][st]; if (acc > 0.05) this.tone({ t: T, type: 'sawtooth', f0: root * 2, d: d16 * 1.6, g: 0.16 * acc * (0.35 + I * 0.65), lp: 180 + I * 900 * acc, lp1: 90, lq: 6, dest: M }); }
      if ((st === 4 || st === 12) && I > 0.3) { this.burst({ t: T, f0: 2200, f1: 700, d: 0.16, g: 0.26 * I, type: 'bandpass', q: 0.9, dest: M, wet: true }); this.clank(0.2, 0.06 * I, 310, 0.25, T, M); }
      if (st % 2 === 1 && I > 0.45) this.burst({ t: T, f0: 8000, d: 0.03, g: 0.06 * I, type: 'highpass', dest: M, pan: st & 2 ? 0.3 : -0.3 });
      if (st === 0) { const ch = [0, 7, bar === 2 ? 4 : 3]; for (const n of ch) for (const det of [-7, 6]) this.tone({ t: T, type: 'sawtooth', f0: root * 4 * Math.pow(2, n / 12), d: d16 * 17, a: d16 * 5, g: 0.028 + I * 0.012, lp: 420 + I * 500, lp1: 300, detune: det, dest: M, wet: true }); if (bar === 0 && s.boss) this.bell(T); }
      if (s.boss && st % 3 === 0 && I > 0.6) this.tone({ t: T, type: 'square', f0: root * 8 * Math.pow(2, SCALE[(this.step * 5) % 7] / 12), d: d16 * 1.2, g: 0.035, lp: 1800, dest: M, wet: true });
      this.step++; this.nextStep += d16;
    }
  }
  bell(t) { for (const [r, g, d] of [[0.5, 0.2, 3.4], [1, 0.16, 2.6], [1.2, 0.1, 2], [1.5, 0.07, 1.6], [2, 0.09, 1.5], [2.74, 0.04, 1]]) this.tone({ t, f0: 146.8 * r, d, g, dest: this.mus, wet: true }); }

  // ---- one-shots ----
  flak() { if (!this.ready) return; this.tone({ f0: 165, f1: 46, d: 0.13, g: 0.36, glide: 0.08 }); this.burst({ f0: 2600, f1: 300, d: 0.1, g: 0.3 }); }
  airburst(p) { if (!this.gate('air', 45)) return; const [pan, k] = this.place(p, 60); this.burst({ f0: 1100, f1: 120, d: 0.28, g: 0.5 * k, pan, wet: true }); }
  rail(oc) { if (!this.ready) return; this.burst({ f0: 9000, f1: 400, d: 0.22, g: 0.5, type: 'bandpass', q: 1.2, wet: true }); this.tone({ type: 'sawtooth', f0: 2400, f1: 60, d: 0.4, g: 0.26, lp: 5000, lp1: 200, wet: true }); this.tone({ f0: 120, f1: 28, d: 0.6 + oc * 0.4, g: 0.7, glide: 0.2 }); for (let i = 0; i < 6; i++) this.burst({ t: this.ctx.currentTime + 0.05 + i * 0.03 + Math.random() * 0.03, f0: 5000 + Math.random() * 3000, d: 0.02, g: 0.14, type: 'highpass' }); }
  charged() { this.tone({ type: 'triangle', f0: 1320, d: 0.25, g: 0.16, wet: true }); this.tone({ type: 'triangle', f0: 1980, d: 0.25, g: 0.1 }); }
  arc() { if (!this.gate('arc', 60)) return; this.burst({ f0: 4200 + Math.random() * 2500, f1: 1500, d: 0.07, g: 0.26, type: 'bandpass', q: 1.5 }); this.tone({ type: 'square', f0: 90 + Math.random() * 50, f1: 60, d: 0.06, g: 0.1 }); }
  nova() { this.burst({ f0: 6000, f1: 200, d: 0.9, g: 0.55, type: 'bandpass', q: 0.7, wet: true }); this.tone({ type: 'sawtooth', f0: 60, f1: 420, d: 0.5, g: 0.2, lp: 2500 }); this.tone({ f0: 90, f1: 24, d: 1.1, g: 0.7 }); }
  carbine() { this.burst({ f0: 5200, f1: 800, d: 0.06, g: 0.24, type: 'bandpass', q: 1 }); this.tone({ type: 'square', f0: 620, f1: 140, d: 0.06, g: 0.09, lp: 2600 }); }
  overheat() { this.burst({ f0: 5000, f1: 2000, d: 0.9, g: 0.22, type: 'highpass' }); this.tone({ type: 'square', f0: 220, f1: 160, d: 0.3, g: 0.1, lp: 900 }); }
  explosion(p, k = 1) { const [pan, g] = this.place(p, 70); if (!this.gate('ex' + (k > 1.4 ? 'b' : 's'), 50)) return; this.burst({ f0: 900, f1: 50, d: 0.7 + k * 0.5, g: 0.8 * g * Math.min(1.4, k), pan, wet: true }); this.tone({ f0: 95, f1: 22, d: 0.6 + k * 0.4, g: 0.7 * g * Math.min(1.3, k), glide: 0.3, pan }); if (k > 1) for (let i = 0; i < 4; i++) this.clank(pan, 0.06 * g, 180 + Math.random() * 400, 0.4, this.ready ? this.ctx.currentTime + 0.1 + Math.random() * 0.4 : 0); }
  enemyFire(p, big) { if (!this.gate('ef' + (big ? 1 : 0), big ? 80 : 55)) return; const [pan, g] = this.place(p, 45); this.burst({ f0: big ? 900 : 2600, f1: big ? 90 : 600, d: big ? 0.3 : 0.07, g: (big ? 0.6 : 0.24) * g, pan, type: big ? 'lowpass' : 'bandpass', wet: big }); }
  trainHit(p, big) { const [pan, g] = this.place(p, 40); if (!this.gate('th', 60)) return; this.clank(pan, (big ? 0.22 : 0.1) * g, 150 + Math.random() * 120, big ? 0.8 : 0.35); if (big) this.explosion(p, 0.9); }
  hitmark(kill) { this.tone({ type: 'triangle', f0: kill ? 620 : 1450, f1: kill ? 310 : 1300, d: kill ? 0.14 : 0.035, g: kill ? 0.16 : 0.07 }); }
  beep(p, t) { const [pan, g] = this.place(p, 80); this.tone({ type: 'square', f0: t < 5 ? 1180 : 880, d: 0.07, g: 0.13 * (0.4 + g), pan, lp: 3000 }); }
  clamp(p) { const [pan, g] = this.place(p, 90); this.clank(pan, 0.4 * (0.4 + g), 120, 0.9); }
  alarm() { const t = this.ready ? this.ctx.currentTime : 0; for (let i = 0; i < 3; i++) this.tone({ t: t + i * 0.22, type: 'sawtooth', f0: 392, f1: 370, d: 0.16, g: 0.13, lp: 1600 }); }
  disarm() { this.clank(0, 0.2, 420, 0.5); this.tone({ type: 'triangle', f0: 660, f1: 990, d: 0.25, g: 0.12 }); }
  lever() { this.clank(0, 0.35, 95, 0.9); this.burst({ f0: 4000, f1: 900, d: 0.8, g: 0.35, type: 'bandpass', q: 0.8, wet: true }); this.tone({ f0: 70, f1: 30, d: 0.5, g: 0.5 }); }
  whistle(long) { const t = this.ready ? this.ctx.currentTime : 0, d = long ? 1.5 : 0.55; for (const f of [311, 370, 466, 554]) this.tone({ t, type: 'triangle', f0: f * 0.96, f1: f, glide: 0.12, d, a: 0.08, g: 0.07, wet: true }); this.burst({ t, f0: 2600, f1: 2400, d, a: 0.06, g: 0.06, type: 'bandpass', q: 1 }); }
  steamBurst() { this.burst({ f0: 7000, f1: 1500, d: 1.4, g: 0.5, type: 'highpass', wet: true }); }
  thunder(near, px, pz) { if (!this.ready) return; const d = near ? 0.04 : 0.35 + Math.random() * 1.3, t = this.ctx.currentTime + d, pan = px === undefined ? 0 : this.place({ x: px, y: 50, z: pz }, 100)[0] * 0.7; if (near) this.burst({ t: t - 0.02, f0: 8000, f1: 700, d: 0.2, g: 0.6, type: 'bandpass', q: 0.6, wet: true }); this.burst({ t, f0: near ? 700 : 260, f1: 40, d: near ? 2.4 : 3.2, g: near ? 0.9 : 0.5, a: near ? 0.01 : 0.2, pan, wet: true }); this.tone({ t, f0: 48, f1: 24, d: 2, g: near ? 0.5 : 0.2, a: 0.05 }); }
  step2() { if (!this.gate('st', 120)) return; this.burst({ f0: 1400, f1: 300, d: 0.05, g: 0.07, type: 'bandpass', q: 1.4 }); this.tone({ f0: 240 + Math.random() * 60, f1: 130, d: 0.06, g: 0.05 }); }
  jump() { this.burst({ f0: 800, f1: 1600, d: 0.12, g: 0.1, type: 'bandpass', q: 1 }); }
  land(k) { this.tone({ f0: 130, f1: 60, d: 0.12, g: 0.16 * k }); this.clank(0, 0.05 * k, 260, 0.18); }
  dash() { this.burst({ f0: 900, f1: 4200, d: 0.22, g: 0.22, type: 'bandpass', q: 1.2 }); this.tone({ type: 'sawtooth', f0: 110, f1: 440, d: 0.2, g: 0.08, lp: 1600 }); }
  zip() { this.burst({ f0: 1600, f1: 5200, d: 0.4, g: 0.2, type: 'bandpass', q: 4 }); this.clank(0, 0.14, 520, 0.4); }
  mount() { this.clank(0, 0.16, 200, 0.4); this.burst({ f0: 900, f1: 300, d: 0.2, g: 0.12 }); }
  hurt() { if (!this.gate('hu', 140)) return; this.tone({ f0: 180, f1: 70, d: 0.2, g: 0.3 }); this.burst({ f0: 700, f1: 200, d: 0.15, g: 0.2 }); }
  ui() { this.start(); this.clank(0, 0.06, 640, 0.16); }
  waveStart(boss) { this.whistle(true); if (boss && this.ready) { const t = this.ctx.currentTime; for (let i = 0; i < 3; i++) this.bell(t + i * 1.4); } }
  waveClear() { const t = this.ready ? this.ctx.currentTime : 0; [0, 7, 12].forEach((n, i) => this.tone({ t: t + i * 0.14, type: 'triangle', f0: 293.7 * Math.pow(2, n / 12), d: 0.9, g: 0.12, wet: true })); }
  victory() { const t = this.ready ? this.ctx.currentTime : 0; [0, 4, 7, 12, 16].forEach((n, i) => this.tone({ t: t + i * 0.2, type: 'sawtooth', f0: 146.8 * Math.pow(2, n / 12), d: 3, g: 0.07, lp: 1500, lp1: 400, wet: true })); this.whistle(true); }
  defeat() { this.tone({ type: 'sawtooth', f0: 110, f1: 36, d: 3, g: 0.25, lp: 900, lp1: 100, wet: true }); if (this.ready) this.bell(this.ctx.currentTime + 0.4); }
}
