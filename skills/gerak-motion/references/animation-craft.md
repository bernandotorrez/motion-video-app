# Gerak Motion — Studio Animation Craft Playbook

What separates a jaw-dropping studio motion video from an amateur slide deck? Follow every principle below.

---

## 1. Full-Canvas Illustrated Worlds (NEVER Empty Void)
Every scene MUST fill the entire `1080×1920` (9:16) or `1920×1080` (16:9) frame with at least **4 depth planes**:
1. **Atmosphere & Texture**: Rich multi-stop sky/water/parchment gradient + subtle paper/film grain + soft radial vignette.
2. **Far Background (`0.2x` parallax speed)**: Distant mountain peaks, misty archipelago silhouettes, glowing moon/sun halo, drifting clouds, or blueprint grid.
3. **Midground Storytelling World (`0.6x–1.0x`)**: Rich layered SVG/Canvas subjects with multi-tone shading (base fill + 25% shadow plane + rim highlight) — houses, trees, ships, glowing roads, cutaway cross-sections, illustrated maps.
4. **Foreground Depth & Editorial Graphics**: Subtle blurred foreground silhouettes/foliage/bokeh orbs + crisp callout pins, drawn-on circles/arrows, highlight pills, and 2-tone captions.

---

## 2. Continuous Living Motion (ZERO Static Frozen Seconds!)
At **every single timestamp `t`**, at least 3 layers must be organically alive:
- **Camera Life**: Gentle continuous camera push-in (`scale: 1.00 → 1.06`) or slow pan across the scene so it breathes like cinema.
- **Hand-Drawn Boil (`.boil`)**: Attach class `.boil` to main illustrated SVG groups (`kawaii-story`, `editorial-history`, `paper-cutout`) so `studio.js` cycles subtle 6 fps organic wobble automatically!
- **Parallax Motion**: Use `GerakStudio.scrollStrip(el, speed, t, loopWidth)` for scrolling mountains, pines, utility poles, ocean waves, and drifting clouds.
- **Secondary Physics**:
  - Ships: slow hull pitch + wave bob + fluttering flags + shimmering water reflections.
  - Cars/Vehicles: subtle suspension bounce + spinning spokes + sweeping volumetric headlight beam.
  - Particles: drifting golden embers, twinkling stars, dust motes, or glowing cold→hot airflow streams drawn cleanly on a `<canvas>` layer!

---

## 3. Signature Explainer Visual Devices (Use 2–3 Per Video!)
1. **Animated Highlight Pill**:
   Place a warm yellow/gold rounded pill behind key hook words that slides in (`scaleX: 0 → 1` with `ease.outExpo`) right when the narrator speaks that word!
2. **Drawn-On Hand Circle + Curved Arrow + Note**:
   - Draw an imperfect organic SVG ellipse around the hero object using `GerakStudio.drawPath(ringEl, seg(t, t0, 0.7))`.
   - Draw a smooth quadratic Bezier arrow pointing to it using `GerakStudio.drawPath(arrowEl, seg(t, t0 + 0.35, 0.55))`.
   - Reveal a short 2–3 word `Kalam` note (`kok ngikut terus?`) right at the tail!
3. **45° Hairline Elbow Callout Pin**:
   - Glowing circular anchor dot (`r=5` core + pulsing translucent halo).
   - 2-segment SVG polyline (45° diagonal + horizontal shelf) animated with `drawPath`.
   - Crisp uppercase label above the shelf + subtle sub-label below!
4. **Spotlight Cone & Dramatic Cast Shadow**:
   - Translucent radial/conic light beam sweeping onto a subject, paired with a dark stylized silhouette shadow behind it!
5. **Physical Scene Transitions**:
   - Never hard-cut abruptly! Use **0.45s cross-dissolve + zoom-push**, **curled parchment wipe**, or **iris circle reveal** aligned exactly to `timings.scenes[i].startSec`!
6. **True 30° Isometric 3D Worlds (`GerakStudio.iso`)** — full playbook in `references/iso-realism.md`:
   - Objects must match the real thing: write an anatomy sheet (real metres, ratio, parts, signature details), then build with `iso.mesh()` (`lathe` + `iso.profile.*`, `box`, `tube`, `fins`, `truss`, `arrow`) in real metres scaled by `iso.xform({ s: K })`.
   - One light rig (`iso.setLight`) and material presets (`iso.mat(...)`); cast shadows (`mesh.shadow`), contact shadows and glows so nothing floats.
   - Motion obeys physics (`motion.accel` for lift-off and falls, `motion.settle` for impacts, `motion.roll` for wheels); exhaust via `iso.drawPlume`, clouds via `iso.drawSmoke`.
   - The camera follows the hero (`iso.camera` / `iso.cameraPath`), callout dots ride on the parts via `cam.project(...)`, and the same hero model is reused across scenes.

---

## 4. 2-Tone Active-Word Captions (Readable at Phone Size!)
Include `#gerak-captions` at the bottom safe zone:
- **9:16 (Reels/TikTok/Shorts)**: `bottom: 13%` (above TikTok/Reels buttons & description!)
- **16:9 (YouTube)**: `bottom: 7%`
- Style `.cap-word` cleanly using the **exact preset font**:
  ```css
  #gerak-captions {
    position: absolute; left: 8%; right: 8%; bottom: 13%; z-index: 50;
    display: flex; flex-wrap: wrap; justify-content: center; gap: 0 12px;
    font-family: var(--font-display); font-weight: 800; font-size: 54px; line-height: 1.25;
    text-align: center; pointer-events: none;
    text-shadow: 0 4px 18px rgba(0,0,0,0.85), 0 2px 4px rgba(0,0,0,0.95);
  }
  .cap-word { display: inline-block; transition: none; }
  .cap-word.is-active { color: var(--cap-accent, #FCD966); transform: scale(1.09); }
  .cap-word.is-spoken { color: #FFFFFF; }
  .cap-word.is-upcoming { color: rgba(255,255,255,0.48); }
  ```
- **2–3 words max per cue** (`maxCaptionWords: 3` in `GerakStudio.init`) — ultra-punchy rhythm!

---

## 5. Strict Safety Checklist Before Render
- Zero CSS animations/transitions (everything driven deterministically by `onFrame(t)`!).
- `timings.json` embedded directly as `const TIMINGS = ...` inside `index.html` (so opening `index.html` directly via `file://` works with zero CORS issues!).
- All visual elements stay inside `6%` horizontal safe margins.
- Always run `--qa` and inspect EVERY scene PNG with `read_file` before running the final MP4 render!
