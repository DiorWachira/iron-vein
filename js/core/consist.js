// Pure train state: integrity, couplings, thermal charges, shield, boiler and speed. No engine import.
export const CAR_DEFS = [
  { id: 'LOCO', len: 26, hp: 200 },
  { id: 'RAILGUN', len: 20, hp: 140 },
  { id: 'TESLA', len: 20, hp: 140 },
  { id: 'FLAK', len: 20, hp: 140 },
  { id: 'CARGO', len: 20, hp: 120 },
];
export const GAP = 2.6;
export const BOMB_SECONDS = 15;
export const OVERDRIVE_KMH = 62;
export const BRAKE_KMH = 72;

export function layout() {
  const total = CAR_DEFS.reduce((a, c) => a + c.len, 0) + GAP * (CAR_DEFS.length - 1);
  let z = -total / 2;
  return CAR_DEFS.map((d) => { const c = z + d.len / 2; z += d.len + GAP; return c; });
}

export class Consist {
  constructor() { this.reset(); }
  reset() {
    const z = layout();
    this.cars = CAR_DEFS.map((d, i) => ({ index: i, id: d.id, len: d.len, z: z[i], hp: d.hp, max: d.hp, attached: true, bombT: -1, hitT: 0, zOff: 0 }));
    this.shield = 100; this.shieldMax = 100; this.shieldDelay = 0;
    this.heat = 22; this.ventT = 0; this.overdrive = false;
    this.brakeT = 0; this.brakeCd = 0;
    this.speed = 120; this.baseSpeed = 140;
    this.refSpeed = 120; // what the pursuit believes our speed is
    this.arc = 40; // Tesla overcharge bank
    this.events = [];
  }
  get tail() { for (let i = this.cars.length - 1; i >= 0; i--) if (this.cars[i].attached) return i; return -1; }
  get attachedCount() { return this.cars.reduce((n, c) => n + (c.attached ? 1 : 0), 0); }
  get dead() { return this.cars[0].hp <= 0; }
  get redline() { return this.heat >= 80; }
  get fireRate() { return this.overdrive ? 1.35 : 1; }
  /** km/h the train is trying to reach. */
  get targetSpeed() {
    if (this.ventT > 0) return Math.min(105, this.baseSpeed);
    if (this.brakeT > 0) return BRAKE_KMH;
    const light = (this.cars.length - this.attachedCount) * 6;
    return Math.min(240, this.baseSpeed + light + (this.overdrive ? OVERDRIVE_KMH : 0));
  }
  emit(type, data) { this.events.push({ type, ...data }); }
  drain() { const e = this.events; this.events = []; return e; }

  damage(i, amount) {
    const car = this.cars[i];
    if (!car || !car.attached || amount <= 0 || !Number.isFinite(amount)) return 0;
    let left = amount;
    if (this.cars[2].attached && this.shield > 0) {
      const eaten = Math.min(this.shield, left * 0.75);
      this.shield -= eaten; left -= eaten;
      if (this.shield <= 0) this.emit('shieldDown', {});
    }
    this.shieldDelay = 4;
    car.hp = Math.max(0, car.hp - left);
    car.hitT = 0.35;
    if (car.hp <= 0) {
      if (i === 0) this.emit('locoLost', {});
      else { this.emit('carLost', { car: i }); this.detachFrom(i, 'destroyed'); }
    }
    return left;
  }
  repair(amount) { for (const c of this.cars) if (c.attached) c.hp = Math.min(c.max, c.hp + amount); }
  arm(i) {
    const c = this.cars[i];
    if (!c || i === 0 || !c.attached || c.bombT >= 0) return false;
    c.bombT = BOMB_SECONDS; this.emit('armed', { car: i }); return true;
  }
  disarm(i) { const c = this.cars[i]; if (!c || c.bombT < 0) return false; c.bombT = -1; this.emit('disarmed', { car: i }); return true; }
  /** Pull the lever between car i-1 and i. */
  decouple(i) { if (i < 1 || !this.cars[i] || !this.cars[i].attached) return false; this.detachFrom(i, 'lever'); return true; }
  detachFrom(i, cause) {
    const gone = [];
    for (let k = i; k < this.cars.length; k++) {
      const c = this.cars[k];
      if (c.attached) { c.attached = false; gone.push({ car: k, bombT: c.bombT }); c.bombT = -1; }
    }
    if (gone.length) this.emit('detached', { from: i, gone, cause });
  }
  setOverdrive(on) { if (on && this.ventT > 0) return false; if (this.overdrive !== on) { this.overdrive = on; this.emit('overdrive', { on }); } return true; }
  brake() {
    if (this.brakeCd > 0 || this.ventT > 0) return false;
    this.brakeT = 2.8; this.brakeCd = 9; this.heat = Math.min(99, this.heat + 12); this.setOverdrive(false);
    this.emit('brake', {}); return true;
  }
  strike() { if (this.cars[2].attached) { this.arc = Math.min(100, this.arc + 35); return true; } return false; }

  tick(dt) {
    this.brakeT = Math.max(0, this.brakeT - dt);
    this.brakeCd = Math.max(0, this.brakeCd - dt);
    if (this.ventT > 0) { this.ventT = Math.max(0, this.ventT - dt); this.heat = Math.max(18, this.heat - 16 * dt); }
    else if (this.overdrive) {
      this.heat += (7.5 + (this.heat > 80 ? 1.5 : 0)) * dt;
      if (this.heat >= 100) {
        this.heat = 100; this.ventT = 5; this.setOverdrive(false); this.emit('boilerBlow', {});
        this.damage(0, 26);
      }
    } else this.heat = Math.max(22, this.heat - 5 * dt);
    const t = this.targetSpeed, rate = this.brakeT > 0 ? 46 : this.ventT > 0 ? 24 : this.overdrive ? 20 : 9;
    this.speed += Math.max(-rate * dt, Math.min(rate * dt, t - this.speed));
    this.refSpeed += (this.speed - this.refSpeed) * (1 - Math.exp(-dt / 3.2));
    this.shieldDelay = Math.max(0, this.shieldDelay - dt);
    if (this.cars[2].attached) { if (this.shieldDelay <= 0) this.shield = Math.min(this.shieldMax, this.shield + 6 * dt); this.arc = Math.min(100, this.arc + 2.2 * dt); }
    else this.shield = 0;
    for (const c of this.cars) {
      c.hitT = Math.max(0, c.hitT - dt);
      if (c.attached && c.bombT >= 0) {
        c.bombT -= dt;
        if (c.bombT <= 0) {
          c.bombT = -1;
          this.emit('bombBlast', { car: c.index });
          const next = c.index - 1;
          c.hp = 0;
          this.detachFrom(c.index, 'bomb');
          if (this.cars[next].attached) this.damage(next, next === 0 ? 55 : 60);
        }
      }
    }
  }
  /** m/s the pursuit slides forward (+) or falls behind (-) relative to the train. */
  get slip() { return (this.refSpeed - this.speed) / 3.6; }
}
