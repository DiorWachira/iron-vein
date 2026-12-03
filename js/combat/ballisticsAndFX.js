// Projectiles, closed-form GPU particles, arcs, the light pool, 3D gunnery markers and camera shake.
import * as THREE from 'three';
import { segmentSphere, GRAVITY } from '../core/ballistics.js';
import { clamp } from '../core/util.js';

const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- Particles ----------
// Motion is solved in the vertex shader: velocity relaxes toward the headwind with drag, plus gravity.
class ParticleSystem {
  constructor(scene, n, additive, noise) {
    this.n = n; this.head = 0; this.dirtyFrom = -1; this.dirtyCount = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.attrs = {};
    for (const k of ['aP', 'aV', 'aA', 'aB', 'aM']) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage);
      this.attrs[k] = a; g.setAttribute(k, a);
    }
    for (let i = 0; i < n; i++) this.attrs.aP.array[i * 4 + 3] = -1e5;
    this.uniforms = { time: { value: 0 }, noise: { value: noise }, fogC: { value: new THREE.Color() }, fogD: { value: 0 }, sun: { value: new THREE.Color(1, 1, 1) } };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: this.uniforms,
      vertexShader: `attribute vec4 aP,aV,aA,aB,aM; uniform float time; varying vec4 vC; varying vec2 vQ; varying float vD,vSeed,vT;
        void main(){ float age = time-aP.w, life = aV.w, t = age/life; vQ = position.xy; vT = t; vSeed = fract(aP.w*13.7+aP.x*3.1);
          if(t<0.||t>=1.){ gl_Position = vec4(2.,2.,2.,1.); vC=vec4(0.); vD=0.; return; }
          float dr = max(aM.x,.02), e = exp(-dr*age), k = (1.-e)/dr; vec3 W = vec3(0.,0.,aM.z);
          vec3 p = aP.xyz + W*age + (aV.xyz-W)*k + vec3(0.,-.5*aM.y*age*age,0.);
          vec3 vel = W + (aV.xyz-W)*e + vec3(0.,-aM.y*age,0.);
          vec4 mv = viewMatrix*vec4(p,1.); float size = mix(aA.w,aB.w,1.-(1.-t)*(1.-t)); vec2 q = position.xy*size;
          if(aM.w>0.){ vec3 vv = mat3(viewMatrix)*vel; vec2 d = vv.xy; float L = length(d); d = L>.001? d/L : vec2(1.,0.); float len = size + L*aM.w; q = d*position.x*len + vec2(-d.y,d.x)*position.y*size; }
          else { float r = vSeed*6.28 + age*(vSeed-.5)*1.6; q = mat2(cos(r),sin(r),-sin(r),cos(r))*q; }
          mv.xy += q; vD = -mv.z; vC = mix(vec4(aA.rgb,1.),vec4(aB.rgb,0.),t); vC.a *= smoothstep(1., 4.+size*1.6, vD); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: additive
        ? 'varying vec4 vC; varying vec2 vQ; varying float vD; uniform float fogD; void main(){ float d = length(vQ); float a = smoothstep(1.,.0,d); a*=a; float f = exp(-vD*vD*fogD*fogD*.5); gl_FragColor = vec4(vC.rgb*vC.a*a*f,1.); }'
        : `varying vec4 vC; varying vec2 vQ; varying float vD,vSeed,vT; uniform sampler2D noise; uniform vec3 fogC,sun; uniform float fogD;
          void main(){ float d = length(vQ); float n = texture2D(noise, vQ*.28+vSeed*7.).r; float n2 = texture2D(noise, vQ*.7+vSeed*3.).g; float a = smoothstep(1.,.3,d+(n-.5)*1.7+(n2-.5)*.5);
            a *= smoothstep(0.,.08,vT); float l = .55+.45*dot(normalize(vec3(vQ,.8)), normalize(vec3(-.5,.75,.4))); vec3 c = vC.rgb*(.45+.95*n2)*mix(vec3(1.),sun*l*1.5,.45);
            float f = 1.-exp(-vD*vD*fogD*fogD); gl_FragColor = vec4(mix(c,fogC,f), a*min(1.,vC.a*1.5)*.78); }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = additive ? 5 : 4; scene.add(this.mesh);
  }
  emit(t, x, y, z, vx, vy, vz, life, r0, g0, b0, s0, r1, g1, b1, s1, drag, grav, wind, stretch) {
    const i = this.head * 4, a = this.attrs;
    a.aP.array[i] = x; a.aP.array[i + 1] = y; a.aP.array[i + 2] = z; a.aP.array[i + 3] = t;
    a.aV.array[i] = vx; a.aV.array[i + 1] = vy; a.aV.array[i + 2] = vz; a.aV.array[i + 3] = life;
    a.aA.array[i] = r0; a.aA.array[i + 1] = g0; a.aA.array[i + 2] = b0; a.aA.array[i + 3] = s0;
    a.aB.array[i] = r1; a.aB.array[i + 1] = g1; a.aB.array[i + 2] = b1; a.aB.array[i + 3] = s1;
    a.aM.array[i] = drag; a.aM.array[i + 1] = grav; a.aM.array[i + 2] = wind; a.aM.array[i + 3] = stretch;
    if (this.dirtyFrom < 0) this.dirtyFrom = this.head;
    this.dirtyCount++;
    this.head = (this.head + 1) % this.n;
  }
  flush(time) {
    this.uniforms.time.value = time;
    if (this.dirtyFrom < 0) return;
    const wrapAround = this.dirtyFrom + this.dirtyCount > this.n;
    for (const k in this.attrs) {
      const a = this.attrs[k]; // the renderer clears ranges after each upload, so several flushes per render accumulate
      if (wrapAround) a.addUpdateRange(0, this.n * 4); else a.addUpdateRange(this.dirtyFrom * 4, this.dirtyCount * 4);
      a.needsUpdate = true;
    }
    this.dirtyFrom = -1; this.dirtyCount = 0;
  }
}

