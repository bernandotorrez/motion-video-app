# Isometric 3D Realism Playbook (`GerakStudio.iso`)

Read this before building any `isometric-3d` (or `blueprint-3d`) scene. The goal: a viewer recognises every object **without its label**, and every movement obeys the physics of the real thing.

A scene fails QA if the hero object is a stand-in: a plain stacked cylinder for a rocket, a solid block for a lattice tower, a cube for a server, a flat triangle for a flame.

---

## 1. Reference first: write an anatomy sheet

Before writing code, put a comment block at the top of the scene script:

```js
/*
 * ANATOMY SHEET: <real object> (metres; 1 m = K world units)
 * Overall size + ratio: 110.6 m tall, Ø 10.1 m → 11:1
 * Parts bottom → top, with heights, radii, colours and materials from real photos
 * Signature identifiers (what makes it recognisable): roll-pattern paint, 5 engines, 4 fins, escape tower
 * Real numbers used on screen (mass, thrust, temperature, speed) and their source
 */
```

Rules:
- **Proportions within ±10 % of the real object.** Stylise detail and colour, never proportions.
- Model in **real metres**, then scale with `iso.xform({ s: K })` (K ≈ 4–6 world units per metre). One scale for the whole video keeps parts consistent between scenes.
- Include at least **2 signature identifiers** and **3 levels of detail** on the hero: silhouette (body, nose, bell), secondary (bands, fins, engines, legs, arms), tertiary (seams, ribs, tube texture, small pipes, decals).
- Numbers on screen must be real (look them up if unsure) and consistent with the narration.

Proportion cheat sheet (height : width unless noted):

| Object | Real size | Signature details |
|---|---|---|
| Saturn V | 110.6 m × Ø10.1 (11:1) | black/white roll quadrants, 5 F-1, 4 fins, escape tower |
| Falcon 9 | 70 m × Ø3.7 (19:1) | white, black interstage, 9 engines (octaweb), 4 grid fins, landing legs |
| Generic 2-stage launcher | 12–20:1 | dark interstage, wider payload fairing (ogive) |
| Rocket engine bell | length ≈ 1.5–3 × exit Ø | throat ≈ 25–35 % of exit Ø, tube-wall texture, turbopump on the side |
| Server rack 42U | 2.0 × 0.6 × 1.07 m | front grille, LED rows, cable bundles at back |
| Wind turbine | tower 80–120 m, rotor Ø ≈ tower height | 3 blades, nacelle box, tapering tower |
| Container ship | 400 × 60 m, hull 30 m | stacked 12 × 2.4 × 2.6 m containers, bridge at stern |
| Car | 4.5 × 1.8 × 1.45 m | wheel Ø 0.65 m, glasshouse ~ 40 % of height |
| Human | 1.75 m | use for scale next to machines |
| House | 8 × 10 × 6 m (roof 35°) | windows 1.2 m, door 2.1 m |

---

## 2. Build with real geometry (`iso.mesh()`)

Collect every part of an object in one mesh, then draw once: faces are back-face culled, depth sorted, and lit by the shared light rig, so fins, engines and bodies occlude each other correctly.

| Real shape | Builder |
|---|---|
| Anything round (rocket body, tank, bottle, tower, nozzle, wheel hub, cup) | `m.lathe(profile, { xf, mat, paint })` |
| Nose / fairing / bullet | `iso.profile.ogive(r, h, z0)` |
| Tank bulkhead, capsule, dome roof | `iso.profile.dome(r, h, z0, n, up)` |
| Rocket or jet nozzle | `iso.profile.bell(rThroat, rExit, h, z0)` |
| Cone, frustum, adapter | `iso.profile.cone(r0, r1, h, z0)` |
| Joining sections | `iso.profile.join(a, b, c)` |
| Blocky parts (pads, buildings, racks, arms) | `m.box({ x, y, z, w, d, h, mat, top, xf })` |
| Pipes, struts, cables with thickness | `m.tube(fromWorld, toWorld, r, mat)` |
| Fins, wings, solar panels, signs | `m.fins({...})`, `m.plate(localPts, mat, { xf })` |
| Lattice towers, cranes, pylons, bridges | `m.truss({ x, y, z, w, d, h, bays, mat, beam })` |
| Force / velocity / flow direction | `m.arrow(fromWorld, toWorld, { r, mat })` |
| Cutaway (see inside) | `lathe(..., { sweep: [a0, a1], doubleSided: true })` removes a wedge; `iso.mat('xray')` ghosts a shell |

