// State machine, fixed-timestep loop, hit-stop, cameras, HUD feed and the conductor's inspector.
import * as THREE from 'three';
import { makeMaterials, makeEnvironment } from './core/forge.js';
import { Post } from './core/post.js';
import { Input } from './core/input.js';
import { Consist } from './core/consist.js';
import { WaveDirector, WAVES } from './core/waves.js';
import { segmentSphere } from './core/ballistics.js';
import { curvature } from './core/track.js';
import { clamp, damp, lerp, smooth } from './core/util.js';
import { ViaductStreamer } from './world/viaductStreamer.js';
import { IronVeinTrain } from './entities/ironVeinTrain.js';
import { Operative, Turret, Gunnery, dirFrom } from './entities/playerAndTurrets.js';
import { EnemyManager } from './entities/enemiesAndConvoys.js';
import { CombatFX, MARK } from './combat/ballisticsAndFX.js';
import { LocomotiveAudio } from './audio/locomotiveAudio.js';
import { Hud, carName } from './ui/hud.js';
import { Guide } from './ui/guide.js';
import { hydrateTextura, setTextura } from './ui/textura.js';

const $ = (id) => document.getElementById(id);
const STEP = 1 / 120;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const DEFAULTS = { sens: 1, vol: 0.8, mus: 0.6, shake: 1, fov: 72, quality: 'auto', invert: false, calm: matchMedia('(prefers-reduced-motion: reduce)').matches };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage unavailable */ } } };
const WAVE_WEATHER = ['clear', 'clear', 'tempest', 'tempest', 'ash', 'ash', 'tempest', 'tempest'];
const CAM = { FLAK: { up: 1.8, back: 4.5, zb: 3.0 }, RAILGUN: { up: 1.35, back: 5.0, zb: 2.4 }, TESLA: { up: 3.5, back: 5.6, zb: 4.6 } };

