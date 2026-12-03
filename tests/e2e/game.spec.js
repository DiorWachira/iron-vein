import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const bot = fs.readFileSync(new URL('./bot.js', import.meta.url), 'utf8').replace('export function', 'window.installBot = function');
const problems = new WeakMap();

async function open(page, { seen = true } = {}) {
  const list = []; problems.set(page, list);
  page.on('pageerror', (e) => list.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /THREE|shader/i.test(m.text()))) list.push(m.text()); });
  await page.addInitScript((s) => { try { if (s && !sessionStorage.getItem('init')) { localStorage.setItem('ironvein.guide.seen', '1'); sessionStorage.setItem('init', '1'); } } catch { /* ignore */ } }, seen);
  await page.goto('/?nolock');
  await page.waitForFunction(() => !!window.__iv, null, { timeout: 120_000 });
  await page.evaluate(() => { window.__iv.game.manual = true; });
}
async function run(page) { await page.evaluate(() => { const i = window.__iv; i.start(); i.advance(0.2, false); i.game.rest = 1e9; }); }
test.afterEach(async ({ page }) => { expect(problems.get(page) || []).toEqual([]); });

test('boots to the title and starts a run from the button', async ({ page }) => {
  await open(page);
  await expect(page.locator('#title')).toBeVisible();
  await page.getByRole('button', { name: 'Raise steam' }).click();
  await expect(page.locator('#hud')).toBeVisible();
  const s = await page.evaluate(() => { window.__iv.advance(1); return window.__iv.state(); });
  expect(s.state).toBe('play'); expect(s.tail).toBe(4); expect(s.draws).toBeGreaterThan(50);
});

test('runs the whole train both ways through real physics without a fall', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, p = g.player, falls = []; p.respawnOn(4); const seen = new Set(); let stuck = 0, jumpT = 0;
    const orig = p.rescue.bind(p); p.rescue = (c) => { falls.push(p.body.z); orig(c); };
    const go = (yaw, done) => { i.look(yaw, 0); i.holdKey('fwd'); for (let k = 0; k < 60 * 60; k++) { const z = p.body.z; if (p.body.grounded) { jumpT -= 1; if (stuck > 8 || Math.random() < 0.02) { i.press('jump'); i.holdKey('jump'); } else i.letGo('jump'); } else if (stuck > 30) i.press('jump'); const sx = Math.sin(k / 40) > 0; i.letGo('left'); i.letGo('right'); if (stuck > 14) i.holdKey(sx ? 'left' : 'right'); g.update(1 / 60); stuck = Math.abs(p.body.z - z) < 0.01 ? stuck + 1 : 0; const c = g.train.carAt(p.body.z); if (p.body.grounded) seen.add(c.i); if (done(p.body.z)) return true; } return false; };
    const a = go(0, (z) => z < -48), b = go(Math.PI, (z) => z > 48); i.letGo('fwd'); return { a, b, seen: [...seen].sort(), falls, hp: p.hp };
  });
  expect(r.a).toBe(true); expect(r.b).toBe(true); expect(r.seen).toEqual([0, 1, 2, 3, 4]); expect(r.falls).toEqual([]);
});

test('zip-line, dash and turret mount keep the aim bearing', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, p = g.player; p.respawnOn(4); i.look(0, -0.1); i.advance(0.3, false); const z0 = p.body.z; i.press('zip'); i.advance(1.6, false); const z1 = p.body.z;
    const t = g.turrets[2]; p.body.x = 1.6; p.body.y = 1.8; p.body.z = t.car.z + 1; p.body.grounded = true; p.state = 'foot'; i.look(0.8, 0.12); i.advance(0.1, false); const prompt = g.prompt && g.prompt.kind; i.press('use'); i.advance(0.8, false); const st = p.state, yaw = p.yaw; i.press('use'); i.advance(0.8, false);
    return { dz: z0 - z1, prompt, st, yaw, after: p.state };
  });
  expect(r.dz).toBeGreaterThan(6); expect(r.prompt).toBe('mount'); expect(r.st).toBe('turret'); expect(r.yaw).toBeCloseTo(0.8, 5); expect(r.after).toBe('foot');
});