Paint patterns follow the real object: `paint(phi, z, ring, seg) → material` lets you paint by azimuth and height (roll-pattern quadrants, stripes, radiator panels, alternating tube texture `seg % 2`).

Transforms: `iso.xform({ x, y, z, s, spin, tilt, tiltDir, pivot })` maps local metres to world units. `spin` = turntable, `tilt` + `tiltDir` = lean (gravity turn, tumbling stage, horizontal craft). Every part of one object shares the same `xf`, so the object moves as one rigid body. `xf.axis` gives its current up-axis (use it for exhaust direction).

> **Common API Pitfalls**:
> - `m.box()` defaults to min corner `(x, y, z)` (`x..x+w, y..y+d`); pass `center: true` to center `(x, y)` on the origin so boxes align seamlessly with `lathe`/`fins`!
> - `iso.xform({ pivot })` expects a **scalar local-z number in metres** (e.g. `pivot: 21`), never an `[x, y, z]` array.
> - `m.lathe(profile, { paint })` evaluates `paint` per profile ring — add intermediate `z` points (e.g. `[[0, 5], [8, 5], [20, 5], [22, 5], [42, 5]]`) for crisp horizontal bands or quadrants.
> - `starfield` and `speedLines` live on both `GerakStudio` and `GerakStudio.iso` (`iso.starfield`, `iso.speedLines`).

---

## 3. Materials and one light rig

- Call `iso.setLight({ dir, sky, ground, rim })` once per video. Never hand-pick 3 face colours per object: shading comes from the light, so every object in every scene agrees.
- Use material presets (`iso.mat('paintWhite' | 'paintBlack' | 'paintRed' | 'steel' | 'darkSteel' | 'aluminium' | 'engineBell' | 'copper' | 'gold' | 'concrete' | 'asphalt' | 'glass' | 'solarCell' | 'lox' | 'rp1' | 'hot' | 'xray', overrides)`). Real surfaces differ: paint is rough, metal is reflective, foil is shiny, concrete is matte.
- Self-lit things (flame cores, screens, LEDs, liquids under light) get `emissive`.
- Cavities (inside a nozzle, a room behind a wall) are darker automatically; pass `draw(ctx, cam, { innerLight: { color, strength } })` when something glows inside.

---

## 4. Grounding: nothing floats

- Objects on the ground: `mesh.shadow(ctx, cam, { ground })` (real cast shadow along the light) before `mesh.draw`, plus `iso.drawContactShadow` under feet/bases.
- Emissive things light their surroundings: `iso.drawGlow` on the ground under flames, lamps, lava, screens.
- Space or sky scenes: **no floor grid**. Use `G.starfield` (scrolls with the camera), an Earth limb, `G.speedLines` while climbing.
- Diagram / lab scenes may use a faded grid (`drawGrid({ cam, fade: true })`) with a contact shadow.

---

## 5. Physics-true motion

| Event | How it really moves | Engine helpers |
|---|---|---|
| Rocket lift-off | ignition → 1–2 s hold-down while clouds billow → **slow** constant acceleration (thrust/weight ≈ 1.2) | `motion.accel(t, t0, a)`, `drawSmoke`, `drawPlume` short while near the deck |
| Plume vs altitude | sea level: tight + Mach diamonds; high altitude/vacuum: wide soft bloom, no diamonds | `drawPlume({ expansion: 0 → 1 })` |
| Propellant colour | RP-1/LOX orange, LH2/LOX near-transparent blue, solid motors blinding white + heavy smoke | `kind: 'kerolox' \| 'hydrolox' \| 'solid' \| 'methalox'` |
| Stage separation | engine cutoff → brief coast → separation (retro puffs) → spent stage falls back and tumbles → next stage ignites 0.5–1 s later | `xform({ tilt: base + tumble, pivot })`, `motion.accel` |
| Orbit | constant speed along the path, velocity tangent to the orbit, engine off once stable | arrow along `xf.axis` |
| Falling / impact | gravity acceleration, then damped bounce | `motion.accel`, `motion.settle` |
| Wheels, gears, belts | rotation = distance / radius; meshing gears turn opposite ways at the tooth ratio | `motion.roll(distance, r)` |
| Fluids | flow from high to low pressure, along real pipes, correct direction | `drawFlow({ cam, dashed: false })` on the pipe ends |
| Machines idle vs running | idle = still; running = small vibration | `iso.camera({ shake })` only while running |

