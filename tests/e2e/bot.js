// Page-side autopilot used by the e2e suite and balance soaks. Installs window.__bot(seconds, opts) -> report.
export function installBot() {
  const iv = window.__iv, g = iv.game;
  const want = { drone: 'FLAK', gunship: 'FLAK', missile: 'FLAK', bomb: 'FLAK', pod: 'FLAK', rivalGun: 'RAILGUN', rivalHull: 'RAILGUN', bossGun: 'RAILGUN', bossSpire: 'TESLA', cell: 'FLAK' };
  const prio = { pod: 6, bossSpire: 5, bossGun: 4, cell: 4, gunship: 3.5, rivalGun: 3, rivalHull: 2.8, missile: 4.5, bomb: 3, drone: 2 };
  let swap = 0, nx = 0, ny = 0, nt = 0;
  const bad = () => { const b = g.player.body; return ![b.x, b.y, b.z, b.vx, b.vy, b.vz, g.consist.speed, g.consist.heat, g.camPos.x, g.camPos.y, g.camPos.z].every(Number.isFinite) || g.enemies.contacts.some((c) => ![c.p.x, c.p.y, c.p.z, c.v.x, c.hp].every(Number.isFinite)); };
  window.__bot = (seconds, o = {}) => {
    const err = o.err ?? 0.012, dt = 1 / 60, rep = { nan: false, log: [], t: 0 };
    for (let i = 0; i < seconds * 60; i++) {
      if (g.state !== 'play') break;
      const p = g.player, live = g.enemies.contacts.filter((c) => !c.dead && !c.noAim);
      swap -= dt; nt -= dt; if (nt <= 0) { nt = 0.35; nx = (Math.random() - 0.5) * 2 * err; ny = (Math.random() - 0.5) * 2 * err; }
      live.sort((a, b) => prio[b.kind] - prio[a.kind] || a.p.length() - b.p.length());
      const clamped = live.find((c) => c.kind === 'pod' && c.state === 'clamped');
      const pick = live.find((c) => c.p.length() < 260) || live[0];
      if (o.lever && clamped) { const i2 = clamped.car.i; if (g.consist.cars[i2].bombT < 4) g.consist.decouple(i2); }
      if (p.state === 'foot' && swap <= 0 && pick) { const t = g.turrets.find((k) => k.id === want[pick.kind] && k.alive) || g.turrets.find((k) => k.alive); if (t) p.mount(t); swap = 2.5; }
      else if (p.state === 'turret' && pick && swap <= 0) { const id = want[pick.kind]; if (p.turret.id !== id && g.turrets.some((k) => k.id === id && k.alive)) { p.dismount(); swap = 2.2; } }
      iv.fire(false); g.input.alt = false;
      if (p.turret && pick) {
        const t = p.turret, o3 = g.camPos.clone(); t.pivot(o3);
        const r = pick.p.clone().sub(o3), L = r.length(), tt = L / t.stats.speed, aim = pick.p.clone().addScaledVector(pick.v, tt); aim.y += 0.5 * t.stats.drop * tt * tt;
        const d = aim.sub(g.camPos); iv.look(Math.atan2(-d.x, -d.z) + nx, Math.atan2(d.y, Math.hypot(d.x, d.z)) + ny);
        if (t.id === 'RAILGUN') { g.input.alt = t.charge < 1; if (t.charge > 0.55) iv.fire(true); } else if (L < (t.id === 'TESLA' ? 105 : 280) && !t.locked) { g.input.fire = true; }
        if (t.id === 'TESLA' && g.consist.arc > 70 && live.filter((c) => c.p.distanceTo(o3) < 90).length >= 3) g.input.altEdge = true;
      }
      const b = g.enemies.boss; if (b && b.lance && b.lance.t < 1.4 && !o.noBrake) g.consist.brake();
      g.update(dt); rep.t += dt;
      if (bad()) { rep.nan = true; break; }
      if (i % 60 === 0 && g.waves.n !== rep.lastWave) { rep.lastWave = g.waves.n; rep.log.push({ t: Math.round(rep.t), wave: g.waves.n, hp: g.consist.cars.map((c) => (c.attached ? Math.round(c.hp) : 'x')).join(' '), kills: g.kills }); }
    }
    iv.fire(false); g.input.alt = false;
    rep.end = { state: g.state, wave: g.waves.n, alive: g.enemies.alive, hp: g.consist.cars.map((c) => (c.attached ? Math.round(c.hp) : 'x')).join(' '), kills: g.kills, score: g.score, boss: g.enemies.boss ? g.enemies.boss.phase : 0, km: +(g.distance / 1000).toFixed(1), kinds: g.enemies.contacts.map((c) => c.kind).join(',') };
    return rep;
  };
}