test('lead pips: every turret hits a crossing drone when aimed at its solution', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, out = {};
    for (const t of g.turrets) {
      g.enemies.reset(); if (g.player.turret) g.player.dismount(); g.player.mount(t); g.enemies.spawn('drone', 1); const c = g.enemies.contacts[0]; c.hp = c.max = 60; c.p.set(50, 20, -20); c.vel.set(0, 0, 0); let dead = false;
      for (let k = 0; k < 60 * 14 && !dead; k++) { const b = g.gunnery.best; const aim = b ? g.gunnery.bestLead : c.p; const d = aim.clone().sub(g.camPos); i.look(Math.atan2(-d.x, -d.z), Math.atan2(d.y, Math.hypot(d.x, d.z))); if (t.id === 'RAILGUN') i.fire(k % 3 === 0); else g.input.fire = true; g.update(1 / 60); dead = c.dead; }
      g.input.fire = false; out[t.id] = dead;
    }
    return out;
  });
  expect(r).toEqual({ RAILGUN: true, TESLA: true, FLAK: true });
});

test('a pod clamps and arms; the lever drops the carriage and the tail moves up', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, p = g.player; g.enemies.spawn('pod'); const c = g.enemies.contacts[0]; c.car = g.train.cars[4]; c.local.set(0.5, 4.1, -4); c.p.set(0, 14, 80); let t = 0; while (c.state !== 'clamped' && t++ < 60 * 20) g.update(1 / 60);
    const armed = g.consist.cars[4].bombT > 0; p.body.x = 1.5; p.body.y = 1.8; p.body.z = g.train.cars[3].z + g.train.cars[3].len / 2 - 1.3; p.body.grounded = true; p.state = 'foot'; i.advance(0.1, false); const prompt = g.prompt && g.prompt.kind; const hp = g.consist.cars.slice(0, 4).map((k) => k.hp); i.holdKey('use'); i.advance(1, false); i.letGo('use');
    const tail = g.consist.tail; let fell = false; for (let k = 0; k < 60 * 14; k++) { g.update(1 / 60); if (g.train.cars[4].state === 'fall') fell = true; }
    return { armed, prompt, tail, fell, gone: g.train.cars[4].state, same: JSON.stringify(hp) === JSON.stringify(g.consist.cars.slice(0, 4).map((k) => k.hp)), pods: g.enemies.contacts.filter((k) => k.kind === 'pod').length, boxes: g.train.boxes.some((b) => b.car === 4) };
  });
  expect(r).toEqual({ armed: true, prompt: 'lever', tail: 3, fell: true, gone: 'gone', same: true, pods: 0, boxes: false });
});

test('a charge can be disarmed on foot, and standing on a doomed carriage is survivable', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, p = g.player; g.enemies.spawn('pod'); const c = g.enemies.contacts[0]; c.car = g.train.cars[4]; c.local.set(0.5, 4.1, -4); c.p.set(0, 10, 70); let t = 0; while (c.state !== 'clamped' && t++ < 1200) g.update(1 / 60);
    p.respawnOn(4); p.body.x = 0.5; p.body.z = g.train.cars[4].z - 2.6; p.body.y = 3.4; i.advance(0.1, false); i.holdKey('use'); i.advance(1.6, false); i.letGo('use'); const disarmed = g.consist.cars[4].bombT < 0 && !g.enemies.alive;
    p.respawnOn(4); g.consist.decouple(4); i.advance(8, false); return { disarmed, hp: p.hp > 0, st: p.state, onTrain: g.train.carAt(p.body.z).state };
  });
  expect(r.disarmed).toBe(true); expect(r.hp).toBe(true); expect(r.st).toBe('foot'); expect(r.onTrain).toBe('on');
});

test('the boss goes through all three phases and the run ends at the terminus', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, phases = []; g.waves.begin(7); g.waves.queue.length = 0; g.enemies.spawn('boss'); i.advance(2, false);
    for (let k = 0; k < 3; k++) { phases.push(g.enemies.boss.phase); const b = g.enemies.boss, l = b.phase === 1 ? b.guns : b.phase === 2 ? b.spires : b.cells; for (const c of l.slice()) g.enemies.kill(c); i.advance(1, false); }
    for (const c of g.enemies.contacts) g.enemies.kill(c); i.advance(6, false); return { phases, done: g.enemies.boss.done };
  });
  expect(r.phases).toEqual([1, 2, 3]); expect(r.done).toBe(true);
  await expect(page.locator('#end')).toBeVisible(); await expect(page.locator('#end-text')).toContainText('home');
});

test('braking makes the siege lance miss', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => { const g = window.__iv.game; const go = (brake) => { g.enemies.reset(); g.consist.reset(); g.consist.shield = 0; g.enemies.spawn('boss'); const b = g.enemies.boss; b.z = -40; b.lanceT = 0.1; for (const k of b.guns) k.t = 1e9; let hit = null; const seen = () => { for (const e of g.enemies.events) if (e.type === 'lance') hit = e.missed; }; const orig = g.handleEvents.bind(g); g.handleEvents = () => { seen(); orig(); }; for (let k = 0; k < 60 * 5 && hit === null; k++) { if (brake && b.lance && b.lance.t < 1.3) g.consist.brake(); g.update(1 / 60); } g.handleEvents = orig; return hit; }; return { hit: go(false), dodged: go(true) }; });
  expect(r).toEqual({ hit: false, dodged: true });
});

