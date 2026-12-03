# Design record: IRON-VEIN: GOTHIC EXPRESS

## Design critique & masterwork upgrades

### Four flaws in the pitch
1. **Precision drift and spongy ballistics.** At 220 km/h a world-space train is 18 km from the origin after five minutes.
   Float32 vertices shimmer, Verlet cloth jitters, and every shot has to fight the platform's own velocity.
2. **Camera whiplash.** Sprint camera → turret camera is usually a cut or a 90° swing, so the player loses the drone they ran to shoot.
   A rolling viaduct makes it worse if the horizon rolls with the train.
3. **Storm clutter.** Rain, smoke, sparks and tracers are all bright, thin and fast, the same signature as targets and the lead pip.
4. **One-note turret pacing.** If every wave is "stand in a turret and hold the trigger", the carriages, the coupling levers and
   the roof are decoration.

### Four upgrades, all adopted in the code
1. **Stationary train frame on a closed-form, looping track** (`js/core/track.js`). Curvature is a sum of sines whose periods divide a
   28.8 km loop, so heading and lateral offset have exact antiderivatives: no integration, no drift, ever. The player is simulated in
   straight *consist space* and mapped through the car matrices, so a banked 220 km/h curve cannot make a jump unfair.
2. **Aim-continuity camera + magnetic grapple zip-lines.** The look direction is one state shared by foot and turret: mounting slides the
   eye along a 0.45 s arc while the crosshair stays on the same bearing, and the horizon takes only 35 % of the train's roll.
   `Shift` zips between magnetised anchor posts on every carriage; `Space` in the air is a homing magnetic dash.
3. **Boiler Overdrive / Emergency Brake.** Overdrive (`R`) buys 220 km/h and ×1.35 rate of fire, and the pursuit falls behind, but it cooks the boiler;
   over the red line the safety valves blow, hurt the locomotive and kill your speed. Emergency Brake (`B`) makes everything in pursuit
   overshoot into your guns, dodges the Dreadnought's siege lance, and costs heat. Cutting a carriage loose lightens the train: faster, cooler, and one turret poorer.
4. **Storm as a system, and a three-phase Dreadnought.** Lightning silhouettes every enemy and *marks* it for three seconds;
   in a Tempest the Tesla car is a lightning rod that banks strikes as free overcharge. Lead pips own one colour no other object may use.
   The wave director mixes swarm / boarders / convoy / gunship problems that each want a different turret, and ends on a boss: broadside guns
   (railgun) → conductor spires (Tesla) → the dreadnought releases the armoured zeppelin *Ascension* (flak).

## Concept: "Clerestory"
- **Structural analogue:** a gothic clerestory. The train's health is a row of leaded lancet windows lit from behind by the firebox; damage knocks panes out.
- **Emotional place:** a cathedral hurled through a thunderhead. Shelter, height, dread, speed.
- **Generic default avoided:** a sci-fi HUD of thin cyan brackets, hex panels and glowing health bars in a Google display font.

| Colour | In the world | Only meaning |
|---|---|---|
| Brass `#d2a14b` | gauge bezels, boiler bands | yours: train, player, controls |
| Ember `#ff7a2f` | firebox, chimney sparks | heat and boiler pressure |
| Crimson `#e0203c` | thermal charges, enemy optics, coat lining | threat |
| Cobalt `#5aa2ff` | Tesla coils, cobalt glass | electric charge and shield |
| Lunar white `#eafff6` | the "lunar" railway signal lamp | where to aim |
| Petrol slate `#0d1720` | thunderhead, wet iron | ground |

**Type.** One family: a DIN 1451 railway stack (Bahnschrift → DIN Alternate → Roboto Condensed → Arial Narrow), because the face began as the Prussian
state railways' 1905 lettering for rolling stock. The display face is drawn in code (`js/ui/textura.js`): a textura quadrata built from minims and diamonds,
the same picket-fence rhythm as the viaduct's lancets. No font files.

**References → elements**
- [DIN 1451 / Prussian railway lettering](https://en.wikipedia.org/wiki/DIN_1451) → all HUD text.
- [Textura](https://en.wikipedia.org/wiki/Textura) and [Lancaster palaeography: textura aspect](https://lancaster.ac.uk/users/yorkdoom/palweb/week13/palwk13c.htm) → the procedural wordmark and wave banners.
- [Victorian Web: St Pancras train-shed tracery](https://victorianweb.org/art/architecture/pancras/15b.html) → catenary gantries and iron tracery frames.
- [Viollet-le-Duc, exposed iron frames](https://artsandculture.google.com/asset/0QF3jItlQNq9gg) → iron ribs and flying buttresses over the boiler.
- [Keeping the character in the same screen space across camera changes (Meta, *Chronos*)](https://developers.meta.com/vr/blog/third-person-adventuring-in-chronos/) → aim-continuity mount.
- Railway signal aspects (lunar white, red, amber) → the semantic palette.

**Ledger check.** Left behind: brass 3D compass/lantern HUD (Black Horizon), heraldic tinctures, lozenge reticle and pennons (Iron Oath),
seven-segment/LED panels (Bench), split-flaps and tickets (Resolve). Brass and crimson are mandated by the brief; here brass is a colour of ownership, not hardware chrome.

**Guide.** "Lancet light": the veil is cut by a pointed-arch opening over the target, the callout is a leaded quarry hung from it on a chain.

## Risks
| Risk | Mitigation |
|---|---|
| Frame rate with a long viaduct | instancing, GPU closed-form particles, fixed light pool, adaptive resolution |
| Cheap deaths in gaps | magnetic ledge assist, edge clamp, tether recovery; unit-tested |
| Physics vs. decoupled cars | colliders belong to cars; detaching moves or removes them |
| CDN failure | themed fault screen with retry |
