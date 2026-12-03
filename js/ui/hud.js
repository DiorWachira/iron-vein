// Diegetic HUD: leaded-lancet integrity schematic, rose-window pressure gauge, station meters, threat pointers.
import { setTextura, texturaPath } from './textura.js';
import { clamp } from '../core/util.js';

const $ = (id) => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const el = (tag, attrs, parent, text) => { const n = document.createElementNS(NS, tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text !== undefined) n.textContent = text; if (parent) parent.append(n); return n; };
const FIRE = ['#ffb24d', '#ff8a2e', '#ffd48a', '#e8641f', '#ff9d3f', '#f6c064'];
const LANCET = 'M-32 96V44Q-29 16 0 2Q29 16 32 44V96Z';
const NAMES = { LOCO: 'Locomotive', RAILGUN: 'Railgun', TESLA: 'Tesla', FLAK: 'Flak', CARGO: 'Cargo' };
export const carName = (id) => NAMES[id];

export class Hud {
  constructor() {
    this.root = $('hud'); this.cache = {}; this.cars = []; this.hitT = 0; this.bannerT = 0; this.threats = []; this.logs = [];
    this.buildSchematic(); this.buildGauge();
    for (let i = 0; i < 8; i++) { const d = document.createElement('div'); d.className = 'threat'; d.hidden = true; const s = el('svg', { viewBox: '-15 -18 30 36' }, d); el('path', { d: 'M0 -17Q12 -8 13 6V16L0 8L-13 16V6Q-12 -8 0 -17Z', fill: 'currentColor', stroke: '#12040a', 'stroke-width': 2 }, s); const b = document.createElement('b'); d.append(b); $('threats').append(d); this.threats.push({ d, s, b }); }
  }
  set(id, v) { if (this.cache[id] === v) return; this.cache[id] = v; $(id).textContent = v; }
  style(id, prop, v) { const k = id + prop; if (this.cache[k] === v) return; this.cache[k] = v; $(id).style.setProperty(prop, v); }
  cls(id, name, on) { const k = id + '.' + name; if (this.cache[k] === on) return; this.cache[k] = on; $(id).classList.toggle(name, on); }
  buildSchematic() {
    const svg = $('schematic'), defs = el('defs', {}, svg), clip = el('clipPath', { id: 'lancet-clip' }, defs); el('path', { d: LANCET }, clip);
    ['LOCO', 'RAILGUN', 'TESLA', 'FLAK', 'CARGO'].forEach((id, i) => {
      const x = 44 + i * 88, g = el('g', { class: 'car', transform: `translate(${x} 0)` }, svg);
      if (i < 4) el('path', { class: 'car-link', d: 'M34 84H54' }, g);
      el('path', { class: 'car-back', d: LANCET }, g);
      const panes = el('g', { 'clip-path': 'url(#lancet-clip)' }, g), list = [];
      // Quarry lattice, ordered from the sill up so damage darkens the window from the top.
      for (let r = 5; r >= 0; r--) for (let c = 0; c < 3; c++) { const cx = -21.5 + c * 21.5 + (r & 1 ? 10.75 : 0), cy = 10 + r * 17; if (cx > 32) continue; list.push(el('path', { class: 'pane', d: `M${cx} ${cy - 17}L${cx + 10.75} ${cy}L${cx} ${cy + 17}L${cx - 10.75} ${cy}Z`, style: `--h:${FIRE[(r * 7 + c * 3 + i) % 6]}` }, panes)); }
      el('path', { class: 'car-shield', d: 'M-36 98V43Q-33 12 0 -3Q33 12 36 43V98' }, g);
      el('path', { class: 'car-frame', d: LANCET }, g);
      const bomb = el('text', { class: 'car-bomb', x: 0, y: 66 }, g, ''); el('text', { class: 'car-label', x: 0, y: 111 }, g, id);
      this.cars.push({ g, list, bomb, shield: g.querySelector('.car-shield'), x, state: '' });
    });
    this.me = el('path', { class: 'me', d: 'M0 -9L7 3L0 0L-7 3Z' }, svg);
  }
  buildGauge() {
    const s = $('gauge'); el('circle', { cx: 100, cy: 100, r: 97, fill: '#0b141b', stroke: '#d2a14b', 'stroke-width': 5 }, s); el('circle', { cx: 100, cy: 100, r: 90, fill: 'none', stroke: '#6d4f1f', 'stroke-width': 2 }, s);
    const arc = (a0, a1, r, w, c) => { const p = (a) => [100 + Math.sin(a) * r, 100 - Math.cos(a) * r], [x0, y0] = p(a0), [x1, y1] = p(a1); el('path', { d: `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`, fill: 'none', stroke: c, 'stroke-width': w }, s); };
    const A0 = -2.2, A1 = 2.2; this.A0 = A0; this.A1 = A1;
    // Rose-window petals between the rim and the hub; the last fifth is the red line.
    for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; el('path', { d: 'M0 -34Q16 -50 0 -70Q-16 -50 0 -34Z', transform: `translate(100 100) rotate(${(a * 180) / Math.PI})`, fill: 'rgb(255 122 47 / .10)', stroke: '#7d5c25', 'stroke-width': 2 }, s); }
    arc(A0, A1, 82, 3, '#8f9aa1'); arc(A0 + (A1 - A0) * 0.8, A1, 80, 9, '#ff7a2f');
    for (let i = 0; i <= 10; i++) { const a = A0 + ((A1 - A0) * i) / 10, x = Math.sin(a), y = -Math.cos(a); el('path', { d: `M${100 + x * 86} ${100 + y * 86}L${100 + x * (i % 5 ? 77 : 71)} ${100 + y * (i % 5 ? 77 : 71)}`, stroke: '#e8e4d8', 'stroke-width': i % 5 ? 2 : 3 }, s); }
    el('circle', { cx: 100, cy: 100, r: 36, fill: '#0b141b', stroke: '#7d5c25', 'stroke-width': 2 }, s);
    this.needle = el('path', { class: 'needle', d: 'M97.4 64L100 16L102.6 64Z', fill: '#ffd48a', stroke: '#1a0d04', 'stroke-width': 1 }, s);
    el('text', { x: 100, y: 180, 'text-anchor': 'middle', fill: '#aab4ba', 'font-size': 12, 'font-family': 'inherit' }, s, 'boiler');
  }
  show(on) { this.root.hidden = !on; }
  hit(kill) { this.hitT = kill ? 0.26 : 0.12; this.cls('hitmark', 'kill', kill); }
  log(text, cls = '') {
    const ol = $('log'), li = document.createElement('li'); li.textContent = text; if (cls) li.className = cls; ol.prepend(li); while (ol.children.length > 4) ol.lastChild.remove();
    setTimeout(() => { li.classList.add('out'); setTimeout(() => li.remove(), 320); }, 4600);
  }
  banner(name, sub, secs = 4) { setTextura($('banner-name'), name); $('banner-name').style.setProperty('--w', String(Math.round(texturaPath(name).w * 5.2))); $('banner-sub').textContent = sub || ''; $('banner-sub').hidden = !sub; this.bannerT = secs; $('banner').classList.add('on'); }
  clear() { $('log').replaceChildren(); $('banner').classList.remove('on'); this.bannerT = 0; }
  prompt(p) {
    $('prompt').hidden = !p; if (!p) return;
    this.set('prompt-text', p.text); this.cls('prompt', 'danger', !!p.danger); this.style('prompt-fill', 'transform', `scaleX(${(p.k || 0).toFixed(3)})`);
  }
  /** g: snapshot assembled by main.js every frame. */
  update(dt, g) {
    const { consist, player } = g;
    setTextura($('wave-name'), g.waveName); this.set('wave-count', g.waveCount); this.set('wave-left', g.left); this.set('odo', (g.distance / 1000).toFixed(1)); this.set('score', g.score.toLocaleString());
    consist.cars.forEach((c, i) => {
      const u = this.cars[i], lit = c.attached ? Math.ceil((c.hp / c.max) * u.list.length) : 0, st = `${lit}|${c.attached}|${c.bombT >= 0}|${c.hitT > 0}|${c.bombT >= 0 ? Math.ceil(c.bombT) : ''}|${Math.round(consist.shield / 10)}`;
      if (st === u.state) return; u.state = st;
      u.list.forEach((p, k) => p.classList.toggle('lit', k < lit)); u.g.classList.toggle('gone', !c.attached); u.g.classList.toggle('bomb', c.bombT >= 0); u.g.classList.toggle('hit', c.hitT > 0); u.g.classList.toggle('low', c.hp < c.max * 0.35);
      u.bomb.textContent = c.bombT >= 0 ? Math.ceil(c.bombT) : ''; u.shield.style.opacity = c.attached ? (consist.shield / consist.shieldMax).toFixed(2) : '0';
    });
    this.me.setAttribute('transform', `translate(${clamp(44 + g.meCar * 88, 8, 432).toFixed(1)} 124)`);
    this.set('speed', String(Math.round(consist.speed))); this.needle.style.transform = `rotate(${(((this.A0 + (this.A1 - this.A0) * consist.heat / 100) * 180) / Math.PI).toFixed(1)}deg)`;
    this.cls('lever-od', 'on', consist.overdrive); this.cls('lever-od', 'off', consist.ventT > 0); this.cls('lever-br', 'on', consist.brakeT > 0); this.cls('lever-br', 'off', consist.brakeCd > 0 && consist.brakeT <= 0);
    // Station.
    const t = player.turret; this.set('station-name', t ? t.stats.name : 'Roof-runner'); this.set('station-hint', t ? t.stats.hint : g.zipHint);
    const m = (k, label, v, c, warn) => { this.set(`m-${k}-label`, label); this.style(`m-${k}-fill`, 'transform', `scaleX(${clamp(v, 0, 1).toFixed(3)})`); this.style(`m-${k}`, '--c', c); this.cls(`m-${k}`, 'warn', !!warn); };
    m('a', 'Vitality', player.hp / 100, 'var(--brass)', player.hp < 35); m('b', 'Train shield', consist.shield / 100, 'var(--cobalt)');
    if (t) { if (t.id === 'RAILGUN') m('c', t.cd > 0 ? 'Recycling' : 'Overcharge', t.cd > 0 ? 1 - t.cd / 1.4 : t.charge, t.cd > 0 ? 'var(--ash)' : 'var(--cobalt)'); else m('c', t.locked ? 'Overheated' : 'Heat', t.heat, 'var(--ember)', t.locked); if (t.id === 'TESLA') m('b', 'Arc bank', consist.arc / 100, 'var(--cobalt)'); }
    else m('c', 'Arc bank', consist.arc / 100, 'var(--cobalt)');
    const kind = t ? t.id : 'foot'; if (this.cache.kind !== kind) { this.cache.kind = kind; $('reticle').dataset.kind = kind; }
    this.cls('reticle', 'lock', g.locked); this.cls('reticle', 'hot', !!(t && t.locked)); if (t) this.style('reticle', '--q', String(Math.round(t.charge * 100)));
    this.hitT = Math.max(0, this.hitT - dt); this.style('hitmark', 'opacity', this.hitT > 0 ? '1' : '0');
    this.style('hud', '--v', clamp((consist.speed - 110) / 110, 0, 1).toFixed(2));
    const hurt = clamp((45 - player.hp) / 60 + (player.hurtT > 4.7 ? 0.35 : 0), 0, 0.9); this.root.querySelector('.hurt').style.opacity = hurt.toFixed(2);
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) $('banner').classList.remove('on'); }
    // Boss.
    const b = g.boss; $('boss').hidden = !b;
    if (b) { this.set('boss-name', b.lance >= 0 ? (b.dodged ? 'Lance thrown wide' : `Siege lance on ${carName(consist.cars[b.car].id)}: brake!`) : ['', 'Dreadnought: break the guns', 'Dreadnought: arc the spires', 'Ascension: burst the gas cells'][b.phase]); this.cls('boss', 'lock', b.lance >= 0); const box = $('boss-cells'); if (box.children.length !== b.list.length) { box.replaceChildren(...b.list.map(() => { const i = document.createElement('i'); i.append(document.createElement('u')); return i; })); } b.list.forEach((v, i) => { box.children[i].firstChild.style.transform = `scaleX(${v.toFixed(2)})`; }); }
    // Off-screen threats.
    this.threats.forEach((th, i) => {
      const o = g.threats[i]; if (!o) { if (!th.d.hidden) th.d.hidden = true; return; }
      th.d.hidden = false; th.d.style.transform = `translate(${o.x.toFixed(0)}px,${o.y.toFixed(0)}px)`; th.s.style.transform = `rotate(${o.a.toFixed(0)}deg)`; if (th.b.textContent !== o.label) th.b.textContent = o.label;
    });
  }
  read(text) { if (this.cache.read === text) return; this.cache.read = text; $('train-read').textContent = text; }
}
