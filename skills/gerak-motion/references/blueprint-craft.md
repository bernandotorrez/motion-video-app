# Blueprint & Technical Cutaway Craft Playbook (`blueprint-3d`)

Read this before building any `blueprint-3d` video. The goal: precision engineering clarity matching *Cara Kerja Mesin Jet* and *Cara Kerja Mobil Listrik* — an interactive CAD/HUD cutaway with live energy/fluid/signal flow, never a static labeled diagram.

> **3D Cutaway Rule**: Whenever the subject needs true 3D depth (rocket engine bell, turbine shaft, cutaway building/server), pair this playbook with `references/iso-realism.md` (`GerakStudio.iso.mesh()`, `iso.setLight()`, `iso.mat()`).

---

## 1. Technical Anatomy Sheet First

Before writing code, document the real machine/system in a top comment block:

```js
/*
 * TECHNICAL ANATOMY SHEET: <machine / system>
 * Stage Breadcrumb: <SYSTEM> > <SUBSYSTEM>
 * Components in physical signal/flow order (left->right or bottom->top):
 *   1. <Input / Intake> (real spec, e.g., 16 titanium blades, 400V DC battery pack)
 *   2. <Core Converter> (e.g., 12-stage axial compressor / 3-phase IGBT inverter)
 *   3. <Output / Exhaust> (e.g., 1,700°C combustion -> 2,600 m/s exhaust / regenerative braking)
 * Real telemetry metrics (tabular-nums): Pressure (1.0x -> 40x), Temp (22°C -> 1,700°C), RPM (1,200 -> 14,500)
 * Lower Schematic Sub-Panel: FIG.0X // <what changes visually per scene>
 */
```

---

## 2. Dual-Zone Vertical Layout Grammar (9:16)

Structure the `1080×1920` frame into 4 intentional zones so nothing ever collides:
1. **Top Telemetry Header (`top: 56px..240px`)**:
   - Breadcrumb (`MESIN JET > HISAP & TEKAN`) + Stage indicator (`02 / 07`) + big tabular zoom/RPM counter (`×16 ZOOM`).
   - Optional mini circular context inset (`POSISI DI SAYAP` / `LOKASI DI RANGKA`) in top-right corner!
   - Crisp `Space Grotesk` headline (`INVERTER` in amber pill + `DC KE AC`).
2. **Upper Hero Cutaway Zone (`y: 340..980`)**:
   - Detailed exploded or cutaway machine drawn on crisp `gfx.drawBlueprintGrid(ctx, { ticks: true })`.
   - Cold/input side in **tech cyan `#5CE1E6`**, conversion/electric core in **amber `#FCD966`**, combustion/high-energy output in **orange `#FF8C42`**.
   - Live animated flows (`gfx.drawParticleStream`, `iso.drawFlow`, spinning rotor blades via `motion.roll`).
   - 45° elbow callout pins via `gfx.drawCalloutPin(...)` pointing directly to active parts.
3. **Lower Schematic / Telemetry Sub-Panel (`y: 1020..1440`)**:
   - Framed HUD card (`FIG.03 // POWER INVERTER` or `02 / 04 · KOMPRESI UDARA`) with corner bracket accents!
   - Contains **live schematic proof**: `gfx.drawWaveform(...)` (3-phase AC sine waves), energy block diagram (`BATERAI -> INVERTER -> MOTOR`), or 3-column `tabular-nums` live metric counters (`TEKANAN`, `SUHU INTI`, `PUTARAN POROS`).
4. **Bottom Caption + Stage Bar (`bottom: 13%` + `bottom: 48px`)**:
   - `#gerak-captions` centered above a thin segmented stage progress bar (`[===] [===] [   ] [   ]`).

---

## 3. Built-In Blueprint Helpers (`GerakStudio.gfx` & `motion`)

