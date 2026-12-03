# IRON-VEIN: GOTHIC EXPRESS

A complete, zero-build, zero-asset 3D train-defense game in Three.js r187. You run the roofs of an armoured steam-electric locomotive at 140–220 km/h across a storm-swept viaduct, man three turrets, cut sabotaged carriages loose, and take the train to the terminus.

**Play it: <https://diorwachira.github.io/iron-vein/>** (desktop, keyboard and mouse)

![Title](docs/screens/title.jpg)

| | |
|---|---|
| ![Flak and lead pips](docs/screens/flak.jpg) | ![Coupling lever](docs/screens/lever.jpg) |
| ![Arc-lightning against the spires](docs/screens/spires.jpg) | ![The zeppelin Ascension](docs/screens/zeppelin.jpg) |

## Lore

The Iron-Vein is the last line between the foundry-cathedrals of the high canyon. It runs on coal, plasma and lightning. The Order that built the viaduct has split, and the other half wants the line dead: drones from the clerestories, saboteurs in clamp-pods, war-trains on the parallel spans, and behind them the Dreadnought with the airship *Ascension* chained to its spine. Five carriages leave. Get as many home as you can.

## Run it

```powershell
npx --yes http-server -p 5187 -c-1 .
```

Open <http://localhost:5187>. Any static server works; opening `index.html` from disk does not, because ES modules need HTTP. Three.js comes from `https://esm.sh/three@0.187.0`, so the first load needs a connection. If it fails, the page says so and offers a retry.

Needs WebGL 2, a keyboard and a mouse. Phones get the title scene and a note.

## Controls

| Input | On foot | In a turret |
|---|---|---|
| `W A S D` | Run | – |
| Mouse | Look | Aim (the bearing carries over when you mount) |
| Left click | Magneto carbine | Fire |
| Right click | – | Flak: tighter cone. Railgun: zoom and overcharge. Arc-lightning: nova, 50 charge |
| `Space` | Jump; in the air, magnetic dash | Leave |
| `Shift` | Zip-line to the anchor you face | – |
| `E` | Man a turret; hold to disarm or pull a coupling lever | Leave |
| `R` / `B` | Boiler overdrive / emergency brake | Same |
| `P` `Esc` / `Tab` / `?` / `H` | Pause / Inspector / guide / hide HUD | Same |

## Turrets

| Turret | Carriage | Speed | Best at |
|---|---|---|---|
| Twin Rotary Flak | FLAK | 300 m/s, drops, proximity fuse | Drones, missiles, bombs, gas cells |
| Tesla Railgun | RAILGUN | 900 m/s, pierces | Hulls and guns; hold right-click for up to 3× damage |
| Arc-Lightning | TESLA | 600 m/s channel, 105 m, chains to 4 | Anything close, boss spires (1.7×; everything else does 0.35×) |

The white ring is a true 3D intercept, `target + velocity × time of flight`, with drop compensated and solved in the train's frame. When the diamond closes, you are within 1.5° and get a gentle pull onto it. Drones jink, so a lead is a bet and not a certainty.

## Locomotive

- **Overdrive** adds 62 km/h and ×1.35 rate of fire, and pursuers slide back. Pressure climbs; at 100% the safety valves blow, the locomotive takes damage and you slow down.
- **Emergency brake** drops you to 72 km/h. Pursuers overshoot into your guns, and a locked siege lance misses. It costs heat and has a nine-second cooldown.
- **Carriages:** lose TESLA and the train shield goes with it; lose a gun car and you lose the gun. Each lost carriage makes the train 6 km/h faster. Lose the locomotive and the run ends.
- **Pods** clamp to one of the last two carriages and arm a 15-second charge. Shoot the pod, hold `E` beside it, or pull the lever in front of it.
- **Lightning** marks every enemy for three seconds. In a tempest it can ground on the Tesla car for +35 charge.

## Design critique and upgrades (summary)

| Flaw in the pitch | Upgrade in the code |
|---|---|
| Float drift and spongy ballistics at speed | Stationary train frame over a closed-form, looping track: `js/core/track.js` |
| Camera whiplash between sprint and gun | One shared aim state, a 0.45 s eye arc, 35% roll; grapple zip-lines and a homing dash |
| Storm clutter hides targets and shots | Lightning as a tactical reveal and a resource; lead pips own a colour nothing else uses |
| Repetitive turret waves | Overdrive / brake lever, mixed wave director, three-phase Dreadnought and zeppelin |

The full critique, concept ("Clerestory"), palette, type and references are in [docs/DESIGN.md](docs/DESIGN.md).

## Architecture

```
index.html, css/styles.css
js/main.js                       state machine, 120 Hz fixed step, hit-stop, cameras, inspector
js/world/viaductStreamer.js      streamed spans, rails, gantries, megastructures, ridges, sky, rain, lightning
js/entities/ironVeinTrain.js     carriages, running gear, suspension, couplings, derailment
js/entities/playerAndTurrets.js  operative, Verlet coat, dash / zip / mantle, turrets, gunnery
js/entities/enemiesAndConvoys.js drones, gunships, pods, war-trains, Dreadnought, zeppelin
js/combat/ballisticsAndFX.js     projectiles, GPU particles, arcs, light pool, 3D markers, shake
js/audio/locomotiveAudio.js      Web Audio synthesis
js/core/  track, ballistics, consist, roofPhysics, waves (pure, unit-tested); forge, post, input
js/ui/    hud, guide, textura (a blackletter drawn in code)
```

The brief named ten files. The `js/core` and `js/ui` modules are additions, so the maths can be tested in Node without a browser.

## Conductor's Inspector

Top right, or `Tab`: train speed 100–240 km/h, weather, spawn drones / pod / war-train / boss, next boss phase, call lightning, mute, and live frame stats.

## Test

```powershell
npm install
```
```powershell
npm test
```
```powershell
npx playwright test
```

19 unit tests cover the track, intercepts, consist, roof physics and waves. 13 browser tests cover the run, a full-length roof run in both directions, all three lead solutions, pods, levers, the boss, the guide, pause and the inspector. The suite fails on any console error.

## Deploy to GitHub Pages

1. Push this folder to a repository.
2. Settings → Pages → Build and deployment → **Deploy from a branch** → `main` / `(root)`.
3. Open `https://<user>.github.io/<repo>/`. There is no build step; all paths are relative and `.nojekyll` is included.

## Performance

Measured at 1440×900 on an integrated AMD Radeon (0x15E7), with nothing else using the GPU: 60 fps on the title, on foot, and in a stress battle (12 drones, a war-train and the Dreadnought in a tempest); p99 frame 18–21 ms. Automatic detail got there by scaling resolution to 0.85 on foot and 0.55 in the battle. Around 240 draws and 440k triangles.

## Known limits

- Keyboard and mouse only: no touch or gamepad controls.
- Balance was tuned with an autopilot at several aim-error levels, not with human playtesters.
- Needs the CDN on first load; there is no offline bundle.
- The coat does not collide with the carriages.