// ---------- Ribbon arcs (lightning, rail beams, tether) ----------
class ArcField {
  constructor(scene, count, seg) {
    this.count = count; this.seg = seg; this.items = [];
    for (let i = 0; i < count; i++) this.items.push({ life: 0, max: 1, a: new THREE.Vector3(), b: new THREE.Vector3(), w: 0.1, jag: 0, r: 1, g: 1, bl: 1, seed: 0 });
    const g = new THREE.BufferGeometry(), idx = [], verts = count * (seg + 1) * 2;
    this.pos = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.col = new THREE.BufferAttribute(new Float32Array(verts * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('color', this.col);
    for (let k = 0; k < count; k++) for (let i = 0; i < seg; i++) { const a = (k * (seg + 1) + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 7; scene.add(this.mesh); this.next = 0;
    this.d = new THREE.Vector3(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3(); this.p = new THREE.Vector3(); this.u = new THREE.Vector3();
  }
  add(a, b, w, jag, life, r, g, bl) {
    const it = this.items[this.next]; this.next = (this.next + 1) % this.count;
    it.a.copy(a); it.b.copy(b); it.w = w; it.jag = jag; it.life = it.max = life; it.r = r; it.g = g; it.bl = bl; it.seed = Math.random() * 100; return it;
  }
  update(dt, cam) {
    let any = false;
    for (let k = 0; k < this.count; k++) {
      const it = this.items[k], base = k * (this.seg + 1) * 2;
      if (it.life <= 0) { if (it.drawn) { for (let i = 0; i <= this.seg; i++) { this.pos.setXYZ(base + i * 2, 0, -999, 0); this.pos.setXYZ(base + i * 2 + 1, 0, -999, 0); } it.drawn = false; any = true; } continue; }
      it.life -= dt; any = true; it.drawn = true;
      const f = clamp(it.life / it.max, 0, 1), L = this.d.copy(it.b).sub(it.a).length();
      this.d.multiplyScalar(1 / Math.max(L, 0.001)); this.v.copy(it.a).sub(cam.position);
      this.s.crossVectors(this.d, this.v).normalize(); this.u.crossVectors(this.d, this.s);
      for (let i = 0; i <= this.seg; i++) {
        const t = i / this.seg, e = Math.sin(t * Math.PI), jk = it.jag * e * L * 0.1;
        const j1 = jk ? (Math.random() - 0.5) * jk * 2 : 0, j2 = jk ? (Math.random() - 0.5) * jk * 2 : 0;
        this.p.copy(it.a).addScaledVector(this.d, L * t).addScaledVector(this.s, j1).addScaledVector(this.u, j2);
        const w = it.w * (0.35 + 0.65 * f);
        this.pos.setXYZ(base + i * 2, this.p.x - this.s.x * w, this.p.y - this.s.y * w, this.p.z - this.s.z * w);
        this.pos.setXYZ(base + i * 2 + 1, this.p.x + this.s.x * w, this.p.y + this.s.y * w, this.p.z + this.s.z * w);
        this.col.setXYZ(base + i * 2, it.r * f, it.g * f, it.bl * f); this.col.setXYZ(base + i * 2 + 1, it.r * f, it.g * f, it.bl * f);
      }
    }
    if (any) { this.pos.needsUpdate = true; this.col.needsUpdate = true; }
  }
}

// ---------- 3D gunnery markers (constant screen size, always readable) ----------
export const MARK = { PIP: 0, LOCK: 1, HOSTILE: 2, CHARGE: 3, LANCE: 4, ANCHOR: 5 };
class MarkerField {
  constructor(scene, n) {
    this.n = n; this.i = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.a); g.setAttribute('aK', this.k);
    this.u = { time: { value: 0 }, asp: { value: 1.6 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, uniforms: this.u,
      vertexShader: `attribute vec4 aP; attribute vec2 aK; uniform float asp; varying vec2 q; varying vec2 k;
        void main(){ q = position.xy; k = aK; vec4 c = projectionMatrix*viewMatrix*vec4(aP.xyz,1.); c.xy += position.xy*vec2(1./asp,1.)*aP.w*c.w; gl_Position = c; }`,
      fragmentShader: `varying vec2 q,k; uniform float time;
        float ring(float d,float r,float w){ return smoothstep(w,w*.35,abs(d-r)); }
        void main(){ float d = length(q), m = abs(q.x)+abs(q.y); float a=0., o=0.; vec3 c = vec3(1.); float aa = k.y; int t = int(k.x+.5);
          if(t==0){ a = max(ring(d,.62,.14), smoothstep(.2,.12,m)); o = max(ring(d,.62,.3), smoothstep(.36,.2,m)); c = vec3(.92,1.,.97)*2.2; }
          else if(t==1){ a = max(smoothstep(.56,.48,m), ring(m,.86,.12)); o = smoothstep(1.,.9,m); c = vec3(.95,1.,.98)*3.4; }
          else if(t==2){ float e = max(abs(q.x),abs(q.y)); float cor = step(.5,abs(q.x))*step(.5,abs(q.y)); a = ring(e,.78,.12)*cor; o = ring(e,.78,.22)*cor; c = vec3(1.,.14,.2)*1.9; }
          else if(t==3){ float b = .6+.4*sin(time*14.); a = max(ring(m,.82,.12), smoothstep(.36,.28,m)*b); o = smoothstep(.98,.9,m)*.7; c = vec3(1.,.1,.16)*2.6; }
          else if(t==4){ float b = .5+.5*sin(time*26.); a = max(ring(d,.8,.08), ring(d,.45+.2*b,.07)); o = ring(d,.8,.2); c = vec3(1.,.2,.12)*2.6; }
          else { a = ring(m,.7,.16); o = ring(m,.7,.32); c = vec3(.82,.63,.3)*1.7; }
          float A = max(a, o*.5); if(A<.02) discard; gl_FragColor = vec4(c*a, A*aa); }`,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; scene.add(this.mesh);
  }
  begin() { this.i = 0; }
  add(x, y, z, size, kind, alpha = 1) { if (this.i >= this.n) return; this.a.setXYZW(this.i, x, y, z, size); this.k.setXY(this.i, kind, alpha); this.i++; }
  end(time, aspect) { this.u.time.value = time; this.u.asp.value = aspect; this.mesh.geometry.instanceCount = this.i; this.a.needsUpdate = true; this.k.needsUpdate = true; this.mesh.visible = this.i > 0; }
}

// ---------- Camera shake ----------
export class Shake {
  constructor() { this.trauma = 0; this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.rot = new THREE.Vector3(); this.t = 0; this.scale = 1; }
  add(v) { this.trauma = clamp(this.trauma + v, 0, 1); }
  /** Directional kick in camera space (x right, y up, z back). */
  kick(x, y, z) { this.vel.x += x; this.vel.y += y; this.vel.z += z; }
  update(dt) {
    this.t += dt; this.trauma = Math.max(0, this.trauma - dt * 1.5);
    const k = this.trauma * this.trauma * this.scale, t = this.t * 31;
    this.rot.set((Math.sin(t * 1.1) + Math.sin(t * 2.3)) * 0.016 * k, (Math.sin(t * 1.3 + 2) + Math.sin(t * 1.9)) * 0.016 * k, Math.sin(t * 1.7 + 1) * 0.028 * k);
    this.vel.addScaledVector(this.pos, -160 * dt).multiplyScalar(Math.exp(-11 * dt)); this.pos.addScaledVector(this.vel, dt * this.scale);
  }
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _f = new THREE.Vector3(0, 0, 1), _c = new THREE.Color();

export class CombatFX {
  constructor(scene, mats) {
    this.scene = scene; this.time = 0; this.wind = 40;
    this.spark = new ParticleSystem(scene, 3600, true, mats.noise);
    this.puff = new ParticleSystem(scene, 1500, false, mats.noise);
    this.arcs = new ArcField(scene, 22, 14);
    this.markers = new MarkerField(scene, 64);
    this.shake = new Shake();
    this.lights = [];
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight(0xffffff, 0, 60, 1.8); l.position.set(0, -500, 0); scene.add(l); this.lights.push({ l, life: 0, max: 1, power: 0 }); }
    this.quality = 1;
    // Projectiles.
    this.max = 420; this.shots = [];
    for (let i = 0; i < this.max; i++) this.shots.push({ on: false, kind: '', friendly: true, p: new THREE.Vector3(), q: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, dmg: 0, drop: 0, len: 2, w: 0.06, fuse: 0, splash: 0, pierce: 0, car: -1, last: null });
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0, -0.5);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }), this.max);
    this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.count = 0; this.mesh.renderOrder = 5;
    this.mesh.setColorAt(0, _c.set(1, 1, 1)); scene.add(this.mesh); this.nextShot = 0;
    this.onBurst = null;
  }
  reset() { for (const s of this.shots) s.on = false; }
  n(count) { return Math.max(1, Math.round(count * this.quality)); }

  fire(o) {
    let s = null;
    for (let i = 0; i < this.max; i++) { const c = this.shots[(this.nextShot + i) % this.max]; if (!c.on) { s = c; this.nextShot = (this.nextShot + i + 1) % this.max; break; } }
    if (!s) return null;
    s.on = true; s.kind = o.kind; s.friendly = o.friendly !== false; s.p.copy(o.p); s.q.copy(o.p); s.v.copy(o.v);
    s.life = o.life ?? 2.5; s.dmg = o.dmg ?? 10; s.drop = o.drop ?? 0; s.len = o.len ?? 3; s.w = o.w ?? 0.06; s.fuse = o.fuse ?? 0; s.splash = o.splash ?? 0; s.pierce = o.pierce ?? 0; s.car = o.car ?? -1; s.last = null;
    const c = o.color || [6, 3, 1]; s.r = c[0]; s.g = c[1]; s.b = c[2];
    return s;
  }
  /**
   * @param targets hit spheres {x,y,z,r,owner,part}
   * @param hooks {hitEnemy(target, dmg, shot, point), hitTrain(shot, from, to) -> bool}
   */
  stepShots(dt, targets, hooks) {
    for (const s of this.shots) {
      if (!s.on) continue;
      s.q.copy(s.p); s.v.y -= s.drop * dt; s.p.addScaledVector(s.v, dt); s.life -= dt;
      if (s.friendly) {
        let bt = 2, hit = null, near = null;
        for (const t of targets) {
          if (t.owner === s.last) continue;
          const u = segmentSphere(s.q.x, s.q.y, s.q.z, s.p.x, s.p.y, s.p.z, t.x, t.y, t.z, t.r);
          if (u >= 0 && u < bt) { bt = u; hit = t; }
          if (s.fuse && !near && segmentSphere(s.q.x, s.q.y, s.q.z, s.p.x, s.p.y, s.p.z, t.x, t.y, t.z, t.r + s.fuse) >= 0) near = t;
        }
        if (hit) {
          _a.copy(s.q).lerp(s.p, bt);
          hooks.hitEnemy(hit, s.dmg, s, _a);
          if (s.splash) { this.airburst(_a, s.splash, targets, hooks, s); s.on = false; }
          else if (s.pierce > 0) { s.pierce--; s.last = hit.owner; this.impact(_a, s.v, 1.6); }
          else { this.impact(_a, s.v, 0.7); s.on = false; }
          continue;
        }
        if (near) { _a.copy(s.p); this.airburst(_a, s.splash, targets, hooks, s); s.on = false; continue; }
      } else if (hooks.hitTrain(s)) { s.on = false; continue; }
      if (s.life <= 0) { if (s.splash && s.friendly) { _a.copy(s.p); this.airburst(_a, s.splash, targets, hooks, s); } s.on = false; }
      else if (s.p.y < -70) s.on = false;
    }
  }
  airburst(p, radius, targets, hooks, shot) {
    for (const t of targets) {
      const d = Math.hypot(t.x - p.x, t.y - p.y, t.z - p.z) - t.r;
      if (d < radius) hooks.hitEnemy(t, shot.dmg * 0.9 * (1 - 0.5 * clamp(d / radius, 0, 1)), shot, p);
    }
    const T = this.time, w = this.wind;
    this.spark.emit(T, p.x, p.y, p.z, 0, 0, 0, 0.12, 5, 2.6, 0.9, 1.2, 1, 0.3, 0, 2.6, 1, 0, 0, 0);
    for (let i = this.n(5); i--;) this.spark.emit(T, p.x, p.y, p.z, rnd(-26, 26), rnd(-26, 26), rnd(-26, 26), rnd(0.15, 0.35), 4, 1.7, 0.4, 0.09, 1, 0.2, 0, 0.03, 3, 6, w * 0.5, 0.02);
    for (let i = this.n(2); i--;) this.puff.emit(T, p.x + rnd(-0.6, 0.6), p.y + rnd(-0.6, 0.6), p.z, rnd(-2, 2), rnd(-1, 2), 0, rnd(0.7, 1.2), 0.16, 0.12, 0.1, 0.9, 0.08, 0.08, 0.09, 3.2, 2.2, -0.4, w * 0.55, 0);
    if (this.onBurst) this.onBurst(p, radius);
  }
  impact(p, v, k) {
    const T = this.time, L = v.length() || 1;
    for (let i = this.n(7 * k); i--;) this.spark.emit(T, p.x, p.y, p.z, -v.x / L * rnd(4, 22) + rnd(-12, 12), -v.y / L * rnd(4, 22) + rnd(-8, 14), -v.z / L * rnd(4, 22) + rnd(-12, 12), rnd(0.15, 0.45), 6, 3, 0.9, 0.06, 1.6, 0.25, 0, 0.02, 1.5, 12, this.wind * 0.6, 0.03);
    this.spark.emit(T, p.x, p.y, p.z, 0, 0, 0, 0.1, 5, 3, 1.4, 0.7 * k, 1, 0.4, 0, 0.2, 1, 0, 0, 0);
  }
  arcHit(p) {
    const T = this.time;
    for (let i = this.n(5); i--;) this.spark.emit(T, p.x, p.y, p.z, rnd(-14, 14), rnd(-10, 16), rnd(-14, 14), rnd(0.12, 0.35), 2.2, 4, 8, 0.05, 0.3, 0.6, 2, 0.02, 2, 8, this.wind * 0.5, 0.03);
  }
  explosion(p, k = 1) {
    const T = this.time, w = this.wind;
    this.spark.emit(T, p.x, p.y, p.z, 0, 0, w * 0.2, 0.16, 12, 7, 3.4, 3.5 * k, 3, 0.8, 0.1, 7 * k, 1, 0, 0, 0);
    for (let i = this.n(16 * k); i--;) this.spark.emit(T, p.x + rnd(-1, 1) * k, p.y + rnd(-1, 1) * k, p.z + rnd(-1, 1) * k, rnd(-9, 9) * k, rnd(-5, 11) * k, rnd(-9, 9) * k, rnd(0.3, 0.8), 5, 2, 0.45, 1.1 * k, 1, 0.12, 0.01, 3 * k, 2.2, -2, w * 0.6, 0);
    for (let i = this.n(26 * k); i--;) this.spark.emit(T, p.x, p.y, p.z, rnd(-36, 36) * k, rnd(-18, 42) * k, rnd(-36, 36) * k, rnd(0.5, 1.5), 7, 3, 0.8, 0.1, 1.4, 0.2, 0, 0.03, 0.8, 16, w * 0.7, 0.028);
    for (let i = this.n(10 * k); i--;) this.puff.emit(T, p.x + rnd(-1.5, 1.5) * k, p.y + rnd(-1, 1.5) * k, p.z + rnd(-1.5, 1.5) * k, rnd(-6, 6) * k, rnd(0, 8) * k, rnd(-6, 6) * k, rnd(1.1, 2.4), 0.34, 0.13, 0.05, 1.3 * k, 0.05, 0.045, 0.05, 5.5 * k, 1.5, -1.2, w * 0.7, 0);
    this.light(p.x, p.y, p.z, 0xff8a3c, 900 * k, 0.5, 70 * Math.min(2, k));
  }
  /** Long dirty trail behind burning things. */
  smoke(x, y, z, vx, vy, vz, k = 1, fire = 0) {
    const T = this.time, w = this.wind;
    this.puff.emit(T, x, y, z, vx + rnd(-1, 1), vy + rnd(-0.5, 1.5), vz, rnd(0.9, 1.8), 0.1 + fire * 0.35, 0.08 + fire * 0.1, 0.08, 0.6 * k, 0.05, 0.05, 0.055, 3.4 * k, 1.1, -0.8, w * 0.85, 0);
    if (fire > 0) this.spark.emit(T, x, y, z, vx + rnd(-1.5, 1.5), vy + rnd(0, 3), vz, rnd(0.2, 0.5), 4 * fire, 1.5 * fire, 0.3 * fire, 0.8 * k, 1, 0.1, 0, 0.2 * k, 1.4, -1, w * 0.8, 0);
  }
  /** Chimney plume: thick, black, ember-shot. */
  chimney(x, y, z, heat, k = 1) {
    const T = this.time, w = this.wind, h = heat / 100;
    this.puff.emit(T, x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2), rnd(-1, 1), rnd(11, 16), rnd(-1, 1), rnd(2, 3.4), 0.055 + h * h * 0.5, 0.045 + h * h * 0.14, 0.045, 0.75 * k, 0.03, 0.03, 0.035, 6.4 * k, 1.5, -0.35, w * 0.9, 0);
    if (Math.random() < 0.25 + h * 0.7) this.spark.emit(T, x, y, z, rnd(-3, 3), rnd(9, 17), rnd(-2, 2), rnd(0.7, 1.9), 5, 1.9, 0.35, 0.06, 1.5, 0.2, 0, 0.02, 1.2, 3, w * 0.9, 0.012);
  }
  steam(x, y, z, vx, vy, vz, k = 1) { this.puff.emit(this.time, x, y, z, vx + rnd(-1, 1), vy + rnd(-1, 1), vz + rnd(-1, 1), rnd(0.4, 0.9), 0.5, 0.54, 0.58, 0.3 * k, 0.4, 0.44, 0.48, 2.4 * k, 2.4, -0.6, this.wind * 0.8, 0); }
  /** Friction fountain at a wheel-rail contact. */
  railSparks(x, y, z, k) {
    const T = this.time, w = this.wind;
    for (let i = this.n(2 * k); i--;) this.spark.emit(T, x, y, z, rnd(-3, 3) + Math.sign(x) * rnd(0, 5), rnd(1, 8), rnd(8, 26), rnd(0.25, 0.7), 8, 4.6, 1.6, 0.035, 2, 0.4, 0.02, 0.015, 0.6, 14, w, 0.026);
  }
  muzzle(p, d, k, r, g, b) {
    const T = this.time;
    this.spark.emit(T, p.x + d.x * 0.5, p.y + d.y * 0.5, p.z + d.z * 0.5, d.x * 8, d.y * 8, d.z * 8, 0.06, r, g, b, 0.5 * k, r * 0.3, g * 0.2, b * 0.1, 0.2 * k, 1, 0, 0, 0.02 * k);
    for (let i = this.n(2 * k); i--;) this.spark.emit(T, p.x, p.y, p.z, d.x * rnd(10, 34) + rnd(-4, 4), d.y * rnd(10, 34) + rnd(-4, 4), d.z * rnd(10, 34) + rnd(-4, 4), rnd(0.06, 0.2), r, g, b, 0.05, r * 0.2, g * 0.1, 0, 0.02, 2, 4, this.wind * 0.5, 0.02);
    this.light(p.x, p.y, p.z, _c.setRGB(Math.min(1, r / 6), Math.min(1, g / 6), Math.min(1, b / 6)).getHex(), 60 * k, 0.07, 26);
  }
  light(x, y, z, color, power, life, range = 50) {
    let best = this.lights[0];
    for (const it of this.lights) { if (it.life <= 0) { best = it; break; } if (it.power * it.life < best.power * best.life) best = it; }
    best.l.position.set(x, y, z); best.l.color.set(color); best.l.distance = range; best.life = best.max = life; best.power = power;
  }
  update(dt, cam, weather) {
    this.time += dt;
    for (const it of this.lights) { it.life = Math.max(0, it.life - dt); it.l.intensity = it.life > 0 ? it.power * (it.life / it.max) ** 1.5 : 0; }
    for (const sys of [this.spark, this.puff]) { sys.uniforms.fogC.value.copy(weather.fog); sys.uniforms.fogD.value = weather.fogD; }
    this.puff.uniforms.sun.value.copy(weather.low).multiplyScalar(1.4);
    this.spark.flush(this.time); this.puff.flush(this.time);
    this.arcs.update(dt, cam);
    let n = 0;
    for (const s of this.shots) {
      if (!s.on) continue;
      const L = s.v.length() || 1; _b.copy(s.v).multiplyScalar(1 / L);
      _q.setFromUnitVectors(_f, _b); _s.set(s.w, s.w, s.len); _m.compose(s.p, _q, _s);
      this.mesh.setMatrixAt(n, _m); this.mesh.setColorAt(n, _c.setRGB(s.r, s.g, s.b)); n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.shake.update(dt);
  }
}
export { GRAVITY };
