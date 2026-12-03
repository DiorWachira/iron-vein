// Procedural geometry, textures and materials. Nothing is loaded.
import * as THREE from 'three';
import { mulberry } from './util.js';

/** Pointed (lancet) arch outline from left foot over the apex to the right foot. */
export function lancet(w, spring, n = 8, k = 1) {
  const R = w * k, cx = -w / 2 + R, end = Math.acos(Math.min(1, cx / R));
  const pts = [[-w / 2, 0], [-w / 2, spring]];
  for (let i = 1; i <= n; i++) { const a = Math.PI - end * (i / n); pts.push([cx + R * Math.cos(a), spring + R * Math.sin(a)]); }
  return pts.concat(pts.slice(0, -1).reverse().map(([x, y]) => [-x, y]));
}
export function shapeFrom(pts) { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
export function pathFrom(pts, dx = 0, dy = 0) { const s = new THREE.Path(); pts.forEach(([x, y], i) => (i ? s.lineTo(x + dx, y + dy) : s.moveTo(x + dx, y + dy))); s.closePath(); return s; }

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _nm = new THREE.Matrix3(), _v = new THREE.Vector3(), _n = new THREE.Vector3();

/** Accumulates transformed primitives into one merged geometry per material key. */
export class Forge {
  constructor() { this.bins = new Map(); }
  add(geo, mat, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = o.p || [0, 0, 0], r = o.r || [0, 0, 0], s = o.s === undefined ? [1, 1, 1] : typeof o.s === 'number' ? [o.s, o.s, o.s] : o.s;
    _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...s));
    _nm.getNormalMatrix(_m);
    let bin = this.bins.get(mat);
    if (!bin) this.bins.set(mat, (bin = { pos: [], nor: [], uv: [], col: [] }));
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const col = _c.set(o.c ?? 0xffffff), k = o.k ?? 1, sc = 1 / (o.uv ?? 2);
    const R = col.r * k, G = col.g * k, B = col.b * k;
    const flip = _m.determinant() < 0;
    for (let i = 0; i < P.count; i++) {
      const j = flip ? i - (i % 3) + (2 - (i % 3)) : i;
      _v.fromBufferAttribute(P, j).applyMatrix4(_m);
      _n.fromBufferAttribute(N, j).applyMatrix3(_nm).normalize();
      bin.pos.push(_v.x, _v.y, _v.z); bin.nor.push(_n.x, _n.y, _n.z);
      if (o.keepUV && U) bin.uv.push(U.getX(j), U.getY(j));
      else {
        const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z);
        if (ay >= ax && ay >= az) bin.uv.push(_v.x * sc, _v.z * sc);
        else if (ax >= az) bin.uv.push(_v.z * sc, _v.y * sc);
        else bin.uv.push(_v.x * sc, _v.y * sc);
      }
      const sh = o.grad ? o.grad(_v, _n) : 1;
      bin.col.push(R * sh, G * sh, B * sh);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }
  box(mat, w, h, d, p, o = {}) { return this.add(new THREE.BoxGeometry(w, h, d), mat, { ...o, p }); }
  cyl(mat, r0, r1, h, p, o = {}) { return this.add(new THREE.CylinderGeometry(r0, r1, h, o.seg ?? 14, 1, !!o.open), mat, { ...o, p }); }
  cone(mat, r, h, p, o = {}) { return this.add(new THREE.ConeGeometry(r, h, o.seg ?? 8), mat, { ...o, p }); }
  ball(mat, r, p, o = {}) { return this.add(new THREE.SphereGeometry(r, o.seg ?? 14, (o.seg ?? 14) >> 1), mat, { ...o, p }); }
  ring(mat, R, r, p, o = {}) { return this.add(new THREE.TorusGeometry(R, r, o.rs ?? 6, o.seg ?? 24, o.arc ?? Math.PI * 2), mat, { ...o, p }); }
  lathe(mat, pts, p, o = {}) { return this.add(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), o.seg ?? 16), mat, { ...o, p }); }
  extrude(mat, shape, depth, p, o = {}) { const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -depth / 2); return this.add(g, mat, { ...o, p }); }
  tube(mat, pts, r, o = {}) { const c = new THREE.CatmullRomCurve3(pts.map((a) => new THREE.Vector3(...a)), !!o.closed, 'catmullrom', o.tension ?? 0.5); return this.add(new THREE.TubeGeometry(c, o.len ?? pts.length * 4, r, o.rs ?? 5, !!o.closed), mat, o); }
  /** Straight strut between two points. */
  strut(mat, a, b, r, o = {}) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
    const g = new THREE.CylinderGeometry(o.r1 ?? r, r, L, o.seg ?? 6);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L));
    const e = new THREE.Euler().setFromQuaternion(q);
    return this.add(g, mat, { ...o, p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], r: [e.x, e.y, e.z] });
  }
  /** Iron band following an outline (list of [x,y]) as boxes: lancet frames and tracery. */
  frame(mat, pts, w, d, p, o = {}) {
    const ry = o.ry || 0, ca = Math.cos(ry), sa = Math.sin(ry);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], L = Math.hypot(x1 - x0, y1 - y0);
      if (L < 1e-4) continue;
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, g = new THREE.BoxGeometry(L + w * 0.6, w, d);
      g.rotateZ(Math.atan2(y1 - y0, x1 - x0)); g.rotateY(ry);
      this.add(g, mat, { ...o, r: undefined, p: [p[0] + mx * ca, p[1] + my, p[2] - mx * sa] });
    }
    return this;
  }
  geometry(mat) {
    const b = this.bins.get(mat); if (!b) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
    g.computeBoundingSphere();
    return g;
  }
  build(mats, o = {}) {
    const root = new THREE.Group();
    for (const key of this.bins.keys()) {
      const m = new THREE.Mesh(this.geometry(key), mats[key]);
      m.castShadow = key !== 'glow' && key !== 'glass' && o.cast !== false;
      m.receiveShadow = key !== 'glow' && o.receive !== false;
      m.name = key; root.add(m);
    }
    return root;
  }
}

