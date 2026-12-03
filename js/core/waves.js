// Wave content is data. Times are seconds from wave start.
// kinds: drone, gunship, pod, rival, boss
export const WAVES = [
  { name: 'vespers', hint: 'Interceptor drones. The flak car shreds swarms.', spawns: [[1, 'drone', 4], [14, 'drone', 4], [28, 'drone', 5], [42, 'drone', 5]] },
  { name: 'stowaways', hint: 'A saboteur pod will clamp to a rear car. Shoot it off, disarm it, or cut the car loose.', spawns: [[1, 'drone', 5], [8, 'pod', 1], [20, 'drone', 6], [32, 'pod', 1], [40, 'drone', 6]] },
  { name: 'the parallel line', hint: 'Rival war-train on the next viaduct. The railgun goes straight through it.', spawns: [[1, 'rival', 1, { side: 1, cars: 4 }], [10, 'drone', 5], [26, 'drone', 5], [34, 'rival', 1, { side: -1, cars: 3 }], [44, 'pod', 1]] },
  { name: 'lauds of lead', hint: 'Boarders under a drone screen. Arc-lightning reaches what flak overshoots.', spawns: [[1, 'drone', 7], [6, 'pod', 1], [18, 'drone', 6], [24, 'pod', 1], [38, 'drone', 7], [42, 'pod', 1]] },
  { name: 'heavy wings', hint: 'Gunships launch homing missiles. Shoot the missiles, or brake and let them overshoot.', spawns: [[1, 'gunship', 2], [12, 'drone', 6], [26, 'gunship', 2], [34, 'drone', 6], [46, 'gunship', 1]] },
  { name: 'crossfire', hint: 'War-trains on both viaducts.', spawns: [[1, 'rival', 1, { side: 1, cars: 4 }], [9, 'rival', 1, { side: -1, cars: 4 }], [20, 'drone', 6], [28, 'pod', 2], [40, 'gunship', 1], [48, 'drone', 6]] },
  { name: 'dies irae', hint: 'Everything that flies. Keep the boiler under the red line.', spawns: [[1, 'drone', 8], [10, 'gunship', 2], [16, 'pod', 2], [28, 'drone', 8], [38, 'gunship', 2], [44, 'rival', 1, { side: 1, cars: 3 }], [54, 'drone', 8], [58, 'pod', 1]] },
  { name: 'the dreadnought', hint: 'Break its guns with the railgun. Brake when the siege lance locks.', boss: true, spawns: [[2, 'boss', 1], [22, 'drone', 5], [48, 'drone', 5], [74, 'drone', 5]] },
];
/** Endless waves after the boss, deterministic from n. */
export function endlessWave(n) {
  const k = n - WAVES.length;
  const spawns = [[1, 'drone', 7 + Math.min(6, k)], [7, 'pod', 1 + (k > 2 ? 1 : 0)], [13, 'gunship', 1 + Math.min(3, k >> 1)], [20, 'rival', 1, { side: k % 2 ? 1 : -1, cars: 4 }], [28, 'drone', 7]];
  if (k % 4 === 0) spawns.push([6, 'boss', 1]);
  return { name: 'the long night', hint: 'No terminus now. Only distance.', boss: k % 4 === 0, spawns };
}
export const waveAt = (n) => WAVES[n] || endlessWave(n);

export class WaveDirector {
  constructor() { this.reset(); }
  reset() { this.n = -1; this.t = 0; this.queue = []; this.active = false; this.rest = 0; this.def = null; }
  begin(n) { this.n = n; this.def = waveAt(n); this.t = 0; this.queue = this.def.spawns.slice().sort((a, b) => a[0] - b[0]); this.active = true; return this.def; }
  /** Returns spawns due this tick. `alive` is the hostile count; a thin sky pulls the next group forward. */
  tick(dt, alive) {
    if (!this.active) return [];
    this.t += dt;
    if (alive === 0 && this.queue.length && this.t > 4) this.t += dt * 2; // a clear sky pulls the next group forward
    const due = [];
    while (this.queue.length && this.queue[0][0] <= this.t) due.push(this.queue.shift());
    return due;
  }
  cleared(alive) { return this.active && this.queue.length === 0 && alive === 0; }
}