export class Game {
  constructor() {
    this.settings = { ...DEFAULTS, ...store.get('ironvein.settings', {}) };
    this.state = 'loading'; this.pauses = new Set(); this.acc = 0; this.hitstop = 0; this.slow = 1; this.time = 0; this.frameMs = 16; this.odd = false; this.pr = 1;
    this.score = 0; this.distance = 0; this.kills = 0; this.rest = 0; this.demo = false; this.endless = false; this.weatherLock = false; this.speedLock = 0; this.hold = 0; this.holdKind = ''; this.camT = 0; this.camPos = new THREE.Vector3(); this.camDir = new THREE.Vector3(0, 0, -1); this.tPivot = new THREE.Vector3(0, 4, 0); this.lastTurret = null; this.fov = 72; this.threatList = []; this.inspectorSeen = false;
  }
  async init(progress) {
    const canvas = $('scene');
    const r = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.outputColorSpace = THREE.SRGBColorSpace; r.info.autoReset = false;
    const tick = async (t) => { progress(t); await new Promise((ok) => { let done = false; const f = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(f); setTimeout(f, 60); }); };
    await tick('Rolling boiler plate…');
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(72, 1, 0.15, 4200); this.mats = makeMaterials();
    this.scene.environment = makeEnvironment(r); this.scene.environmentIntensity = 1.15;
    await tick('Raising the viaduct…'); this.world = new ViaductStreamer(this.scene, this.mats);
    await tick('Coupling the carriages…'); this.fx = new CombatFX(this.scene, this.mats); this.consist = new Consist(); this.train = new IronVeinTrain(this.scene, this.mats, this.fx);
    this.train.update(0.016, this.world.s, 120, this.consist, false);
    await tick('Arming the turrets…');
    this.turrets = [[1, 'RAILGUN'], [2, 'TESLA'], [3, 'FLAK']].map(([i, id]) => new Turret(id, this.train.cars[i], this.mats, this.fx));
    this.player = new Operative(this.scene, this.mats, this.fx, this.train); this.gunnery = new Gunnery(this.fx); this.enemies = new EnemyManager(this.scene, this.mats, this.fx, this.train); this.waves = new WaveDirector();
    this.audio = new LocomotiveAudio(); this.post = new Post(r); this.input = new Input(canvas); this.hud = new Hud();
    this.world.rodTarget = new THREE.Vector3(); this.world.onStrike = (rod, x, z) => this.onStrike(rod, x, z);
    this.train.onDerail = (c, bomb) => { _a.setFromMatrixPosition(c.group.matrixWorld); this.fx.explosion(_a, bomb ? 3.2 : 1.6); this.audio.explosion(_a, bomb ? 2.4 : 1.4); this.shakeAt(_a, bomb ? 0.9 : 0.5); if (bomb) this.freeze(0.09); };
    this.train.onPlunge = (c) => { _a.setFromMatrixPosition(c.group.matrixWorld); this.fx.explosion(_a, 3); this.audio.explosion(_a, 2); };
    this.fx.onBurst = (p) => this.audio.airburst(p);
    this.input.onLockLost = () => { if (this.state === 'play') this.pauseGame(); };
    this.autoK = clamp(store.get('ironvein.scale', 1), 0.5, 1); this.post.setSamples(this.autoK < 0.85 ? 2 : 4);
    this.bindUI(); this.applySettings(); this.resize(); addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play' && !this.demo) this.pauseGame(); });
    await tick('Opening the regulator…');
    this.toTitle(); this.update(1 / 60); this.warmUp(); this.render();
    this.last = performance.now();
    const loop = (t) => { requestAnimationFrame(loop); if (!this.manual) this.frame(t); };
    requestAnimationFrame(loop);
  }
  /** Draw one of everything once, so no shader compiles in the middle of a fight. */
  warmUp() {
    const E = this.enemies, made = Object.keys(E.protos).map((k, i) => { const o = E.clone(k); o.position.set((i - 6) * 6, 8, -60); return o; });
    const vis = [this.player.root, ...this.player.coat.meshes, this.world.bolt, this.world.embers, this.world.rain, this.fx.markers.mesh].map((m) => { const v = m.visible; m.visible = true; return [m, v]; });
    this.camera.position.set(0, 12, 20); this.camera.lookAt(0, 4, -40); this.camera.updateMatrixWorld(); const n = this.fx.mesh.count; this.fx.mesh.count = 1; this.render(); this.fx.mesh.count = n;
    for (const [m, v] of vis) m.visible = v; for (const o of made) E.root.remove(o);
  }
  // ---------- lifecycle ----------
  resetRun() {
    this.consist.reset(); this.consist.baseSpeed = this.speedLock || 140; this.train.reset(); this.enemies.reset(); this.fx.reset(); this.waves.reset(); for (const t of this.turrets) t.reset(); this.player.dismount();
    this.score = 0; this.distance = 0; this.kills = 0; this.winT = 0; this.rest = 3.5; this.endless = false; this.hitstop = 0; this.hold = 0; this.camT = 0; this.lastTurret = null; this.hud.clear(); if (!this.weatherLock) this.world.setWeather('clear');
    this.train.update(0.001, this.world.s, this.consist.speed, this.consist, true); this.player.respawnOn(3); this.player.yaw = 0; this.player.pitch = -0.1; this.player.events.length = 0; this.consist.drain(); this.enemies.events.length = 0;
  }
  setState(s) { this.state = s; document.body.dataset.state = s; $('title').hidden = s !== 'title'; this.hud.show(s === 'play' || s === 'end' || this.demo); this.input.enabled = s === 'play' && !this.pauses.size; }
  toTitle() { this.resetRun(); this.pauses.clear(); this.setState('title'); this.input.unlock(); this.input.clear(); this.audio.suspend(false); const b = store.get('ironvein.best', null); $('best').textContent = b ? `Best run: ${b.score.toLocaleString()} points, ${(b.distance / 1000).toFixed(1)} km, ${b.cars} carriages home.` : 'No run on record yet.'; }
  start() { this.audio.start(); this.audio.suspend(false); this.resetRun(); this.demo = false; this.pauses.clear(); this.setState('play'); $('invite').hidden = true; this.input.clear(); this.input.lock(); $('scene').focus({ preventScroll: true }); this.audio.whistle(true); this.hud.banner('gothic express', 'WASD to run. E at a turret to man it.', 4); }
  pauseGame() { if (this.state !== 'play' || $('pause').open) return; this.setPause('menu', true); $('pause').showModal(); }
  resume() { if ($('pause').open) $('pause').close(); this.setPause('menu', false); if (this.state === 'play') { this.input.lock(); $('scene').focus({ preventScroll: true }); } }
  setPause(k, on) { if (on) this.pauses.add(k); else this.pauses.delete(k); this.input.enabled = this.state === 'play' && !this.pauses.size; if (on) { this.input.clear(); this.input.unlock(); } if (this.state === 'play') this.audio.suspend(this.pauses.size > 0); }
  end(won) {
    if (this.state !== 'play') return; this.setState('end'); this.input.unlock(); this.input.clear(); const cars = this.consist.attachedCount; if (won) this.score += cars * 1000; this.hud.prompt(null);
    const best = store.get('ironvein.best', null); if (!best || this.score > best.score) store.set('ironvein.best', { score: this.score, distance: this.distance, cars });
    if (won) this.audio.victory(); else { this.audio.defeat(); this.freeze(0.25); _a.set(0, 3, this.train.cars[0].z); for (let i = 0; i < 4; i++) { _b.copy(_a); _b.z += (i - 1.5) * 6; this.fx.explosion(_b, 2.6); } this.shakeAt(_a, 1); }
    setTextura($('end-name'), won ? 'terminus' : 'cold iron'); $('end-text').textContent = won ? 'The Dreadnought is down and the Iron-Vein is home.' : 'The locomotive is gone, and the line goes quiet.';
    const rows = [['Points', this.score.toLocaleString()], ['Distance', `${(this.distance / 1000).toFixed(1)} km`], ['Waves held', String(Math.max(0, this.waves.n + (won ? 1 : 0)))], ['Kills', String(this.kills)], ['Carriages home', `${won ? cars : Math.max(0, cars - 1)} of 5`]];
    $('tally').replaceChildren(...rows.flatMap(([k, v]) => { const t = document.createElement('dt'), d = document.createElement('dd'); t.textContent = k; d.textContent = v; return [t, d]; }));
    $('btn-endless').hidden = !won; setTimeout(() => { if (this.state === 'end' && !$('end').open) $('end').showModal(); }, this.manual ? 0 : 2200);
  }
  freeze(s) { if (!this.settings.calm) this.hitstop = Math.max(this.hitstop, s); }
  shakeAt(p, k) { const d = p.distanceTo(this.camPos), f = k * clamp(1 - d / 160, 0, 1); this.fx.shake.add(f); if (d > 0.1) { _d.copy(this.camPos).sub(p).normalize(); this.fx.shake.kick(_d.x * f * 2, _d.y * f * 2, _d.z * f * 2); } }