- **`gfx.drawBlueprintGrid(ctx, { step: 48, major: 4, ticks: true })`**: renders minor/major CAD grid + border ruler ticks.
- **`gfx.drawParticleStream(ctx, { from, to, t, count: 22, speed: 0.75, colorStart: '#5CE1E6', colorEnd: '#FF8C42' })`**: renders deterministic cold-to-hot airflow or DC-to-AC electron streaks.
- **`gfx.drawWaveform(ctx, { x, y, w, h, t, phases: 3, freq: 3.5, colors: ['#5CE1E6', '#FCD966', '#86EFAC'], progress })`**: renders glowing multi-phase oscilloscope waveforms inside `FIG.0X` cards!
- **`gfx.drawCalloutPin(ctx, { x, y, label, sublabel, side, progress, accent })`**: renders anchored 45° elbow leader lines with dark translucent backdrop.
- **`motion.roll(dist, r)`**: drives continuous shaft/fan/wheel rotation (`rpm` synced cleanly to telemetry counter).

---

## 4. Skeleton

```js
const { gfx, motion, seg, lerp } = GerakStudio;

function onFrame(t) {
  ctx.fillStyle = '#0D1F29';
  ctx.fillRect(0, 0, 1080, 1920);
  gfx.drawBlueprintGrid(ctx, { step: 48, major: 4, ticks: true });

  // Airflow or energy stream from intake to exhaust
  gfx.drawParticleStream(ctx, {
    from: [180, 660], to: [900, 660], t, count: 24, speed: 0.85,
    spread: 64, colorStart: '#5CE1E6', colorEnd: '#FF8C42',
  });

  // Synchronized rotor spin & live schematic waveform
  const rpm = lerp(1200, 9600, seg(t, 2.0, 4.0));
  fanEl.setAttribute('transform', `rotate(${((t * rpm * 0.08) % 360).toFixed(1)} 0 0)`);

  gfx.drawWaveform(ctx, {
    x: 110, y: 1180, w: 860, h: 120, t, phases: 3, freq: 4,
    progress: seg(t, 1.0, 0.8),
  });

  gfx.drawCalloutPin(ctx, {
    x: 450, y: 610, label: 'KOMPRESOR 12 TINGKAT', sublabel: 'TEKANAN NAIK 40X',
    side: 'right', progress: seg(t, 0.8, 0.7), accent: '#5CE1E6',
  });
}
```

---

## 5. Anti-Patterns (Fail QA Immediately)
- Drawing generic rectangles labeled "CPU" or "MOTOR" without internal structural detail (blades, coils, cells, nozzles).
- Static arrows instead of moving particle streams, waveforms, or rotating shafts.
- Mixing handwritten `Kalam` fonts into a technical blueprint (STRICTLY `'Space Grotesk'` + `'JetBrains Mono'`).
- Letting the `FIG.0X` card collide with `#gerak-captions` (`bottom: 13%`). Keep cards above `y = 1440` on 9:16!

---

## 6. 8-Point Visual QA Checklist
- [ ] **Technical Anatomy**: Every component has recognizable engineering geometry (blades, windings, cells, fins, ports) and accurate specs?
- [ ] **Blueprint Grid & HUD**: Minor/major grid + ruler ticks + zoom/stage header + corner brackets crisp?
- [ ] **Color Semantics**: Input/cold in cyan (`#5CE1E6`), conversion in amber (`#FCD966`), combustion/heat in orange (`#FF8C42`)?
- [ ] **Continuous Mechanical Life**: Rotors spin, particles stream, oscilloscope waveforms oscillate, counters count smoothly?
- [ ] **Lower Schematic Panel**: `FIG.0X` sub-panel or telemetry cards add real visual explanation without crowding?
- [ ] **Callout Anchors**: Every 45° elbow dot sits accurately on its component and text sits inside `6%` safe margins?
- [ ] **Strict Font Lock**: Only `Space Grotesk` (headlines/captions) + `JetBrains Mono` (HUD/callouts/numbers with `tabular-nums`)?
- [ ] **Zero Overlap**: Hero cutaway, `FIG.0X` panel, and `#gerak-captions` cleanly separated?
