// The moving world. The train never leaves the origin: everything here streams past it along the closed-form track.
import * as THREE from 'three';
import { Forge, lancet, pathFrom, shapeFrom } from '../core/forge.js';
import { LOOP, CURVES, sample, heading, height, wrap, curvature } from '../core/track.js';
import { clamp, hash1, lerp } from '../core/util.js';

export const LINE_OFFSET = 34; // lateral distance of the parallel viaducts
const SPAN = 24, BACK = 10, SPANS = 44;
const RAIL = 12, RAILS = 54, RAIL_BACK = 14;
const GANTRY = 48, GANTRIES = 16, GANTRY_BACK = 4;
const MEGA = 120, MEGAS = 16, MEGA_BACK = 4;

export const WEATHER = {
  clear: { label: 'Clear storm', fog: 0x5c7184, fogD: 0.0021, top: 0x15212e, mid: 0x4a6178, low: 0x8ea3b0, cloud: 0.62, rain: 0.22, ember: 0, strike: 0.05, sun: 2.1, sunC: 0xcfe0f5, hemi: 0.75, wind: 0.6 },
  tempest: { label: 'Lightning tempest', fog: 0x33424f, fogD: 0.0038, top: 0x080d14, mid: 0x1f2d3b, low: 0x4c6070, cloud: 0.95, rain: 1, ember: 0, strike: 0.28, sun: 1.15, sunC: 0xa8c4e6, hemi: 0.55, wind: 1 },
  ash: { label: 'Ember ashfall', fog: 0x57382b, fogD: 0.0034, top: 0x140c0c, mid: 0x4a241b, low: 0xb4582a, cloud: 0.85, rain: 0, ember: 1, strike: 0.09, sun: 1.5, sunC: 0xffb27a, hemi: 0.6, wind: 0.75 },
};
const NUM = ['fogD', 'cloud', 'rain', 'ember', 'strike', 'sun', 'hemi', 'wind'], COL = ['fog', 'top', 'mid', 'low', 'sunC'];

const BEND = `uniform float uS; uniform vec3 uK[3];
float bendX(float s){ float v=0.; for(int i=0;i<3;i++) v -= uK[i].y/(uK[i].x*uK[i].x)*cos(uK[i].x*s+uK[i].z); return v; }
float bendH(float s){ float v=0.; for(int i=0;i<3;i++) v += uK[i].y/uK[i].x*sin(uK[i].x*s+uK[i].z); return v; }`;

const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
const P = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, pitch: 0 };
const _c = new THREE.Color(), WHITE = new THREE.Color(0xffffff);

