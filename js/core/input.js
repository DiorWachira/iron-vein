// Keyboard + mouse with edge queues. Pointer lock is requested by the game; unlocked play falls back to raw movement.
const MAP = { KeyW: 'fwd', ArrowUp: 'fwd', KeyS: 'back', ArrowDown: 'back', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', Space: 'jump', KeyE: 'use', ShiftLeft: 'zip', ShiftRight: 'zip', KeyR: 'overdrive', KeyB: 'brake', KeyP: 'pause', Escape: 'pause', Tab: 'inspector', KeyH: 'hud' };

export class Input {
  constructor(el) {
    this.el = el; this.down = new Set(); this.edges = new Set(); this.dx = 0; this.dy = 0; this.fire = false; this.alt = false; this.fireEdge = false; this.altEdge = false; this.altUp = false;
    this.enabled = false; this.noLock = /[?&]nolock/.test(location.search); this.onLockLost = null;
    addEventListener('keydown', (e) => {
      if (e.target.closest && e.target.closest('input,select,textarea')) return;
      const a = MAP[e.code]; if (!a) return;
      if (!this.enabled) return;
      if (a !== 'pause') e.preventDefault();
      if (!e.repeat) { this.down.add(a); this.edges.add(a); }
    });
    addEventListener('keyup', (e) => { const a = MAP[e.code]; if (a) this.down.delete(a); });
    addEventListener('blur', () => this.clear());
    addEventListener('mousemove', (e) => { if (!this.enabled || !(this.locked || this.noLock)) return; this.dx += clampMove(e.movementX); this.dy += clampMove(e.movementY); });
    el.addEventListener('mousedown', (e) => {
      if (!this.enabled) return;
      if (!this.locked && !this.noLock) { this.lock(); return; }
      if (e.button === 0) { this.fire = true; this.fireEdge = true; } if (e.button === 2) { this.alt = true; this.altEdge = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; if (e.button === 2) { if (this.alt) this.altUp = true; this.alt = false; } });
    addEventListener('contextmenu', (e) => { if (this.enabled || e.target === el) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => { if (!this.locked && this.enabled && !this.noLock && this.hadLock) { this.hadLock = false; if (this.onLockLost) this.onLockLost(); } if (this.locked) this.hadLock = true; });
  }
  get locked() { return document.pointerLockElement === this.el; }
  lock() { if (this.noLock || this.locked) return; try { const p = this.el.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch { /* unsupported: raw movement still works */ } }
  unlock() { this.hadLock = false; if (this.locked) document.exitPointerLock(); }
  clear() { this.down.clear(); this.edges.clear(); this.fire = this.alt = this.fireEdge = this.altEdge = this.altUp = false; this.dx = this.dy = 0; }
  axis(p, n) { return (this.down.has(p) ? 1 : 0) - (this.down.has(n) ? 1 : 0); }
  took(a) { return this.edges.delete(a); }
  endStep() { this.edges.clear(); this.fireEdge = this.altEdge = this.altUp = false; }
}
const clampMove = (v) => (Math.abs(v) > 400 ? 0 : v);