// ---------- Procedural textures ----------
function canvas(n) { const c = document.createElement('canvas'); c.width = c.height = n; return [c, c.getContext('2d', { willReadFrequently: true })]; }
function noiseField(n, seed, oct = 5, base = 4) {
  const rnd = mulberry(seed), out = new Float32Array(n * n);
  let amp = 1, tot = 0;
  for (let o = 0, f = base; o < oct; o++, f *= 2) {
    const g = new Float32Array(f * f).map(() => rnd());
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * f, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % f;
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * f, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % f;
        const a = g[y0 * f + x0] * (1 - sx) + g[y0 * f + x1] * sx, b = g[y1 * f + x0] * (1 - sx) + g[y1 * f + x1] * sx;
        out[y * n + x] += (a * (1 - sy) + b * sy) * amp;
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function tex(c, srgb) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function normalFrom(h, n, strength) {
  const [c, x] = canvas(n), im = x.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const l = h[j * n + ((i - 1 + n) % n)], r = h[j * n + ((i + 1) % n)], u = h[((j - 1 + n) % n) * n + i], d = h[((j + 1) % n) * n + i];
    let nx = (l - r) * strength, ny = (d - u) * strength;
    const k = 1 / Math.hypot(nx, ny, 1); nx *= k; ny *= k;
    const o = (j * n + i) * 4; im.data[o] = nx * 127 + 128; im.data[o + 1] = ny * 127 + 128; im.data[o + 2] = k * 127 + 128; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  return tex(c, false);
}
function surface(n, fn, strength) {
  const [ca, xa] = canvas(n), [cr, xr] = canvas(n), A = xa.createImageData(n, n), R = xr.createImageData(n, n), H = new Float32Array(n * n);
  const o = { r: 0, g: 0, b: 0, rough: 0.5, metal: 1, h: 0 };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    fn(x, y, o);
    const i = y * n + x, k = i * 4;
    A.data[k] = o.r * 255; A.data[k + 1] = o.g * 255; A.data[k + 2] = o.b * 255; A.data[k + 3] = 255;
    R.data[k] = 255; R.data[k + 1] = o.rough * 255; R.data[k + 2] = o.metal * 255; R.data[k + 3] = 255; H[i] = o.h;
  }
  xa.putImageData(A, 0, 0); xr.putImageData(R, 0, 0);
  return { map: tex(ca, true), rm: tex(cr, false), nm: normalFrom(H, n, strength) };
}

export function makeMaterials() {
  const n = 512, N1 = noiseField(n, 11), N2 = noiseField(n, 29, 4, 16), N3 = noiseField(n, 47, 3, 64);
  const at = (f, x, y) => f[(y & (n - 1)) * n + (x & (n - 1))];
  // Riveted boiler plate: 4 x 4 plates per tile, lapped seams, rivet rows, rain-streak rust.
  const iron = surface(n, (x, y, o) => {
    const px = x & 127, py = y & 127, ex = Math.min(px, 127 - px), ey = Math.min(py, 127 - py), e = Math.min(ex, ey);
    const seam = e < 2 ? 1 : 0, lip = e < 13 ? 1 : 0;
    let riv = 0;
    if (e < 14) {
      const dx = ex < 14 ? ex - 7.5 : ((px + 16) & 31) - 16, dy = ey < 14 ? ey - 7.5 : ((py + 16) & 31) - 16;
      const d = Math.hypot(dx, dy); riv = d < 3.6 ? Math.sqrt(1 - (d / 3.6) ** 2) : 0;
    }
    const a = at(N1, x, y), b = at(N2, x, y), c = at(N3, x, y), streak = at(N1, x * 3, y >> 3);
    const v = 0.56 + (a - 0.5) * 0.26 + (b - 0.5) * 0.16 + (c - 0.5) * 0.08 + lip * 0.04 + riv * 0.14 - seam * 0.26;
    const rust = Math.max(0, a * 0.6 + streak * 0.55 + lip * 0.06 - 0.66) * 3;
    o.r = v * (1 + rust * 0.5); o.g = v * (1 - rust * 0.12); o.b = v * Math.max(0.2, 1.06 - rust * 0.5);
    o.rough = Math.min(0.95, 0.38 + (b - 0.5) * 0.35 + rust * 0.4 + seam * 0.3 - riv * 0.1); o.metal = Math.max(0.15, 0.78 - rust * 0.5);
    o.h = lip * 0.35 + riv * 1.1 - seam * 0.9 + (c - 0.5) * 0.1 + (b - 0.5) * 0.15;
  }, 2.2);
  // Ashlar courses with weathered arrises and soot streaks.
  const stone = surface(n, (x, y, o) => {
    const row = (y / 64) | 0, off = (row & 1) * 64 + ((row * 37) & 31), bx = (x + off) & 127, by = y % 64;
    const e = Math.min(bx, 127 - bx, by, 63 - by) + (at(N2, x, y) - 0.5) * 5;
    const joint = e < 2.5 ? 1 : e < 5 ? 0.4 : 0;
    const id = (((((x + off) / 128) | 0) * 13 + row * 7) % 11) / 11;
    const a = at(N1, x, y), b = at(N2, x, y), c = at(N3, x, y), soot = at(N1, x * 2, y >> 2);
    const v = (0.5 + (id - 0.5) * 0.14 + (a - 0.5) * 0.3 + (c - 0.5) * 0.2) * (1 - joint * 0.5) * (1 - Math.max(0, soot - 0.5) * 1.1);
    o.r = v * 0.97; o.g = v; o.b = v * 1.03; o.rough = Math.min(1, 0.82 + (b - 0.5) * 0.2 - Math.max(0, 0.5 - soot) * 0.5); o.metal = 0; o.h = -joint * 1.4 + (a - 0.5) * 0.9 + (c - 0.5) * 0.5;
  }, 2.6);
  const brass = surface(256, (x, y, o) => {
    const l = at(N3, x * 2, y * 2), a = at(N1, x * 2, y * 2), b = at(N2, x * 2, y * 2);
    const tarn = Math.max(0, a * 0.7 + b * 0.5 - 0.62) * 1.6, v = 0.86 + (l - 0.5) * 0.14;
    o.r = v * (0.86 - tarn * 0.42); o.g = v * (0.62 - tarn * 0.28); o.b = v * (0.27 - tarn * 0.06); o.rough = 0.24 + tarn * 0.5 + (l - 0.5) * 0.1; o.metal = 1; o.h = (l - 0.5) * 0.2 - tarn * 0.3;
  }, 1.2);
  // Diamond tread plate for the decks.
  const tread = surface(256, (x, y, o) => {
    const u = (x + y) & 63, w = (x - y + 1024) & 63, cell = (((x + y) >> 6) + ((x - y + 1024) >> 6)) & 1;
    const d = cell ? Math.hypot((u - 32) / 22, (w - 32) / 7) : Math.hypot((u - 32) / 7, (w - 32) / 22), bump = d < 1 ? Math.sqrt(1 - d * d) : 0;
    const a = at(N1, x * 2, y * 2), b = at(N2, x * 2, y * 2), v = 0.3 + (a - 0.5) * 0.2 + bump * 0.2 + (b - 0.5) * 0.1;
    o.r = v * 1.03; o.g = v; o.b = v * 0.98; o.rough = 0.55 - bump * 0.25 + (b - 0.5) * 0.3; o.metal = 0.85; o.h = bump;
  }, 2.4);
  // Leaded glass, lit from behind. uv 0..1 covers a whole window.
  const [gc, gx] = canvas(256); gx.fillStyle = '#000'; gx.fillRect(0, 0, 256, 256);
  const pr = mulberry(5), hues = ['#ff8a2e', '#ffb24d', '#e8541f', '#ffd48a', '#c93418', '#ff9d3f', '#7ab0ff'];
  const quarry = (cx, cy, r) => { gx.fillStyle = hues[(pr() * (pr() < 0.15 ? 7 : 6)) | 0]; gx.globalAlpha = 0.5 + pr() * 0.5; gx.beginPath(); gx.moveTo(cx, cy - r); gx.lineTo(cx + r, cy); gx.lineTo(cx, cy + r); gx.lineTo(cx - r, cy); gx.fill(); };
  for (let j = 0; j <= 8; j++) for (let i = 0; i <= 8; i++) { quarry((i + 0.5) * 32, (j + 0.5) * 32, 14.5); quarry(i * 32, j * 32, 14.5); }
  const glassTex = tex(gc, true);
  // Shared fbm for smoke, clouds and the cloud sea.
  const [nc, nx] = canvas(256), NI = nx.createImageData(256, 256), F1 = noiseField(256, 91, 6, 4), F2 = noiseField(256, 53, 5, 8);
  for (let i = 0; i < 65536; i++) { NI.data[i * 4] = F1[i] * 255; NI.data[i * 4 + 1] = F2[i] * 255; NI.data[i * 4 + 2] = 128; NI.data[i * 4 + 3] = 255; }
  nx.putImageData(NI, 0, 0);
  const noise = tex(nc, false);

  const std = (s, o) => new THREE.MeshStandardMaterial({ map: s.map, roughnessMap: s.rm, metalnessMap: s.rm, normalMap: s.nm, vertexColors: true, roughness: 1, metalness: 1, ...o });
  return {
    iron: std(iron, {}), // Stone fills most of the screen, so it uses the cheap lit model: no per-light specular lobe.
    stone: new THREE.MeshLambertMaterial({ map: stone.map, normalMap: stone.nm, vertexColors: true }), brass: std(brass, {}), tread: std(tread, {}),
    plain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25 }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
    glass: new THREE.MeshStandardMaterial({ color: 0x080604, emissive: 0xffffff, emissiveMap: glassTex, emissiveIntensity: 2.1, roughness: 0.25, metalness: 0 }),
    noise,
  };
}