function spanGeometry() {
  const f = new Forge();
  const dark = (v) => clamp(0.42 + (v.y + 70) / 110, 0.3, 1);
  // One arcade bay extruded across the deck: upper lancet, lower lancet, pier shared between bays.
  const s = shapeFrom([[-12, -1.2], [-12, -120], [12, -120], [12, -1.2]]);
  s.holes.push(pathFrom(lancet(17.5, 19, 8, 0.92), 0, -41), pathFrom(lancet(16.5, 48, 6, 0.95), 0, -119.5));
  f.extrude('stone', s, 5.6, [0, 0, 0], { r: [0, Math.PI / 2, 0], uv: 8, c: 0xb9bdbf, grad: dark });
  for (const sx of [-1, 1]) f.frame('stone', lancet(18.4, 19, 8, 0.92), 0.9, 0.5, [sx * 2.95, -41, 0], { ry: Math.PI / 2, uv: 4, c: 0xd3d5d4 });
  f.box('stone', 8.4, 1.1, SPAN, [0, -1.15, 0], { uv: 6, c: 0x9da2a4 });
  f.box('stone', 9.2, 0.5, SPAN, [0, -1.75, 0], { uv: 6, c: 0xc4c6c4 });
  f.box('stone', 6.4, 0.3, SPAN, [0, -0.5, 0], { uv: 1.2, c: 0x4e5254 });
  for (const sx of [-1, 1]) {
    f.box('stone', 0.5, 0.35, SPAN, [sx * 4, 0.25, 0], { uv: 4, c: 0xb4b8b9 });
    for (let i = 0; i < 8; i++) f.box('stone', 0.34, 0.9, 1.5, [sx * 4, -0.25, -10.5 + i * 3], { uv: 3, c: 0x9fa4a6 });
    // Pier pinnacle and raking buttress.
    f.box('stone', 1.7, 9, 2.6, [sx * 3.5, -5.6, 12], { uv: 4, c: 0xaeb2b3, grad: dark });
    f.box('stone', 1.25, 2.8, 1.25, [sx * 4.3, 0.4, 12], { uv: 3, c: 0xc0c3c3 });
    f.cone('stone', 0.95, 3.4, [sx * 4.3, 3.4, 12], { seg: 4, r: [0, Math.PI / 4, 0], uv: 2, c: 0xb3b7b8 });
    for (let k = 0; k < 3; k++) f.box('stone', 0.95 - k * 0.22, 0.16, 0.95 - k * 0.22, [sx * 4.3, 2.3 + k * 0.8, 12], { r: [0, Math.PI / 4, 0], c: 0xc8caca });
    f.box('stone', 2.2, 60, 3, [sx * 3.6, -36, 12], { r: [0, 0, sx * 0.045], uv: 6, c: 0x9ca1a3, grad: dark });
    f.box('stone', 2.8, 70, 4.4, [sx * 4.6, -92, 12], { uv: 6, c: 0x8f9598, grad: dark });
  }
  return f;
}
function railGeometry() {
  const f = new Forge();
  for (const sx of [-1, 1]) {
    f.box('iron', 0.09, 0.14, RAIL, [sx * 1.15, -0.07, 0], { c: 0xdfe6ea, k: 1.6 });
    f.box('iron', 0.24, 0.05, RAIL, [sx * 1.15, -0.2, 0], { c: 0x8a7a70 });
    f.box('iron', 0.22, 0.2, 0.5, [sx * 1.15, -0.13, 0], { c: 0x554e4a });
  }
  for (let i = 0; i < 15; i++) f.box('plain', 3.1, 0.16, 0.3, [0, -0.3, -5.6 + i * 0.8], { c: 0x2b241f });
  return f;
}
function gantryGeometry() {
  const f = new Forge(), I = 0x8b9299;
  for (const sx of [-1, 1]) {
    for (const dz of [-0.35, 0.35]) f.box('iron', 0.2, 8.4, 0.2, [sx * 4.45, 3.4, dz], { c: I });
    for (let i = 0; i < 6; i++) f.strut('iron', [sx * 4.45, -0.4 + i * 1.3, i & 1 ? -0.35 : 0.35], [sx * 4.45, 0.9 + i * 1.3, i & 1 ? 0.35 : -0.35], 0.05, { c: I });
    f.ring('iron', 0.7, 0.08, [sx * 3.7, 8.0, 0], { c: I, seg: 12 });
    for (let k = 0; k < 4; k++) { const a = (k * Math.PI) / 2; f.ring('iron', 0.26, 0.045, [sx * 3.7 + Math.cos(a) * 0.3, 8 + Math.sin(a) * 0.3, 0], { c: I, seg: 8, rs: 4 }); }
    f.cone('iron', 0.22, 1.6, [sx * 4.45, 8.4, 0], { c: I, seg: 4 });
    f.box('glow', 0.18, 0.5, 0.18, [sx * 4.1, 5.4, 0], { c: 0xffa24a, k: 4 });
    f.box('iron', 0.5, 0.1, 0.3, [sx * 4.2, 5.75, 0], { c: I });
  }
  for (const dz of [-0.35, 0.35]) f.frame('iron', lancet(8.9, 0, 9, 0.78), 0.2, 0.16, [0, 7.4, dz], { c: I });
  f.frame('iron', lancet(7.4, 0, 8, 0.78), 0.1, 0.5, [0, 8.2, 0], { c: 0x6e757b });
  f.ring('iron', 0.9, 0.09, [0, 11.9, 0], { c: I, seg: 16 });
  for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3; f.ring('iron', 0.28, 0.05, [Math.cos(a) * 0.5, 11.9 + Math.sin(a) * 0.5, 0], { c: I, seg: 8, rs: 4 }); }
  f.strut('iron', [0, 11, 0], [0, 9.6, 0], 0.06, { c: I });
  f.cone('iron', 0.3, 2.6, [0, 15.2, 0], { c: I, seg: 4 });
  for (let k = 0; k < 3; k++) f.ring('brass', 0.16, 0.06, [0, 9.75 - k * 0.22, 0], { r: [Math.PI / 2, 0, 0], seg: 10, rs: 4 });
  return f;
}
function megaGeometries() {
  const list = [], C = 0x7f8890, D = 0x666f77;
  const win = (f, x, y, z, w, h, ry, k = 2.6) => f.add(new THREE.ShapeGeometry(shapeFrom(lancet(w, h))), 'glow', { p: [x, y, z], r: [0, ry, 0], c: 0xff9a45, k });
  const spire = (f, x, z, r, base, h) => {
    f.cyl('stone', r * 0.92, r, base, [x, base / 2 - 110, z], { seg: 8, uv: 14, c: C });
    f.cone('stone', r * 1.1, h, [x, base - 110 + h / 2, z], { seg: 8, uv: 12, c: D });
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; f.cone('stone', r * 0.18, h * 0.22, [x + Math.cos(a) * r, base - 110 + h * 0.1, z + Math.sin(a) * r], { seg: 4, c: C }); }
  };
  { // Foundry cathedral: nave, twin towers, flying buttresses, lit clerestory.
    const f = new Forge();
    f.box('stone', 40, 150, 90, [0, -35, 0], { uv: 16, c: C });
    f.add(new THREE.CylinderGeometry(22, 22, 90, 3, 1), 'stone', { p: [0, 46, 0], r: [Math.PI / 2, Math.PI, 0], s: [1, 1, 1.2], uv: 14, c: D });
    for (const z of [-40, 40]) { spire(f, 26, z, 10, 190, 80); spire(f, -26, z, 8, 170, 60); }
    for (let i = -3; i <= 3; i++) for (const sx of [-1, 1]) {
      f.strut('stone', [sx * 20, 34, i * 12], [sx * 40, 4, i * 12], 1.4, { c: C, seg: 4 });
      f.box('stone', 4, 130, 4, [sx * 41, -55, i * 12], { uv: 10, c: D });
      f.cone('stone', 2.6, 14, [sx * 41, 16, i * 12], { seg: 4, c: C });
      win(f, sx * 20.3, -8, i * 12, 5, 22, (sx * Math.PI) / 2, 1.7);
    }
    list.push(f);
  }
  { // Blast-furnace bell towers with lit throats.
    const f = new Forge();
    for (let i = 0; i < 3; i++) {
      const z = -34 + i * 34;
      f.lathe('stone', [[15, -110], [13, -20], [17, 0], [17, 8], [11, 24], [6, 44], [7, 48], [0.01, 70]], [0, 0, z], { seg: 12, uv: 14, c: i & 1 ? D : C });
      for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3 + 0.2; win(f, Math.cos(a) * 17.2, -2, z + Math.sin(a) * 17.2, 3, 5, Math.PI / 2 - a, 3.2); }
    }
    for (let i = 0; i < 4; i++) { f.cyl('stone', 3.2, 5, 190, [24, -15, -50 + i * 33], { seg: 10, uv: 12, c: D }); f.cyl('glow', 2.8, 2.8, 0.5, [24, 80.4, -50 + i * 33], { seg: 10, c: 0xff6a22, k: 5 }); }
    f.box('stone', 10, 8, 110, [10, -14, 0], { uv: 10, c: C });
    list.push(f);
  }
  { // A giant arch with no bridge left on it.
    const f = new Forge(), s = shapeFrom(lancet(90, 60, 10)); s.holes.push(pathFrom(lancet(66, 58, 10), 0, 0.1));
    f.extrude('stone', s, 16, [0, -110, 0], { uv: 16, c: C });
    for (const sx of [-1, 1]) { f.box('stone', 18, 130, 22, [sx * 42, -60, 0], { uv: 14, c: D }); f.cone('stone', 9, 40, [sx * 42, 24, 0], { seg: 4, c: C }); }
    list.push(f);
  }
  { // Lone lantern spire on a rock stack.
    const f = new Forge();
    f.lathe('stone', [[34, -130], [26, -80], [22, -62], [17, -40], [15, -30], [0.01, -28]], [0, 0, 0], { seg: 7, uv: 12, c: D });
    spire(f, 0, 0, 8, 130, 64);
    for (let k = 0; k < 8; k++) { const a = (k * Math.PI) / 4; win(f, Math.cos(a) * 8, 2, Math.sin(a) * 8, 2.2, 8, Math.PI / 2 - a, 3.4); }
    list.push(f);
  }
  return list;
}