test('random input stress: no NaN, no stuck state', async ({ page }) => {
  await open(page); await run(page);
  const r = await page.evaluate(() => {
    const i = window.__iv, g = i.game, p = g.player, keys = ['fwd', 'back', 'left', 'right', 'jump', 'use'], edges = ['jump', 'zip', 'use', 'overdrive', 'brake']; let nan = false, last = '', same = 0, maxSame = 0; g.waves.begin(6);
    for (let k = 0; k < 60 * 45; k++) { if (k % 7 === 0) { for (const a of keys) Math.random() < 0.4 ? i.holdKey(a) : i.letGo(a); if (Math.random() < 0.6) i.press(edges[(Math.random() * 5) | 0]); i.look(Math.random() * 6.28, Math.random() - 0.5); i.fire(Math.random() < 0.5); i.alt(Math.random() < 0.3); } if (k % 900 === 899) g.consist.decouple(g.consist.tail); g.update(1 / 60); g.consist.cars[0].hp = 200; if (![p.body.x, p.body.y, p.body.z, g.camPos.x, g.camPos.y, g.consist.speed].every(Number.isFinite)) { nan = true; break; } same = p.state === last && p.state !== 'foot' && p.state !== 'turret' ? same + 1 : 0; last = p.state; maxSame = Math.max(maxSame, same); }
    return { nan, maxSame, y: p.body.y };
  });
  expect(r.nan).toBe(false); expect(r.maxSame).toBeLessThan(60 * 4);
});

test('autopilot survives the opening waves with no NaN', async ({ page }) => {
  await open(page); await page.evaluate(bot);
  const r = await page.evaluate(() => { window.installBot(); window.__iv.start(); return window.__bot(100, { lever: true }); });
  expect(r.nan).toBe(false); expect(r.end.state).toBe('play'); expect(r.end.wave).toBeGreaterThanOrEqual(1);
});

test('guide: invitation, tour across screens, Esc, never again; help drawer', async ({ page }) => {
  await open(page, { seen: false });
  await expect(page.locator('#invite')).toBeVisible();
  await page.getByRole('button', { name: 'Show me' }).click();
  await expect(page.locator('#tour-card')).toBeVisible(); await expect(page.locator('#tour-n')).toHaveText('1 / 11');
  await page.keyboard.press('ArrowRight'); await page.evaluate(() => window.__iv.game.update(1 / 60));
  await expect(page.locator('#hud')).toBeVisible(); await expect(page.locator('#tour-h')).toContainText('clerestory');
  await page.keyboard.press('ArrowLeft'); await expect(page.locator('#title')).toBeVisible();
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Escape');
  await expect(page.locator('#tour')).toBeHidden(); await expect(page.locator('#title')).toBeVisible();
  await page.reload(); await page.waitForFunction(() => !!window.__iv); await expect(page.locator('#invite')).toBeHidden();
  await page.keyboard.press('?'); await expect(page.locator('#help')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.locator('#help')).toBeHidden();
});

test('pause, settings and inspector', async ({ page }) => {
  await open(page); await run(page);
  await page.evaluate(() => { window.__iv.press('pause'); window.__iv.advance(0.05); });
  await expect(page.locator('#pause')).toBeVisible();
  const t = await page.evaluate(() => { const g = window.__iv.game, d = g.distance; g.update(0.5); return g.distance - d; }); expect(t).toBe(0);
  await page.locator('#btn-pause-settings').click(); await page.locator('#set-calm').check(); await page.locator('#btn-set-close').click(); await page.locator('#btn-resume').click();
  await page.locator('#btn-inspector').click(); await expect(page.locator('#inspector')).toBeVisible();
  await page.locator('#in-speed').fill('220'); await page.getByLabel('Ember ashfall').check(); await page.getByRole('button', { name: 'Spawn war-train' }).click();
  const s = await page.evaluate(() => { window.__iv.advance(12, false); return { v: window.__iv.state().speed, w: window.__iv.game.world.weatherKey, n: window.__iv.game.enemies.convoys.length }; });
  expect(s.v).toBeGreaterThan(200); expect(s.w).toBe('ash'); expect(s.n).toBe(1);
});

test('no horizontal overflow on a phone, and it says what it needs', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 780 }); await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await expect(page.getByRole('button', { name: 'Raise steam' })).toBeInViewport();
});
