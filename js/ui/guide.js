// "Lancet light": an opt-in tour whose veil is cut by a pointed-arch opening, with a leaded quarry hung from it on a chain.
const $ = (id) => document.getElementById(id);
const KEY = 'ironvein.guide.seen';
const seen = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };
const markSeen = () => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode: the invitation may return */ } };

const STEPS = [
  { screen: 'title', at: '#btn-start', h: 'Raise steam', p: 'This starts a run: eight waves to the terminus, six to ten minutes. The train waits while this guide is open.' },
  { screen: 'play', at: '#hud-train', h: 'The clerestory is your train', p: 'One window per carriage. Panes go dark as a carriage is hurt. Lose the locomotive and the run is over; lose any other and you only lose what it carried.' },
  { screen: 'play', at: '#reticle', h: 'Run, jump, dash, zip', p: 'WASD to run, Space to jump, Space again in the air for a magnetic dash. Shift zips you to the brass anchor you are facing. Ledges catch you, so run hard.' },
  { screen: 'play', at: '#hud-station', h: 'Three turrets, three jobs', p: 'Walk up to a gun and press E. Flak for swarms, railgun for armour, arc-lightning for anything close. Your aim carries over when you mount.' },
  { screen: 'play', at: '#reticle', h: 'Shoot the white ring', p: 'The ring is where the target will be when your shot arrives. Put the crosshair on it. When the diamond closes, you cannot miss by much.' },
  { screen: 'play', at: '#hud-train', h: 'Fifteen seconds', p: 'A pod that clamps on turns its window crimson and starts a countdown. Shoot the pod, hold E beside it to disarm, or cut the carriage loose.' },
  { screen: 'play', at: '#prompt', fallback: '#reticle', h: 'The coupling lever', p: 'A red-tipped lever stands at the rear of each carriage. Hold E there to drop everything behind it. It is a real loss, and sometimes the right call.' },
  { screen: 'play', at: '#hud-gauge', h: 'Overdrive and brake', p: 'R burns hot: faster train, faster guns, and pursuers fall behind. Past the ember arc the valves can blow. B brakes hard and throws pursuers ahead of you.' },
  { screen: 'play', at: '#hud-wave', h: 'Waves and distance', p: 'Clear the sky to end a wave. The crew patches every carriage before the next one.' },
  { screen: 'play', at: '#btn-inspector', h: 'Conductor’s Inspector', p: 'Change speed and weather, or call in a war-train or the boss. Tab opens it.' },
  { screen: 'any', at: '#btn-help', h: 'Come back any time', p: 'Press ? for the keys, the glossary and this tour again.' },
];