/** Small emissive scene, pre-filtered for reflections, so metal never renders black. */
export function makeEnvironment(renderer) {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 v; void main(){ v = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 v; void main(){ float y=v.y; vec3 c = mix(vec3(.05,.075,.1), vec3(.20,.27,.36), smoothstep(-.2,.9,y));
      c += vec3(.5,.62,.8)*pow(max(0.,dot(v,normalize(vec3(-.55,.5,-.65)))),8.)*1.6; c += vec3(.5,.18,.05)*pow(max(0.,dot(v,normalize(vec3(.4,-.1,.9)))),4.)*.9;
      c *= .75+.25*sin(v.x*9.+v.z*7.+y*14.); gl_FragColor = vec4(c,1.); }`,
  })));
  const strip = (x, y, z, w, h, c) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  strip(-20, 24, -24, 26, 6, new THREE.Color(2.2, 2.6, 3.2)); strip(26, 12, 10, 4, 22, new THREE.Color(0.9, 1.1, 1.5)); strip(6, -6, 30, 18, 4, new THREE.Color(2.4, 0.9, 0.25));
  const pm = new THREE.PMREMGenerator(renderer), rt = pm.fromScene(s, 0.03);
  pm.dispose();
  s.traverse((o) => { if (o.geometry) { o.geometry.dispose(); o.material.dispose(); } });
  return rt.texture;
}