Never animate a real object in a way it cannot move (rockets do not ease-out-back off the pad, tanks do not bounce, buildings do not wobble).

---

## 6. Camera grammar

- Use `iso.cameraPath(t, keys)` or `iso.camera({ target, zoom })` per scene. Establish → push in → follow the hero. A camera that does not move for more than 2 s feels dead; use `drift: 2–3` at minimum.
- **Follow moving heroes**: set `target` from the hero's position (e.g. rocket height) blended in with `seg(...)`.
- `shake` only for ignition, impacts and heavy machinery; decay it.
- Scene transitions: small zoom-in (×0.92 → ×1) on the incoming scene plus the 0.45 s cross-dissolve. Render each scene into its own layer canvas and composite with the envelope alpha.
- Same model, same light, same scale across scenes (continuity). Build the hero once as a function, e.g. `buildRocket(m, xf, options)`, and reuse it.

---

## 7. Callouts stick to parts

Callout anchors come from `cam.project(...xf(localPoint))` **every frame**, so the dot rides on the part as it moves, spins or falls away. A point on the surface facing the viewer is `xf(r * 0.7071, r * 0.7071, z)`. Keep label rows away from the telemetry and caption zones (clamp the elbow y).

---

## 8. QA checklist for 3D scenes (add to Step 4)

- [ ] Would someone name the object correctly with the labels hidden?
- [ ] Proportions and signature details match the anatomy sheet?
- [ ] One light direction everywhere; shadows fall the same way in every scene?
- [ ] Nothing floating without a shadow or a reason (space, flight)?
- [ ] Motion matches the physics table (no cartoon easing on heavy machines)?
- [ ] Exhaust/flames start behind the nozzle lip, are soft-edged, and match the propellant?
- [ ] Every callout dot sits on the part it names, in every QA frame?
- [ ] Camera moves in every scene; follows the hero when it moves?

---

## 9. Skeleton

```js
const { iso, motion, seg, ease, lerp } = GerakStudio;
const K = 5;
iso.setLight({ dir: [0.3, 0.62, 0.95] });

function buildHero(m, xf) {
  m.lathe(iso.profile.join([[0, 5], [40, 5]], iso.profile.ogive(5, 12, 40)), { xf, mat: iso.mat('paintWhite'), segs: 64,
    paint: (phi, z) => (z < 6 && Math.floor(phi / (Math.PI / 2)) % 2 === 0 ? iso.mat('paintBlack') : null) });
  m.fins({ xf, r: 5, z0: 0, count: 4, rootChord: 7, tipChord: 3, span: 3.5 });
  m.lathe(iso.profile.bell(0.5, 1.8, 4.5, -4.5), { xf, mat: iso.mat('engineBell'), segs: 28, capTop: false });
}

function scene(ctx, t) {
  const lift = 10 + motion.accel(t, 3, 9);                       // metres
  const xf = iso.xform({ z: lift * K, s: K });
  const cam = iso.camera({ target: [0, 0, (lift + 20) * K], zoom: 1.4, t, drift: 3, shake: 5 * seg(t, 2, 0.3) });
  iso.drawGrid(ctx, { cam, cols: 12, rows: 12, tile: 40, fade: true });
  const m = iso.mesh();
  buildHero(m, xf);
  m.shadow(ctx, cam, { ground: 0 });
  iso.drawPlume(ctx, { cam, at: xf(0, 0, -4.2), dir: [0, 0, -1], r: 1.8 * K, length: 60 * K, t, throttle: seg(t, 2, 1) });
  m.draw(ctx, cam);
  iso.drawSmoke(ctx, { cam, at: [0, 0, 0], t, start: 2.2, spread: 50 * K, size: [4 * K, 18 * K], glow: '#FFAA55', glowStrength: 0.7 });
  const anchor = cam.project(...xf(5 * 0.7071, 5 * 0.7071, 20));  // callout dot on the body
}
```

Full reference implementation: a 5-scene Saturn V explainer (pad + umbilical tower + lift-off smoke, x-ray tank cutaway on a turntable, F-1 engine wedge cutaway with hot core, Newton III arrows + stage separation, orbit over Earth).