export class Guide {
  /** hooks: {screen(): 'title'|'play', enterDemo(), leaveDemo(), pause(bool)} */
  constructor(hooks) {
    this.h = hooks; this.active = false; this.i = 0; this.list = []; this.card = $('tour-card');
    $('btn-help').addEventListener('click', () => this.openHelp());
    $('help-x').addEventListener('click', () => $('help').close());
    $('help').addEventListener('close', () => { if (!this.active) this.h.pause(false); });
    $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').close(); });
    $('help-tour').addEventListener('click', () => { this.start(STEPS); });
    $('help-screen').addEventListener('click', () => { const s = this.h.screen(); this.start(STEPS.filter((x) => x.screen === s || x.screen === 'any')); });
    $('invite-yes').addEventListener('click', () => { this.hideInvite(); this.start(STEPS); });
    $('invite-no').addEventListener('click', () => this.hideInvite());
    $('tour-x').addEventListener('click', () => this.end());
    $('tour-next').addEventListener('click', () => this.go(1)); $('tour-back').addEventListener('click', () => this.go(-1));
    addEventListener('resize', () => this.active && this.place());
    addEventListener('keydown', (e) => {
      if (this.active) {
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.end(); } else if (e.key === 'ArrowRight') { e.preventDefault(); this.go(1); } else if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(-1); } else if (e.key === 'Tab') this.trap(e);
        return;
      }
      if (e.key === '?' && !(e.target.closest && e.target.closest('input,select,textarea')) && !$('help').open) { e.preventDefault(); this.openHelp(); }
    }, true);
  }
  invite() { if (!seen()) $('invite').hidden = false; }
  hideInvite() { $('invite').hidden = true; markSeen(); }
  openHelp() { if (!$('help').open) { this.h.pause(true); $('invite').hidden = true; $('help').showModal(); } }
  start(list) { if (!list.length) return; this.list = list; this.i = 0; this.active = true; $('invite').hidden = true; if ($('help').open) $('help').close(); this.back = document.activeElement; this.h.pause(true); $('tour').hidden = false; this.show(); }
  go(d) { const n = this.i + d; if (n < 0) return; if (n >= this.list.length) { this.end(); return; } this.i = n; this.show(); }
  end() { this.active = false; $('tour').hidden = true; markSeen(); this.h.leaveDemo(); this.h.pause(false); if (this.back && this.back.focus) this.back.focus(); }
  show() {
    const s = this.list[this.i]; if (s.screen === 'play') this.h.enterDemo(); else if (s.screen === 'title') this.h.leaveDemo();
    $('tour-h').textContent = s.h; $('tour-p').textContent = s.p; $('tour-n').textContent = `${this.i + 1} / ${this.list.length}`; $('tour-fill').style.transform = `scaleX(${(this.i + 1) / this.list.length})`;
    $('tour-back').disabled = this.i === 0; $('tour-next').textContent = this.i === this.list.length - 1 ? 'Finish' : 'Next'; $('tour-live').textContent = `Step ${this.i + 1} of ${this.list.length}: ${s.h}`;
    setTimeout(() => { if (this.active) { this.place(); this.card.focus({ preventScroll: true }); } }, 30); this.place();
  }
  target() { const s = this.list[this.i]; for (const q of [s.at, s.fallback]) { const t = q && document.querySelector(q); if (t) { const r = t.getBoundingClientRect(); if (r.width > 4 && r.height > 4) return r; } } return null; }
  place() {
    const W = innerWidth, H = innerHeight, r = this.target(), c = this.card, cw = c.offsetWidth, ch = c.offsetHeight, pad = 14;
    $('tour').querySelector('svg').setAttribute('viewBox', `0 0 ${W} ${H}`);
    if (!r) { $('tour-veil').setAttribute('d', `M0 0H${W}V${H}H0Z`); $('tour-frame').setAttribute('d', ''); $('tour-chain').setAttribute('d', ''); c.style.transform = `translate(${(W - cw) / 2}px,${(H - ch) / 2}px)`; return; }
    const x0 = Math.max(4, r.left - pad), x1 = Math.min(W - 4, r.right + pad), y1 = Math.min(H - 4, r.bottom + pad), w = x1 - x0, rise = Math.min(46, w * 0.22), y0 = Math.max(4, r.top - pad * 0.4 - rise), sp = Math.min(y1 - 10, Math.max(y0 + rise, r.top - pad * 0.4)), mx = (x0 + x1) / 2;
    const arch = `M${x0} ${y1}V${sp}Q${x0 + w * 0.08} ${y0 + rise * 0.3} ${mx} ${y0}Q${x1 - w * 0.08} ${y0 + rise * 0.3} ${x1} ${sp}V${y1}Z`;
    $('tour-veil').setAttribute('d', `M0 0H${W}V${H}H0Z${arch}`); $('tour-frame').setAttribute('d', arch);
    let cx, cy, gap = 34;
    if (W < 620) { cx = (W - cw) / 2; cy = r.top > H / 2 ? 64 : H - ch - 12; } else {
      const below = H - y1 - gap - ch, above = y0 - gap - ch, left = x0 - gap - cw, right = W - x1 - gap - cw;
      if (below > 8) { cy = y1 + gap; cx = mx - cw / 2; } else if (above > 8) { cy = y0 - gap - ch; cx = mx - cw / 2; } else if (right > 8) { cx = x1 + gap; cy = (y0 + y1 - ch) / 2; } else if (left > 8) { cx = x0 - gap - cw; cy = (y0 + y1 - ch) / 2; } else { cx = W - cw - 16; cy = H - ch - 16; }
      cx = Math.max(12, Math.min(W - cw - 12, cx)); cy = Math.max(12, Math.min(H - ch - 12, cy));
    }
    c.style.transform = `translate(${cx.toFixed(0)}px,${cy.toFixed(0)}px)`;
    // Chain from the nearest edge of the arch to the nearest edge of the card.
    const ax = Math.max(x0, Math.min(x1, cx + cw / 2)), bx = Math.max(cx, Math.min(cx + cw, ax)), fromBelow = cy >= y1, fromAbove = cy + ch <= y0;
    if (fromBelow || fromAbove) { const ya = fromBelow ? y1 : y0, yb = fromBelow ? cy : cy + ch; $('tour-chain').setAttribute('d', `M${ax} ${ya}L${bx} ${yb}`); } else { const ya = Math.max(y0 + 10, Math.min(y1 - 10, cy + ch / 2)), sx = cx > x1 ? x1 : x0, ex = cx > x1 ? cx : cx + cw; $('tour-chain').setAttribute('d', `M${sx} ${ya}L${ex} ${Math.max(cy + 8, Math.min(cy + ch - 8, ya))}`); }
  }
  trap(e) {
    const f = [...this.card.querySelectorAll('button:not(:disabled)')], a = document.activeElement; if (!f.length) return; e.preventDefault();
    let i = f.indexOf(a) + (e.shiftKey ? -1 : 1); if (i < 0) i = f.length - 1; if (i >= f.length) i = 0; f[i].focus();
  }
}