  // ---------- frame ----------
  frame(t) {
    const dt = Math.min(0.1, (t - this.last) / 1000); this.last = t; if (dt <= 0) return;
    this.frameMs = damp(this.frameMs, dt * 1000, 1.5, dt); this.adapt(dt);
    this.update(dt); this.render();
  }
  adapt(dt) {
    if ((this.warmT = (this.warmT || 0) + dt) < 4) { this.frameMs = 16; return; } // ignore boot-time hitches
    this.adaptT = (this.adaptT || 0) + dt; if (this.adaptT < 1.2) return; this.adaptT = 0; if (this.settings.quality !== 'auto' || document.hidden) return;
    const old = this.autoK ?? 1; let k = old; if (this.frameMs > 20) { this.slowT = (this.slowT || 0) + 1; if (this.slowT > 1) { k = Math.max(0.5, old - 0.15); this.slowT = 0; } } else if (this.frameMs < 14.5 || (this.frameMs < 17.2 && old < 1)) { this.okT = (this.okT || 0) + 1; if (this.okT > 8) { k = Math.min(1, old + 0.1); this.okT = 0; } } if (this.frameMs > 17.2) this.okT = 0;
    if (k !== old) { this.autoK = k; store.set('ironvein.scale', k); this.post.setSamples(k < 0.85 ? 2 : 4); this.resize(); }
  }
  /** Run the simulation for `seconds` synchronously (tests and review). */
  advance(seconds, render = true) { this.manual = true; const n = Math.max(1, Math.round(seconds * 60)); for (let i = 0; i < n; i++) this.update(1 / 60); if (render) this.render(); }
  update(dt) {
    const playing = this.state === 'play' || this.state === 'end', frozen = this.pauses.size > 0;
    if (this.hitstop > 0) this.hitstop -= dt;
    const sdt = frozen ? 0 : this.hitstop > 0 ? dt * 0.04 : dt; this.time += sdt;
    this.look();
    if (this.state === 'play' && !frozen) { if (this.input.took('pause')) { this.pauseGame(); } if (this.input.took('inspector')) this.toggleInspector(); if (this.input.took('hud')) this.hud.root.classList.toggle('min'); }
    const c = this.consist; this.fx.wind = c.speed / 3.6;
    if (sdt > 0) {
      c.tick(sdt); if (this.state === 'end' && c.dead) { c.speed = Math.max(30, c.speed - 25 * sdt); c.overdrive = false; }
      const v = c.speed / 3.6; if (this.state === 'play') this.distance += v * sdt;
      this.world.update(sdt, c.speed, this.camera, this.settings.calm); this.train.update(sdt, this.world.s, c.speed, c, this.settings.calm);
      this.world.rodTarget.set(0, 8, 0).applyMatrix4(this.train.cars[2].group.matrixWorld); this.hasRod = c.cars[2].attached;
      for (const t of this.turrets) t.update(sdt);
      if (playing) {
        this.acc = Math.min(this.acc + sdt, 0.1);
        this.aimFrame();
        while (this.acc >= STEP) { this.acc -= STEP; this.step(STEP); }
      }
      this.handleEvents();
    }
    const alpha = clamp(this.acc / STEP, 0, 1);
    this.player.root.visible = playing || this.demo;
    if (playing || this.demo) { this.player.fireHeld = this.input.fire; this.player.render(Math.max(sdt, 1e-4), alpha, c.speed, this.player.pitch); } else { this.player.coat.visible = false; }
    this.cameraUpdate(dt, sdt);
    this.markersUpdate();
    this.fx.update(sdt, this.camera, this.world.w);
    this.camera.getWorldDirection(_d); this.audio.listener(this.camPos, _d);
    const t = this.player.turret;
    this.audio.update(dt, { speed: frozen ? 0 : c.speed, heat: c.heat, vent: c.ventT > 0, brake: c.brakeT > 0, overdrive: c.overdrive, curve: curvature(this.world.s), wind: this.world.w.wind, rain: this.world.w.rain, arcing: !!(t && t.id === 'TESLA' && this.input.fire && !t.locked), charge: t && t.id === 'RAILGUN' ? t.charge : 0, threat: this.state === 'play' ? 0.25 + this.enemies.alive * 0.09 : 0.12, boss: !!(this.enemies.boss && !this.enemies.boss.done), onLoco: (this.train.carAt(this.player.body.z) || {}).i === 0 });
    if (playing || this.demo) this.hudUpdate(dt);
    if (this.inspectorOpen) { this.perfT = (this.perfT || 0) - dt; if (this.perfT <= 0) { this.perfT = 0.4; const i = this.renderer.info; $('perf').textContent = `${Math.round(1000 / this.frameMs)} fps, ${i.render.calls} draws, ${(i.render.triangles / 1000).toFixed(0)}k triangles, scale ${this.pr.toFixed(2)}`; } }
  }
  look() {
    const i = this.input; if (!(i.dx || i.dy)) return; if (this.state === 'play' && !this.pauses.size) { const k = 0.0022 * this.settings.sens * (this.fov / 72); this.player.yaw -= i.dx * k; this.player.pitch = clamp(this.player.pitch - i.dy * k * (this.settings.invert ? -1 : 1), -1.15, 1.35); } i.dx = i.dy = 0;
  }
  aimFrame() {
    // Crosshair ray is taken from the current camera, so what you see is what you shoot.
    const p = this.player; dirFrom(p.yaw, p.pitch, this.camDir); const t = p.turret;
    this.fx.markers.begin();
    if (t) { this.gunnery.solve(t, this.enemies.contacts, this.camPos, this.camDir, this.fx.markers); }
    else {
      this.gunnery.locked = false; this.gunnery.best = null; let best = 150; const o = this.camPos; _b.copy(o).addScaledVector(this.camDir, 150);
      for (const s of this.enemies.targets) { const u = segmentSphere(o.x, o.y, o.z, _b.x, _b.y, _b.z, s.x, s.y, s.z, s.r * 1.15); if (u > 0.02 && u * 150 < best) best = u * 150; }
      p.aim.copy(o).addScaledVector(this.camDir, Math.max(6, best));
    }
    this.markersFresh = true;
  }
  step(dt) {
    const c = this.consist, p = this.player, inp = this.input, live = this.state === 'play';
    if (live) {
      if (inp.took('overdrive')) { if (!c.overdrive && c.ventT > 0) this.hud.log('Boiler is venting', 'bad'); else c.setOverdrive(!c.overdrive); }
      if (inp.took('brake') && !c.brake()) this.hud.log(c.ventT > 0 ? 'Boiler is venting' : `Brake cooling: ${Math.ceil(c.brakeCd)} s`);
    }
    this.interact(dt, live);
    const ctx = { input: inp, boxes: this.train.boxes, consist: c };
    if (live || p.state !== 'foot') p.step(dt, ctx);
    if (p.turret && !p.turret.alive) { p.dismount(); p.invuln = 1; }
    const hooks = this.hooks || (this.hooks = { hitEnemy: (t, dmg, shot) => { if (t.owner.noAim && t.owner.kind === 'armour') return; this.enemies.hit(t.owner, dmg, shot.kind); }, hitTrain: (s) => this.hitTrain(s) });
    if (live) {
      if (p.turret) {
        const t = p.turret; t.slew(dt, this.gunnery.dir);
        this.gunnery.operate(t, dt, { fire: inp.fire, fireEdge: inp.fireEdge, alt: inp.alt, altEdge: inp.altEdge, altUp: inp.altUp, consist: c, contacts: this.enemies.contacts, hit: (e, d, how) => this.enemies.hit(e, d, how), emit: (k, d) => this.gunEvent(k, d) });
        if (!p.turret) this.lastTurret = t;
      } else if (inp.fire) p.shoot(dt, p.aim);
    }
    this.odd = !this.odd; if (this.odd) this.enemies.step(dt * 2, { consist: c, player: p, s: this.world.s });
    this.fx.stepShots(dt, this.enemies.targets, hooks);
    if (live) this.waveStep(dt);
    inp.endStep();
  }
  gunEvent(k, d) { const a = this.audio; if (k === 'flak') a.flak(); else if (k === 'rail') { a.rail(d.oc); if (d.oc > 0.6) this.freeze(0.04); } else if (k === 'arc') a.arc(); else if (k === 'nova') { a.nova(); this.freeze(0.07); } else if (k === 'overheat') { a.overheat(); this.hud.log('Turret overheated', 'bad'); } else if (k === 'charged') a.charged(); }
  hitTrain(s) {
    const p = this.player; _a.copy(p.world); _a.y += 1;
    if (p.state !== 'down' && _a.distanceTo(s.p) < (p.state === 'turret' ? 0.6 : 0.85)) { if (p.damage(s.dmg * (s.kind === 'shell' ? 1.6 : 1))) { this.fx.impact(s.p, s.v, 0.5); return true; } }
    const car = this.train.hullAt(s.p); if (!car) return false;
    this.consist.damage(car.i, s.dmg); this.fx.impact(s.p, s.v, s.kind === 'shell' ? 2 : 1); if (this.consist.shield > 0 && this.hasRod) this.fx.arcHit(s.p); if (s.kind === 'shell') { this.fx.explosion(s.p, 0.5); this.shakeAt(s.p, 0.22); if (p.world.distanceTo(s.p) < 3.2) p.damage(8); }
    this.audio.trainHit(s.p, s.kind === 'shell'); return true;
  }
  // ---------- interactions ----------
  interact(dt, live) {
    const p = this.player, b = p.body; let pr = null;
    if (!live || p.state === 'down' || p.state === 'zip' || p.state === 'mantle') { this.prompt = null; this.hold = 0; return; }
    if (p.state === 'turret') { this.prompt = null; this.hold = 0; return; }
    for (const e of this.enemies.contacts) if (!e.dead && e.kind === 'pod' && e.state === 'clamped' && e.p.distanceTo(p.world) < 3.4) { pr = { kind: 'disarm', text: 'Hold to disarm the charge', need: 1.25, e, danger: true }; break; }
    if (!pr) for (const t of this.turrets) if (t.alive) { const dz = t.car.z - b.z, d = Math.hypot(b.x, dz); if (d < 2.9 && Math.abs(b.y - t.seatY) < 1.6) { pr = { kind: 'mount', text: `Man the ${t.stats.name}`, t, need: 0 }; break; } }
    if (!pr) for (let i = 0; i < 4; i++) { const car = this.train.cars[i], nx = this.consist.cars[i + 1]; if (car.state !== 'on' || !nx.attached) continue; const dz = car.z + car.len / 2 - 1.15 - b.z, dx = 1.55 - b.x; if (Math.hypot(dx, dz) < 1.9 && Math.abs(b.y - car.deck[1]) < 1) { const lost = this.consist.cars.slice(i + 1).filter((k) => k.attached).map((k) => carName(k.id)).join(', '); pr = { kind: 'lever', text: `Hold to cut loose: ${lost}`, i: i + 1, need: 0.7, danger: true }; break; } }
    const key = pr ? pr.kind + (pr.i || '') : ''; if (key !== this.holdKind) { this.hold = 0; this.holdKind = key; }
    if (pr) {
      if (pr.kind === 'mount') { if (this.input.took('use')) { p.mount(pr.t); this.audio.mount(); this.prompt = null; return; } }
      else if (this.input.down.has('use')) { this.hold += dt; if (this.hold >= pr.need) { this.hold = 0; this.input.down.delete('use'); if (pr.kind === 'disarm') { this.consist.disarm(pr.e.car.i); pr.e.dead = true; this.enemies.root.remove(pr.e.obj); this.fx.steam(pr.e.p.x, pr.e.p.y, pr.e.p.z, 0, 4, 2, 2); this.score += 120; this.audio.disarm(); } else { this.consist.decouple(pr.i); this.audio.lever(); this.freeze(0.06); } } } else this.hold = Math.max(0, this.hold - dt * 2);
      pr.k = pr.need ? this.hold / pr.need : 0;
    }
    this.prompt = pr;
  }
  // ---------- waves ----------
  waveStep(dt) {
    const alive = this.enemies.alive;
    if (!this.waves.active) { if (this.winT > 0) { this.winT -= dt; if (this.winT <= 0) this.end(true); return; } this.rest -= dt; if (this.rest <= 0) this.beginWave(this.waves.n + 1); return; }
    for (const [, kind, n, o] of this.waves.tick(dt, alive)) this.enemies.spawn(kind, n, o || {});
    if (this.waves.cleared(this.enemies.alive)) {
      this.waves.active = false; this.rest = 9; this.score += 300; this.consist.repair(28); this.player.hp = Math.min(100, this.player.hp + 40); this.audio.waveClear();
      if (this.waves.n === WAVES.length - 1 && !this.endless) { this.rest = 1e9; this.winT = 3.5; this.hud.banner('terminus', '', 4); return; }
      this.hud.banner('line clear', 'The crew patches every carriage. Next wave in a moment.', 3.6);
    }
  }
  beginWave(n) { const d = this.waves.begin(n); this.audio.waveStart(d.boss); this.hud.banner(d.name, d.hint, 5.5); if (!this.weatherLock) this.world.setWeather(WAVE_WEATHER[n % WAVE_WEATHER.length]); if (!this.speedLock) this.consist.baseSpeed = Math.min(185, 140 + n * 6); }
  // ---------- events ----------
  handleEvents() {
    const c = this.consist, a = this.audio, h = this.hud, p = this.player, quiet = this.state !== 'play';
    for (const e of c.drain()) {
      if (e.type === 'detached') {
        this.train.detach(e.from, e.gone, e.cause); for (const g of e.gone) for (const k of this.enemies.contacts) if (k.kind === 'pod' && k.state === 'clamped' && k.car.i === g.car) { k.noAim = true; }
        const names = e.gone.map((g) => carName(c.cars[g.car].id)).join(', '); h.log(e.cause === 'lever' ? `Cut loose: ${names}` : `Lost: ${names}`, 'bad'); if (e.cause !== 'lever') { a.lever(); this.freeze(0.08); } if (e.gone.some((g) => g.car === 2)) h.log('No shield without the Tesla car', 'arc');
        h.read(`Train is now ${c.attachedCount} carriages.`);
      } else if (e.type === 'armed') { h.log(`Thermal charge armed on ${carName(c.cars[e.car].id)}: 15 seconds`, 'bad'); a.alarm(); h.read(`Charge armed on ${carName(c.cars[e.car].id)}.`); }
      else if (e.type === 'disarmed') h.log(`Charge on ${carName(c.cars[e.car].id)} is dead`);
      else if (e.type === 'bombBlast') { _a.setFromMatrixPosition(this.train.cars[e.car].group.matrixWorld); _a.y += 3; this.fx.explosion(_a, 3.4); a.explosion(_a, 2.6); this.shakeAt(_a, 1); this.freeze(0.14); if (p.world.distanceTo(_a) < 12) p.damage(45); }
      else if (e.type === 'boilerBlow') { h.banner('valves blown', 'The boiler is venting. No overdrive, no brake.', 3); a.steamBurst(); a.alarm(); this.fx.shake.add(0.5); }
      else if (e.type === 'overdrive') { if (e.on) { a.whistle(false); h.log('Overdrive: ×1.35 rate of fire, pursuit slipping'); } else h.log('Overdrive off'); }
      else if (e.type === 'brake') { a.steamBurst(); this.fx.shake.add(0.45); this.fx.shake.kick(0, 0, -5); h.log('Emergency brake: pursuit overshoots'); }
      else if (e.type === 'shieldDown') { h.log('Train shield is down', 'arc'); }
      else if (e.type === 'locoLost') this.end(false);
    }
    for (const e of this.enemies.events) {
      if (e.type === 'hit') { if (!quiet) { h.hit(false); if (e.how !== 'arc' || Math.random() < 0.3) a.hitmark(false); } }
      else if (e.type === 'kill') { const k = e.c; if (!k.silent) { this.kills += k.kind === 'missile' || k.kind === 'bomb' ? 0 : 1; this.score += k.score; h.hit(true); a.hitmark(true); if (k.boom > 1.2) this.freeze(0.05); } a.explosion(k.p, k.boom); this.shakeAt(k.p, clamp(k.boom * 0.28, 0, 0.8)); }
      else if (e.type === 'clamp') { a.clamp(e.p); this.fx.shake.add(0.18); }
      else if (e.type === 'podGone') c.disarm(e.car);
      else if (e.type === 'beep') a.beep(e.p, e.t);
      else if (e.type === 'enemyFire') a.enemyFire(e.p, e.big);
      else if (e.type === 'enemyArc') a.arc();
      else if (e.type === 'trainHit') { a.trainHit(e.p, e.big); this.shakeAt(e.p, e.big ? 0.4 : 0.15); }
      else if (e.type === 'missile') a.enemyFire(e.p, true);
      else if (e.type === 'rival') { a.whistle(false); h.log(`War-train on the ${e.side > 0 ? 'right' : 'left'} viaduct`, 'bad'); }
      else if (e.type === 'spawn' && e.kind === 'pod') { h.log('Saboteur pod inbound from the rear', 'bad'); a.alarm(); }
      else if (e.type === 'boss') { if (e.phase === 1) { a.waveStart(true); h.log('Dreadnought on the left viaduct', 'bad'); } else if (e.phase === 2) { h.banner('spires raised', 'Only arc-lightning bites. The Tesla car has the range.', 4); this.freeze(0.1); } else { h.banner('ascension', 'The zeppelin is loose. Burst its gas cells and shoot the bombs.', 4); this.freeze(0.16); } }
      else if (e.type === 'lanceLock') { a.alarm(); h.log(`Siege lance locked on ${carName(c.cars[e.car].id)}: press B`, 'bad'); }
      else if (e.type === 'lance') { a.rail(1); if (!e.missed) this.freeze(0.1); else { h.log('Lance thrown wide'); this.score += 250; } }
      else if (e.type === 'bossDead') { a.explosion(e.p, 3); this.freeze(0.2); this.fx.shake.add(1); this.score += 2500; }
    }
    this.enemies.events.length = 0;
    for (const e of p.events) {
      if (e.type === 'jump') a.jump(); else if (e.type === 'land') a.land(clamp(e.impact / 10, 0.2, 1)); else if (e.type === 'dash') { a.dash(); this.fx.shake.kick(0, 0, 1.2); _a.copy(p.world); _a.y += 0.2; this.fx.arcHit(_a); } else if (e.type === 'zip') a.zip(); else if (e.type === 'hurt') { a.hurt(); this.fx.shake.add(0.2); } else if (e.type === 'tether') h.log('Tether caught you'); else if (e.type === 'noAnchor') h.log('No anchor in that direction'); else if (e.type === 'carbine') a.carbine(); else if (e.type === 'dismount') { this.lastTurret = this.lastTurret || null; a.mount(); } else if (e.type === 'down') { h.banner('operative down', 'Relief is climbing up.', 2.6); if (!quiet) c.damage(0, 12); } else if (e.type === 'mantle') a.land(0.4);
    }
    p.events.length = 0;
    if (p.state === 'foot' && p.body.grounded && p.run > 0.4 && Math.sin(p.phase) * Math.sin(p.lastPhase || 0) < 0) a.step2(); p.lastPhase = p.phase;
  }
  onStrike(rod, x, z) {
    this.audio.thunder(rod, x, z); if (this.state !== 'play') return;
    this.enemies.mark(3);
    if (rod) { if (this.consist.strike()) { this.hud.log('Lightning grounded: arc bank +35', 'arc'); this.fx.shake.add(0.35); this.fx.explosion(this.world.rodTarget, 0.4); } }
  }
  // ---------- camera ----------
  cameraUpdate(dt, sdt) {
    const cam = this.camera, p = this.player, playing = this.state === 'play' || this.state === 'end' || this.demo; let fov;
    if (!playing) { this.attract(dt); fov = 52; } else {
      const t = p.turret; if (t) this.lastTurret = t; this.camT = clamp(this.camT + (t ? dt : -dt) / 0.45, 0, 1); const k = smooth(this.camT);
      dirFrom(p.yaw, p.pitch, this.camDir); _r.set(Math.cos(p.yaw), 0, -Math.sin(p.yaw));
      // Foot rig: over the right shoulder, pulled in if it would enter a carriage.
      this.footPivot = this.footPivot || new THREE.Vector3(); _a.copy(p.world); _a.y += p.state === 'down' ? 0.8 : 1.55;
      if (this.footPivot.distanceTo(_a) > 9 && p.state !== 'zip') this.footPivot.copy(_a); else { this.footPivot.x = damp(this.footPivot.x, _a.x, 30, dt); this.footPivot.z = damp(this.footPivot.z, _a.z, 30, dt); this.footPivot.y = damp(this.footPivot.y, _a.y, 14, dt); }
      let back = 4.1; const zc = p.body.z - p.world.z; for (let i = 0; i < 6; i++) { _b.copy(this.footPivot).addScaledVector(this.camDir, -back).addScaledVector(_r, 0.62); if (!this.inBox(_b.x, _b.y + 0.2, _b.z + zc)) break; back *= 0.72; }
      _b.copy(this.footPivot).addScaledVector(_r, 0.62); _b.y += 0.3; _b.addScaledVector(this.camDir, -(this.footBack = damp(this.footBack ?? 4.1, back, back < (this.footBack ?? 4) ? 30 : 5, dt)));
      let zoomed = 0;
      if (k > 0 && this.lastTurret) {
        const lt = this.lastTurret, cfg = CAM[lt.id]; if (lt.car.state !== 'gone') lt.pivot(this.tPivot); zoomed = this.zoomK = damp(this.zoomK || 0, t && this.input.alt ? 1 : 0, 12, dt);
        // The eye rides a flattened arc, so it stays above the breech however steep the shot.
        dirFrom(p.yaw, p.pitch * 0.3, _d); _a.copy(this.tPivot).addScaledVector(_d, -lerp(cfg.back, cfg.zb, zoomed)); _a.y += lerp(cfg.up, cfg.up * 0.9, zoomed); _b.lerp(_a, k);
      } else this.zoomK = 0;
      this.camPos.copy(_b); cam.position.copy(_b);
      const car = this.train.carAt(p.body.z), sh = this.fx.shake, roll = car ? car.group.rotation.z * 0.35 : 0;
      _e.set(p.pitch + sh.rot.x, p.yaw + sh.rot.y, roll + sh.rot.z); cam.quaternion.setFromEuler(_e); _a.copy(sh.pos).multiplyScalar(0.06).applyQuaternion(cam.quaternion); cam.position.add(_a);
      const base = this.settings.fov + (this.settings.calm ? 0 : clamp((this.consist.speed - 140) / 80, -0.4, 1) * 7), tz = t ? lerp(base - 6, t.stats.zoom, zoomed) : base; fov = tz;
    }
    this.fov = damp(this.fov, fov, 11, dt); if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    this.world.focusShadow(playing ? this.player.world.x : 0, 2, playing ? this.player.world.z - 4 : -20);
    const u = this.post.comp.uniforms; u.time.value = this.time % 100; u.blur.value = this.settings.calm ? 0 : clamp((this.consist.speed - 90) / 130, 0, 1.2) * (playing ? 0.4 : 0.2) * (1 - (this.zoomK || 0) * 0.8); u.hurt.value = playing ? clamp((40 - p.hp) / 50, 0, 0.7) : 0; u.flash.value = this.settings.calm ? 0 : this.world.flash * 0.12;
  }
  inBox(x, y, z) { for (const b of this.train.boxes) if (x > b.x0 - 0.2 && x < b.x1 + 0.2 && y > b.y0 - 0.2 && y < b.y1 + 0.25 && z > b.z0 - 0.2 && z < b.z1 + 0.2) return true; return false; }
  attract(dt) {
    this.at = (this.at || 0) + dt; const shots = [[9, 5.4, -78, 0, 4.2, -50, 0.26], [-17, 8, -70, 0, 3, -36, 0.5], [14, 7, 34, 0, 3, -10, 0.16], [-24, 14, 8, 0, 3, -24, 0.18], [26, 20, -86, 0, 2, -30, 0.2]], T = 11, i = Math.floor(this.at / T) % shots.length, k = (this.at % T) / T, s = shots[i];
    this.camera.position.set(s[0] + k * 2.4, s[1] + Math.sin(this.at * 0.5) * 0.25, s[2] - k * 5); this.camera.lookAt(s[3], s[4], s[5] - k * 2); if (this.state === 'title' && this.camera.aspect > 1.2) this.camera.rotateY(s[6]); this.camera.rotateZ(Math.sin(this.at * 0.37) * 0.012); this.camPos.copy(this.camera.position);
  }
  markersUpdate() {
    const M = this.fx.markers; if (!this.markersFresh) M.begin(); this.markersFresh = false; const playing = this.state === 'play'; this.threatList.length = 0;
    if (playing) {
      const p = this.player, cam = this.camera;
      for (const e of this.enemies.contacts) {
        if (e.dead || e.noAim) continue; const d = e.p.distanceTo(this.camPos); if (d > 560) continue;
        const big = e.kind === 'cell' ? 0.045 : 0; M.add(e.p.x, e.p.y, e.p.z, clamp((e.r * 1.5) / d / Math.tan((this.fov * Math.PI) / 360), 0.016 + big * 0.4, 0.16), e.kind === 'pod' && e.state === 'clamped' ? MARK.CHARGE : MARK.HOSTILE, e.marked > 0 ? 1 : e.kind === 'drone' ? 0.55 : 0.75);
        if (e.kind === 'pod' || e.kind === 'missile') this.threat(e.p, e.kind === 'pod' && e.state === 'clamped' ? String(Math.ceil(this.consist.cars[e.car.i].bombT)) : e.kind === 'pod' ? 'pod' : 'missile', cam);
      }
      const b = this.enemies.boss; if (b && b.lance) M.add(b.lance.to.x, b.lance.to.y, b.lance.to.z, 0.06, MARK.LANCE, 1);
      if (p.state === 'foot') { const an = p.findAnchor(p.yaw); this.anchor = an; if (an) { this.train.toWorld(0, an.y + 0.9, an.z, _a); M.add(_a.x, _a.y, _a.z, 0.014, MARK.ANCHOR, 0.95); } } else this.anchor = null;
    }
    M.end(this.time, innerWidth / innerHeight);
  }
  threat(p, label, cam) {
    if (this.threatList.length >= 8) return; _a.copy(p).project(cam); const behind = _a.z > 1; let x = _a.x, y = _a.y; if (behind) { x = -x; y = -y; }
    if (!behind && Math.abs(x) < 0.92 && Math.abs(y) < 0.88) return; const m = Math.max(Math.abs(x) / 0.9, Math.abs(y) / 0.78, 1e-3); x /= m; y /= m; const W = innerWidth, H = innerHeight;
    this.threatList.push({ x: (x * 0.5 + 0.5) * W, y: (-y * 0.5 + 0.5) * H, a: (Math.atan2(x * W, y * H) * 180) / Math.PI, label });
  }
  // ---------- HUD ----------
  hudUpdate(dt) {
    const c = this.consist, p = this.player, n = this.waves.n, b = this.enemies.boss, car = this.train.carAt(p.body.z); let boss = null;
    if (b && !b.done) { const l = b.phase === 1 ? b.guns : b.phase === 2 ? b.spires : b.cells; boss = { phase: b.phase, lance: b.lance ? b.lance.t : -1, car: b.lance ? b.lance.car.i : 0, dodged: !!(b.lance && b.lance.missed), list: l.map((x) => (x.dead ? 0 : clamp(x.hp / x.max, 0, 1))) }; }
    const alive = this.enemies.alive;
    this.hud.update(dt, { consist: c, player: p, waveName: n < 0 ? 'departure' : this.waves.def.name, waveCount: n < 0 ? 'Building steam' : this.endless || n >= WAVES.length ? `Wave ${n + 1}` : `Wave ${n + 1} of ${WAVES.length}`, left: this.waves.active ? `${alive} hostile${alive === 1 ? '' : 's'}` : n >= 0 && this.rest < 100 ? `Next in ${Math.ceil(this.rest)} s` : '', distance: this.distance, score: this.score, meCar: car ? car.i + clamp((p.body.z - car.z - car.zOff) / car.len, -0.5, 0.5) : 0, locked: this.gunnery.locked && !!p.turret, boss, threats: this.threatList, zipHint: p.state === 'down' ? 'Down' : this.anchor ? `Shift: zip to ${carName(this.anchor.car.id)}` : p.airDash ? 'Magnetic dash ready' : 'Dash spent' });
    this.hud.prompt(this.state === 'play' ? this.prompt : this.demo ? { text: 'Hold to cut loose: Cargo', k: 0.4, danger: true } : null);
  }
  // ---------- UI ----------
  bindUI() {
    const on = (id, f, ev = 'click') => $(id).addEventListener(ev, f);
    on('btn-start', () => this.start()); on('btn-settings', () => this.openSettings()); on('btn-pause-settings', () => this.openSettings()); on('btn-resume', () => this.resume()); on('btn-restart', () => { $('pause').close(); this.start(); }); on('btn-quit', () => { $('pause').close(); this.toTitle(); }); on('btn-again', () => { $('end').close(); this.start(); }); on('btn-end-quit', () => { $('end').close(); this.toTitle(); });
    on('btn-endless', () => { $('end').close(); this.endless = true; this.setState('play'); this.rest = 4; this.waves.active = false; this.input.lock(); });
    $('pause').addEventListener('cancel', (e) => { e.preventDefault(); this.resume(); }); $('end').addEventListener('cancel', (e) => e.preventDefault());
    on('btn-set-close', () => $('settings').close());
    on('btn-inspector', () => this.toggleInspector());
    for (const b of document.querySelectorAll('button')) b.addEventListener('click', () => this.audio.ui());
    const S = this.settings, bindR = (id, key, fmt) => { const i = $(id), o = $(`${id}-out`); i.value = S[key]; o.textContent = fmt(S[key]); i.addEventListener('input', () => { S[key] = parseFloat(i.value); o.textContent = fmt(S[key]); this.applySettings(); }); };
    bindR('set-sens', 'sens', (v) => `${v.toFixed(2)}×`); const pc = (v) => `${Math.round(v * 100)}%`; bindR('set-vol', 'vol', pc); bindR('set-mus', 'mus', pc); bindR('set-shake', 'shake', pc); bindR('set-fov', 'fov', (v) => `${v}°`);
    $('set-quality').value = S.quality; on('set-quality', (e) => { S.quality = e.target.value; this.applySettings(); this.resize(); }, 'change');
    for (const k of ['invert', 'calm']) { const i = $(`set-${k}`); i.checked = S[k]; i.addEventListener('change', () => { S[k] = i.checked; this.applySettings(); }); }
    // Inspector.
    on('in-speed', (e) => { const v = +e.target.value; this.speedLock = v; this.consist.baseSpeed = v; $('in-speed-out').textContent = `${v} km/h`; }, 'input');
    for (const r of document.querySelectorAll('input[name="weather"]')) r.addEventListener('change', () => { this.weatherLock = true; this.world.setWeather(r.value); });
    for (const b of document.querySelectorAll('[data-spawn]')) b.addEventListener('click', () => { if (this.state !== 'play') { this.hudNote('Start a run first'); return; } const k = b.dataset.spawn; this.enemies.spawn(k, k === 'drone' ? 4 : 1, k === 'rival' ? { side: Math.random() < 0.5 ? 1 : -1, cars: 3 } : {}); });
    on('in-phase', () => this.enemies.bossPhase((this.enemies.boss ? this.enemies.boss.phase : 1) + 1)); on('in-strike', () => this.world.strike(this.hasRod ? this.world.rodTarget : null)); on('in-mute', (e) => this.audio.setMuted(e.target.checked), 'change');
    this.guide = new Guide({
      screen: () => (this.state === 'title' && !this.demo ? 'title' : 'play'),
      enterDemo: () => { if (this.state === 'title' && !this.demo) { this.demo = true; this.player.respawnOn(3); this.player.yaw = 0.35; this.player.pitch = -0.08; $('title').hidden = true; this.hud.show(true); this.camT = 0; } },
      leaveDemo: () => { if (this.demo) { this.demo = false; this.hud.show(false); $('title').hidden = this.state !== 'title'; } },
      pause: (v) => { this.setPause('guide', v); if (!v && this.state === 'play' && !this.pauses.size) this.input.lock(); },
    });
    if (matchMedia('(hover: none) and (pointer: coarse)').matches) $('touch-note').hidden = false;
  }
  hudNote(t) { $('perf').textContent = t; this.perfT = 2; }
  toggleInspector() { this.inspectorOpen = !this.inspectorOpen; $('inspector').hidden = !this.inspectorOpen; $('btn-inspector').setAttribute('aria-expanded', String(this.inspectorOpen)); if (this.inspectorOpen && this.state === 'play') this.input.unlock(); else if (this.state === 'play') this.input.lock(); }
  openSettings() { this.setPause('settings', true); const d = $('settings'); d.addEventListener('close', () => { this.setPause('settings', false); store.set('ironvein.settings', this.settings); }, { once: true }); d.showModal(); }
  applySettings() {
    const S = this.settings; this.audio.setVolume(S.vol); this.audio.setMusic(S.mus); this.fx.shake.scale = S.calm ? Math.min(0.3, S.shake) : S.shake; document.body.classList.toggle('calm', S.calm);
    const low = S.quality === 'low'; this.fx.quality = low ? 0.5 : 1; this.post.bloomOn = true; if (this.renderer.shadowMap.enabled === low) { this.renderer.shadowMap.enabled = !low; this.world.sun.castShadow = !low; this.scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; }); }
  }
  resize() {
    const w = innerWidth, h = innerHeight, S = this.settings, dpr = Math.min(devicePixelRatio || 1, 1.75); this.pr = S.quality === 'low' ? Math.min(0.7, dpr) : S.quality === 'high' ? dpr : dpr * (this.autoK ?? 1);
    this.renderer.setPixelRatio(this.pr); this.renderer.setSize(w, h, false); this.post.setSize(w, h, this.pr); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.world.setPixelRatio(this.pr);
  }
  render() { this.renderer.info.reset(); this.post.render(this.scene, this.camera); }
}