export class ViaductStreamer {
  constructor(scene, mats) {
    this.scene = scene; this.mats = mats; this.s = 400; this.time = 0; this.v = 0;
    this.weatherKey = 'clear'; this.w = { ...WEATHER.clear };
    for (const k of COL) this.w[k] = new THREE.Color(WEATHER.clear[k]);
    this.flash = 0; this.strikeT = 4; this.onStrike = null; this.rodTarget = null;
    this.flashDir = new THREE.Vector3(0, 0.3, -1); this.viewFwd = new THREE.Vector3(0, 0, -1);
    this.root = new THREE.Group(); scene.add(this.root);
    scene.fog = new THREE.FogExp2(0x5c7184, 0.0021);
    const inst = (forge, count) => {
      const out = [];
      for (const key of forge.bins.keys()) {
        const m = new THREE.InstancedMesh(forge.geometry(key), mats[key], count);
        m.frustumCulled = false; m.receiveShadow = key !== 'glow'; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.root.add(m); out.push(m);
      }
      return out;
    };
    this.span = inst(spanGeometry(), SPANS * 3);
    this.rail = inst(railGeometry(), RAILS * 3);
    this.gantry = inst(gantryGeometry(), GANTRIES);
    this.mega = megaGeometries().map((f) => inst(f, MEGAS));
    this.buildWire(); this.buildSky(); this.buildRidges(); this.buildCloudSea(); this.buildRain(); this.buildEmbers(); this.buildBolt();
    this.sun = new THREE.DirectionalLight(0xcfe0f5, 2.1);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -34; sc.right = 34; sc.top = 34; sc.bottom = -34; sc.near = 10; sc.far = 150;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05;
    this.hemi = new THREE.HemisphereLight(0x9db6cc, 0x2a2420, 0.75);
    scene.add(this.sun, this.sun.target, this.hemi);
    this.focusShadow(0, 2, 0);
  }
  buildWire() {
    const n = 40, g = new THREE.BufferGeometry(), idx = []; this.wireN = n;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.wire = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x14181c, side: THREE.DoubleSide })); this.wire.frustumCulled = false; this.root.add(this.wire);
  }
  buildSky() {
    this.skyU = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, cloud: { value: 0.6 }, yaw: { value: 0 }, drift: { value: 0 }, flash: { value: 0 }, fdir: { value: new THREE.Vector3(0, 0.3, -1) }, noise: { value: this.mats.noise } };
    const m = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.skyU,
      vertexShader: 'varying vec3 v; void main(){ v = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix)*position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 v; uniform vec3 top,mid,low,fdir; uniform float cloud,yaw,drift,flash; uniform sampler2D noise;
      float fb(vec2 p){ return texture2D(noise,p).r*.6+texture2D(noise,p*2.7+.31).g*.28+texture2D(noise,p*6.3+.7).r*.12; }
      void main(){ vec3 d = normalize(v); float c=cos(yaw), s=sin(yaw); vec3 w = vec3(c*d.x+s*d.z, d.y, -s*d.x+c*d.z);
        float y = max(d.y,0.); vec3 col = mix(low, mid, smoothstep(0.,.22,y)); col = mix(col, top, smoothstep(.12,.75,y));
        float br = pow(max(0.,dot(w,normalize(vec3(-.55,.30,-.78)))),6.); col += (low*1.1+.08)*br*.7*(1.1-cloud*.65);
        vec2 p = w.xz/(abs(d.y)+.16)*.11;
        float a = fb(p+vec2(0.,drift)), b = fb(p*1.9+vec2(.4,drift*1.8)), m2 = a*.62+b*.38;
        float den = smoothstep(.60-cloud*.26,.76-cloud*.16,m2)*smoothstep(-.02,.14,d.y);
        float lit = smoothstep(-.06,.10, a-fb(p+vec2(-.03,drift-.03)));
        vec3 cc = mix(top*.6, mid*1.1+low*.35, lit); cc += (low*.9+.1)*br*.6;
        col = mix(col, cc, den*.94);
        float az = atan(w.x,-w.z); float th = fb(vec2(az*.32, .13)); float shelf = smoothstep(.0,.05, th*.42-.08-d.y);
        float inner = fb(vec2(az*.9, d.y*1.6)); col = mix(col, mix(mid*.8,low*.75,smoothstep(.35,.65,inner)), shelf*.7*smoothstep(-.05,.02,d.y)*smoothstep(3.14,2.6,abs(az)));
        float fl = flash*(.25+1.6*pow(max(0.,dot(d,normalize(fdir))),5.)); col += vec3(.62,.74,1.)*fl*(.35+den*.9+shelf*.6);
        gl_FragColor = vec4(col,1.); }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
  }
  buildRidges() {
    // Canyon walls: strips displaced by periodic noise of track distance, so they stream with true parallax and no seam.
    this.ridgeU = { uS: { value: 0 }, uK: { value: CURVES.map((c) => new THREE.Vector3(c.k, c.a, c.p)) }, near: { value: new THREE.Color(0x2c3a46) }, fogC: { value: new THREE.Color() }, fogD: { value: 0.002 }, flash: { value: 0 } };
    const mk = (off, h, amp, fr, shade) => {
      const nx = 300, ny = 9, g = new THREE.BufferGeometry(), pos = [], idx = [];
      for (const side of [-1, 1]) {
        const base = pos.length / 3;
        for (let i = 0; i <= nx; i++) { const u = -500 + Math.pow(i / nx, 1.35) * 3700; for (let j = 0; j <= ny; j++) pos.push(side * off, j / ny, u); }
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = base + i * (ny + 1) + j; idx.push(a, a + 1, a + ny + 1, a + 1, a + ny + 2, a + ny + 1); }
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
      const m = new THREE.ShaderMaterial({
        side: THREE.DoubleSide, uniforms: { ...this.ridgeU, hh: { value: h }, amp: { value: amp }, fr: { value: fr }, shade: { value: shade } },
        vertexShader: `${BEND} uniform float hh,amp,fr; varying float vY,vD,vN; varying vec3 vW;
          float Pn(float s,float n,float p){ return sin(6.2831853*n*s/${LOOP.toFixed(1)}+p); }
          float H(float s,float o){ return abs(Pn(s,61.*fr,o))*.5+abs(Pn(s,149.*fr,o*2.1+1.))*.28+abs(Pn(s,337.*fr,o*3.+2.))*.14+abs(Pn(s,811.*fr,o+4.))*.08+abs(Pn(s,1433.*fr,o*2.+1.))*.05; }
          void main(){ float u = position.z, s = uS+u; float o = position.x>0.?1.7:5.2; float h = H(s,o); float t = position.y;
            float y = mix(-130., hh*(.35+amp*h), t);
            float spread = (1.-t)*hh*.55*(.6+.6*Pn(s,223.,t*3.+o)); float jag = (Pn(s,1201.,t*9.+o)*.05+Pn(s,2903.,t*21.+o)*.025)*hh*(1.-t*.7);
            float x = position.x - sign(position.x)*(spread+jag);
            float rel = bendH(s)-bendH(uS); float cx = bendX(s)-bendX(uS)-bendH(uS)*u;
            vec3 p = vec3(cx + x*cos(rel), y, -u + x*sin(rel)); vW=p; vY=t; vN = h+.35*Pn(s,1609.,t*14.+o);
            vec4 mv = modelViewMatrix*vec4(p,1.); vD = length(mv.xyz); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `uniform vec3 near,fogC; uniform float fogD,flash,shade; varying float vY,vD,vN; varying vec3 vW;
          void main(){ vec3 n = normalize(cross(dFdx(vW),dFdy(vW))); n *= n.y<0.?-1.:1.; float l = .5+.5*dot(n, normalize(vec3(-.5,.75,-.45)));
            float st = sin(vW.y*.21+sin(vW.z*.013+vW.x*.011)*3.+vN*5.); vec3 c = near*shade*(.36+.95*l)*(.84+.3*vN)*(1.+.1*st); c += vec3(.45,.56,.75)*flash*.35*l;
            float f = 1.-exp(-vD*vD*fogD*fogD*.16); f = max(f, smoothstep(.34,.0,vY)*.92); vec3 fc = fogC*(1.+flash*.5);
            gl_FragColor = vec4(mix(c,fc,clamp(f,0.,.94)),1.); }`,
      });
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.root.add(mesh); return mesh;
    };
    this.ridges = [mk(1500, 430, 1.5, 1, 1.0), mk(760, 190, 1.3, 2, 0.8), mk(360, 46, 1.5, 3, 0.6)];
  }
  buildCloudSea() {
    this.seaU = { uS: this.ridgeU.uS, time: { value: 0 }, fogC: this.ridgeU.fogC, low: { value: new THREE.Color() }, flash: this.ridgeU.flash, noise: { value: this.mats.noise }, yaw: { value: 0 }, fogD: this.ridgeU.fogD };
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.seaU,
      vertexShader: 'varying vec3 w; void main(){ w = (modelMatrix*vec4(position,1.)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(w,1.); }',
      fragmentShader: `varying vec3 w; uniform float time,yaw,uS,flash,fogD; uniform vec3 fogC,low; uniform sampler2D noise;
        void main(){ vec2 p = vec2(w.x*cos(yaw)-w.z*sin(yaw), w.z*cos(yaw)+w.x*sin(yaw)); p = vec2(p.x, p.y-uS)/900.;
          float a = texture2D(noise,p+vec2(time*.004,0.)).r, b = texture2D(noise,p*3.+vec2(-time*.01,.2)).g, c = texture2D(noise,p*8.+vec2(time*.02,.5)).r;
          float n = a*.55+b*.3+c*.15; float d = length(w.xz); float lit = smoothstep(.3,.75,n);
          vec3 col = mix(fogC*.42, mix(fogC,low,.35)*1.12, lit); col += vec3(.5,.62,.85)*flash*lit*.7;
          float f = 1.-exp(-d*d*fogD*fogD*.35); col = mix(col, fogC*(1.+flash*.4), f);
          gl_FragColor = vec4(col, smoothstep(.22,.5,n)*.55+.4); }`,
    });
    const g = new THREE.CircleGeometry(2600, 48); g.rotateX(-Math.PI / 2);
    this.sea = new THREE.Mesh(g, m); this.sea.frustumCulled = false; this.sea.renderOrder = 1; this.scene.add(this.sea);
  }
  buildRain() {
    const N = 2600, base = new Float32Array(N * 6), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const x = Math.random(), y = Math.random(), z = Math.random(); base.set([x, y, z, x, y, z], i * 6); end[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(base, 3)); g.setAttribute('e', new THREE.BufferAttribute(end, 1));
    this.rainU = { off: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() }, vel: { value: new THREE.Vector3() }, amt: { value: 0 }, flash: { value: 0 }, col: { value: new THREE.Color(0xa9c0d4) } };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.rainU,
      vertexShader: `attribute float e; uniform vec3 off,cam,vel; uniform float amt; varying float a; const vec3 B = vec3(46.,30.,60.);
        void main(){ vec3 p = mod(position*B + off - cam + B*.5, B) - B*.5; float id = fract(position.x*91.7+position.z*37.3);
          a = (1.-e*.85)*step(id,amt)*smoothstep(1.,4.,length(p))*(1.-smoothstep(16.,30.,length(p))); p -= vel*e*.021; gl_Position = projectionMatrix*viewMatrix*vec4(p+cam,1.); }`,
      fragmentShader: 'varying float a; uniform vec3 col; uniform float flash; void main(){ gl_FragColor = vec4(col*(1.+flash*2.), a*(.2+flash*.25)); }',
    }));
    this.rain.frustumCulled = false; this.rain.renderOrder = 6; this.scene.add(this.rain);
  }
  buildEmbers() {
    const N = 900, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3).map(() => Math.random()), 3));
    this.emberU = { off: { value: new THREE.Vector3() }, cam: { value: new THREE.Vector3() }, amt: { value: 0 }, time: { value: 0 }, px: { value: 1 } };
    this.embers = new THREE.Points(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: this.emberU,
      vertexShader: `uniform vec3 off,cam; uniform float amt,time,px; varying float a; const vec3 B = vec3(60.,34.,80.);
        void main(){ float id = fract(position.x*91.7+position.y*37.3); vec3 w = position*B+off+vec3(sin(time*2.+id*40.),cos(time*1.4+id*70.),0.)*1.2; vec3 p = mod(w-cam+B*.5,B)-B*.5;
          a = step(id,amt)*(.5+.5*sin(time*9.+id*90.))*(1.-smoothstep(20.,36.,length(p))); vec4 mv = viewMatrix*vec4(p+cam,1.); gl_Position = projectionMatrix*mv; gl_PointSize = px*(.5+id)*70./max(1.,-mv.z); }`,
      fragmentShader: 'varying float a; void main(){ float d = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.,.42,.1)*3.*a*smoothstep(.5,.1,d),1.); }',
    }));
    this.embers.frustumCulled = false; this.scene.add(this.embers);
  }
  buildBolt() {
    const n = 26, g = new THREE.BufferGeometry(), idx = []; this.boltN = n;
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx);
    this.boltMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 11, 16), transparent: true, opacity: 0, side: THREE.DoubleSide, fog: false, depthWrite: false, blending: THREE.AdditiveBlending });
    this.bolt = new THREE.Mesh(g, this.boltMat); this.bolt.frustumCulled = false; this.bolt.visible = false; this.scene.add(this.bolt);
  }
  setWeather(key) { if (WEATHER[key]) this.weatherKey = key; }
  /** Fire a lightning strike now. `target` grounds it (the Tesla car acting as a rod). */
  strike(target) {
    const a = Math.atan2(this.viewFwd.x, this.viewFwd.z) + (Math.random() - 0.5) * 1.5, R = 380 + Math.random() * 500;
    const tx = target ? target.x - 14 : Math.sin(a) * R, ty = target ? 120 : 260, tz = target ? target.z - 60 : Math.cos(a) * R;
    const bx = target ? target.x : tx + (Math.random() - 0.5) * 120, by = target ? target.y : -60, bz = target ? target.z : tz + (Math.random() - 0.5) * 120;
    const p = this.bolt.geometry.attributes.position, w = target ? 0.35 : 2.4, sx = -this.viewFwd.z * w, sz = this.viewFwd.x * w;
    let jx = 0, jz = 0;
    for (let i = 0; i < this.boltN; i++) {
      const t = i / (this.boltN - 1), k = Math.sin(t * Math.PI), f = 1 - t * 0.5;
      jx += (Math.random() - 0.5) * (target ? 7 : 34); jz += (Math.random() - 0.5) * (target ? 5 : 20);
      const x = lerp(tx, bx, t) + jx * k, y = lerp(ty, by, t), z = lerp(tz, bz, t) + jz * k;
      p.setXYZ(i * 2, x - sx * f, y, z - sz * f); p.setXYZ(i * 2 + 1, x + sx * f, y, z + sz * f);
    }
    p.needsUpdate = true; this.bolt.visible = true; this.boltMat.opacity = 1; this.flash = target ? 1.25 : 1;
    this.flashDir.set(tx, 120, tz).normalize();
    if (this.onStrike) this.onStrike(!!target, tx, tz);
  }
  place(sets, start, count, pitch, slotOffset, off, yOff) {
    const s0 = Math.floor(this.s / pitch) - start;
    for (let i = 0; i < count; i++) {
      const u = (s0 + i) * pitch + pitch / 2 - this.s;
      sample(this.s, u, off, P);
      dummy.position.set(P.x, P.y + yOff, P.z); dummy.rotation.set(P.pitch, P.yaw, P.roll * (off ? 0.6 : 1)); dummy.updateMatrix();
      for (const m of sets) m.setMatrixAt(slotOffset + i, dummy.matrix);
    }
  }
  update(dt, speedKmh, cam, calm) {
    const v = speedKmh / 3.6; this.s = wrap(this.s + v * dt); this.time += dt; this.v = v;
    const W = WEATHER[this.weatherKey], w = this.w, kd = 1 - Math.exp(-dt * 0.9);
    for (const k of NUM) w[k] += (W[k] - w[k]) * kd;
    for (const k of COL) w[k].lerp(_c.set(W[k]), kd);
    this.strikeT -= dt * (0.15 + w.strike * 5);
    if (this.strikeT <= 0) { this.strikeT = 2.2 + Math.random() * 4; this.strike(this.rodTarget && w.strike > 0.15 && Math.random() < 0.4 ? this.rodTarget : null); }
    this.flash = Math.max(0, this.flash - dt * (this.flash > 0.5 ? 3.4 : 1.6));
    const flick = calm ? 1 : 0.55 + 0.45 * Math.sin(this.time * 70), fl = this.flash * flick * (calm ? 0.3 : 1);
    this.boltMat.opacity = clamp(this.flash * 1.6 - 0.5, 0, 1) * (calm ? 0.7 : 0.5 + 0.5 * Math.sin(this.time * 90));
    if (this.flash < 0.3) this.bolt.visible = false;
    dummy.scale.setScalar(1);
    this.place(this.span, BACK, SPANS, SPAN, 0, 0, 0);
    this.place(this.span, BACK, SPANS, SPAN, SPANS, LINE_OFFSET, -0.6); this.place(this.span, BACK, SPANS, SPAN, SPANS * 2, -LINE_OFFSET, -0.6);
    this.place(this.rail, RAIL_BACK, RAILS, RAIL, 0, 0, 0);
    this.place(this.rail, RAIL_BACK, RAILS, RAIL, RAILS, LINE_OFFSET, -0.6); this.place(this.rail, RAIL_BACK, RAILS, RAIL, RAILS * 2, -LINE_OFFSET, -0.6);
    this.place(this.gantry, GANTRY_BACK, GANTRIES, GANTRY, 0, 0, 0);
    for (const m of this.span) m.instanceMatrix.needsUpdate = true;
    for (const m of this.rail) m.instanceMatrix.needsUpdate = true;
    for (const m of this.gantry) m.instanceMatrix.needsUpdate = true;
    // Megastructures: kind, side and setback are hashed from their absolute slot, so they never pop.
    const m0 = Math.floor(this.s / MEGA) - MEGA_BACK, slots = LOOP / MEGA;
    for (const set of this.mega) for (const m of set) m.count = 0;
    for (let i = 0; i < MEGAS; i++) {
      const slot = (((m0 + i) % slots) + slots) % slots, h = hash1(slot + 3), h2 = hash1(slot * 7 + 1), side = hash1(slot * 3 + 9) > 0.5 ? 1 : -1;
      const kind = (h * 4) | 0, u = (m0 + i) * MEGA + MEGA / 2 - this.s, off = side * (110 + h2 * 190);
      sample(this.s, u, off, P);
      dummy.position.set(P.x, -6 - h2 * 22, P.z); dummy.rotation.set(0, P.yaw + (side > 0 ? Math.PI : 0) + (kind === 2 ? 0.5 : 0), 0); dummy.scale.setScalar(0.8 + h * 0.5); dummy.updateMatrix();
      for (const m of this.mega[kind]) { m.setMatrixAt(m.count, dummy.matrix); m.count++; }
    }
    for (const set of this.mega) for (const m of set) m.instanceMatrix.needsUpdate = true;
    // Catenary wire, sagging between gantries.
    const wp = this.wire.geometry.attributes.position, w0 = Math.floor(this.s / 12) - 13;
    for (let i = 0; i < this.wireN; i++) {
      const a = (w0 + i) * 12; sample(this.s, a - this.s, 0, P);
      const t = ((((a - GANTRY / 2) % GANTRY) + GANTRY) % GANTRY) / GANTRY, y = P.y + 9.1 - Math.sin(t * Math.PI) * 0.5, x = P.x - Math.sin(P.roll) * 9;
      wp.setXYZ(i * 2, x - 0.03, y, P.z); wp.setXYZ(i * 2 + 1, x + 0.03, y + 0.05, P.z);
    }
    wp.needsUpdate = true;
    const yaw = heading(this.s), R = this.ridgeU, u = this.skyU;
    R.uS.value = this.s; R.fogC.value.copy(w.fog); R.fogD.value = w.fogD; R.flash.value = fl; R.near.value.copy(w.mid).multiplyScalar(0.55);
    this.seaU.time.value = this.time; this.seaU.yaw.value = -yaw; this.seaU.low.value.copy(w.low);
    this.sea.position.set(cam.position.x, -72 - height(this.s) * 0.6, cam.position.z);
    u.top.value.copy(w.top); u.mid.value.copy(w.mid); u.low.value.copy(w.low); u.cloud.value = w.cloud; u.yaw.value = -yaw; u.drift.value = (u.drift.value + dt * 0.0016 * (v / 40)) % 50; u.flash.value = fl; u.fdir.value.copy(this.flashDir);
    this.scene.fog.color.copy(w.fog).multiplyScalar(1 + fl * 0.45); this.scene.fog.density = w.fogD;
    this.sun.intensity = w.sun + fl * 4; this.sun.color.copy(w.sunC); this.hemi.intensity = w.hemi + fl * 1.3;
    this.hemi.color.copy(w.low).lerp(WHITE, 0.25);
    cam.getWorldDirection(this.viewFwd);
    // Rain and embers wrap in a box around the camera; the headwind is the train's own speed.
    const lat = curvature(this.s) * v * v * 0.15, o = this.rainU.off.value, eo = this.emberU.off.value;
    this.rainU.vel.value.set(6 * w.wind + lat, -24, v * 0.95); o.addScaledVector(this.rainU.vel.value, dt); o.x %= 46; o.y %= 30; o.z %= 60;
    this.rainU.cam.value.copy(cam.position); this.rainU.amt.value = w.rain * (calm ? 0.6 : 1); this.rainU.flash.value = fl; this.rainU.col.value.copy(w.low).lerp(WHITE, 0.35); this.rain.visible = w.rain > 0.02;
    eo.x = (eo.x + dt * (5 + lat)) % 60; eo.y = (eo.y - dt * 2.2) % 34; eo.z = (eo.z + dt * v * 0.8) % 80;
    this.emberU.cam.value.copy(cam.position); this.emberU.amt.value = w.ember; this.emberU.time.value = this.time; this.embers.visible = w.ember > 0.02;
  }
  /** Keep the shadow frustum on the action, snapped to texels so shadows do not swim. */
  focusShadow(x, y, z) {
    const k = 68 / 2048, sx = Math.round(x / k) * k, sz = Math.round(z / k) * k;
    this.sun.position.set(sx - 38, y + 52, sz - 34); this.sun.target.position.set(sx, y, sz); this.sun.target.updateMatrixWorld();
  }
  setPixelRatio(pr) { this.emberU.px.value = pr; }
}