export async function boot() {
  hydrateTextura();
  const game = new Game(); await game.init((t) => { $('loading-line').textContent = t; });
  $('loading').hidden = true;
  game.guide.invite();
  // Debug surface for tests and review.
  window.__iv = {
    game, start: () => game.start(), advance: (s, r) => game.advance(s, r), release: () => { game.manual = false; game.last = performance.now(); },
    press: (a) => game.input.edges.add(a), holdKey: (a) => game.input.down.add(a), letGo: (a) => game.input.down.delete(a), fire: (v) => { game.input.fire = v; if (v) game.input.fireEdge = true; }, alt: (v) => { game.input.alt = v; if (v) game.input.altEdge = true; },
    look: (y, p) => { game.player.yaw = y; game.player.pitch = p; }, weather: (k) => { game.weatherLock = true; game.world.setWeather(k); },
    state: () => ({ state: game.state, wave: game.waves.n, p: { x: game.player.body.x, y: game.player.body.y, z: game.player.body.z, st: game.player.state, hp: game.player.hp }, cars: game.consist.cars.map((c) => ({ id: c.id, hp: c.hp, on: c.attached, bomb: c.bombT })), speed: game.consist.speed, heat: game.consist.heat, alive: game.enemies.alive, score: game.score, tail: game.consist.tail, draws: game.renderer.info.render.calls, tris: game.renderer.info.render.triangles }),
  };
  return game;
}
