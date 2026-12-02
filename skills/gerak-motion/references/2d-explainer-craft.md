# 2D Explainer Craft Playbook (`kawaii-story`)

Read this before building any `kawaii-story` (2D Explainer) video. The goal: warm, charming, effortlessly clear storytelling that matches *Kenapa Bulan Selalu Ikut Kita?* and *Cara Kerja Panel Surya* — never flat clipart floating on a blank gradient.

A scene fails QA if it has fewer than 4 depth layers, static frozen props, unreadable contrast, or random font mixing.

---

## 1. Story & World Sheet First

Before writing code, define the world sheet in a top comment block:

```js
/*
 * 2D EXPLAINER WORLD SHEET: <topic>
 * Palette Mode: "twilight" (night sky #0B112B->#1F3060) OR "daylight" (sunny sky #2563EB->#60A5FA)
 * 4 Depth Planes:
 *   Plane 0 (Atmosphere): gradient sky + twinkling stars / soft sunbeams + vignette + subtle grain
 *   Plane 1 (0.15x Far): snow-capped mountains / distant rolling hills / drifting clouds
 *   Plane 2 (0.45x–1.0x Mid): houses, trees, utility poles + sagging wires, road / grass + hero subject
 *   Plane 3 (Foreground + Overlays): blurred grass/bokeh, highlight pills, hand-drawn ring + arrow + Kalam note
 * Hero Articulation: spinning spoked wheels, suspension bounce, eye blink, swaying trees, glowing beam/rays
 */
```

---

## 2. Two Complete Palettes (Choose by Topic Mood!)

- **Twilight / Night Curiosity** (space, moon, sleep, night traffic, mystery):
  - Sky: `#0B112B` → `#16224A` → `#1F3060` + `GerakStudio.starfield(...)`
  - Highlight Pill: `#FCD966` (butter yellow) with `#101734` ink
  - Hand Circle: `#F27457` (warm coral) | Curved Arrow: `#73E2B6` (soft mint)
  - Ground/Props: `#E85D3F` car, `#2D6A4F` pines, `#FDE68A` glowing moon & headlight cone
- **Bright Daylight** (solar panels, nature, biology, daily habits, UMKM/lifestyle):
  - Sky: `#2563EB` → `#3B82F6` → `#93C5FD` + drifting layered clouds + smiling/glowing sun `#FCD34D`
  - Ground: `#15803D` → `#22C55E` rolling hills + dark-green foreground grass blades (`filter: blur(3px)`)
  - Highlight Pill: `#FCD34D` or `#FF6B4A` with crisp high-contrast ink
  - Crisp dark-indigo outline (`stroke="#1E293B" stroke-width="3.5" stroke-linejoin="round"`) on foreground characters & houses so bright props pop cleanly off the sky.

---

## 3. 3-Tone Cel Shading + Hand-Drawn Boil

Every hero SVG prop MUST have:
1. **Base fill** + **25% darker shadow plane** on the side opposite the light + **soft specular rim highlight** (`opacity="0.28"`).
2. **`.boil` class** on illustrated `<g>` groups so `GerakStudio.init()` cycles the 6 fps deterministic `#boil-0..3` wobble automatically!
3. **Articulated sub-parts**:
   - Vehicles: suspension bounce (`Math.sin(t * 9) * 2.5`) + wheel rotation via `GerakStudio.motion.roll(dist, r)` + volumetric headlight beam.
   - Characters / Mascots: gentle `bob` + periodic deterministic eye blink (`t % 3.6 < 0.14`) + cheek blush.
   - Nature: slow parallax `scrollStrip(el, speed, t, loopWidth)` (`loopWidth` = width of 1 tile in a `3x` seamless `<svg>` strip!).

---

## 4. Signature Explainer Choreography

1. **Hook Headline with Sliding Highlight Pill**:
   - Use `.pill > .pill-bg` scaled from `scaleX(0)` → `scaleX(1)` with `seg(t, t0, 0.55, ease.outExpo)` right as the narrator speaks the hook phrase.
2. **Hand-Drawn Ring + Curved Arrow + `Kalam` Note**:
   - `GerakStudio.drawPath(ringEl, seg(t, t0 + 0.3, 0.65))`
   - `GerakStudio.drawPath(arrowEl, seg(t, t0 + 0.65, 0.55))`
   - Reveal short 2–3 word `Kalam` note (`kok ngikut terus?`) right alongside the arrow curve.
3. **45° Hairline Elbow Callout Pins** (in comparison/explanation scenes):
   - Use `gfx.drawCalloutPin(...)` or SVG elbow polylines with rounded pill tags (`BULAN · 384.400 KM`, `POHON · 10 METER`) + concise sub-label.
4. **Camera Life**:
   - Gentle continuous zoom push-in (`scale(1.00)` → `scale(1.055)`) or smooth lateral pan across scenes. Never freeze static!

---

## 5. Skeleton

```js
const { seg, ease, scrollStrip, drawPath, motion, starfield, gfx } = GerakStudio;

function onFrame(t) {
  // 1. Continuous 3-layer seamless parallax (3240px wide strip, loopWidth = 1080)
  scrollStrip(mountainsEl, 22, t, 1080);   // 0.15x far
  scrollStrip(villageEl, 68, t, 1080);     // 0.45x mid
  scrollStrip(roadEl, 150, t, 1080);       // 1.00x near

  // 2. Vehicle physics: wheel rotation = distance / radius + chassis bob
  const wheelDeg = (motion.roll(t * 150, 26) * 180) / Math.PI;
  wheelFrontEl.setAttribute('transform', `rotate(${wheelDeg.toFixed(1)} 0 0)`);
  carBodyEl.setAttribute('transform', `translate(0 ${(Math.sin(t * 11) * 2.2).toFixed(2)})`);

  // 3. Signature explainer overlays timed to narration beats
  const pillP = seg(t, 0.6, 0.5, ease.outExpo);
  pillBgEl.style.transform = `scaleX(${pillP.toFixed(4)})`;
  drawPath(handRingEl, seg(t, 1.1, 0.7));
  drawPath(handArrowEl, seg(t, 1.5, 0.55));
  noteEl.style.opacity = String(seg(t, 1.8, 0.35));
}
```

---

## 6. Anti-Patterns (Fail QA Immediately)
- Tiny centered icon on a plain solid/gradient background with empty top/bottom space.
- Forgetting seamless `3x` tiling on `scrollStrip` (causes visible jump/pop on wrap).
- Mixing more than `Plus Jakarta Sans` + `Kalam` (only use `Kalam` on short hand-drawn arrow notes, NEVER on headlines or captions).
- Captions overlapping the road/hero car or sitting below `12%` from bottom edge.

---

## 7. 8-Point Visual QA Checklist
- [ ] **4 Depth Planes**: Sky/atmosphere, far mountains/clouds, mid village/trees/road, foreground bokeh/overlays all visible?
- [ ] **Cel Shading & `.boil`**: Hero subjects have base + shadow + rim light and subtle 6 fps `.boil`?
- [ ] **Continuous Motion**: Parallax strips, spinning wheels, blinking/bobbing character, and camera push-in alive every second?
- [ ] **Typography Lock**: Only `Plus Jakarta Sans` (headlines/captions) + `Kalam` (small curved note)?
- [ ] **Highlight Pill + Hand Annotation**: Hook keyword pill + hand-drawn ring/arrow/note cleanly positioned with zero overlap?
- [ ] **Color Contrast**: Daylight outlines crisp, night glow readable, captions legible against road/sky?
- [ ] **Caption Safe Zone**: `#gerak-captions` at `bottom: 13%` (9:16) with clear word spacing and active-word accent?
- [ ] **Beat Sync**: Visual transitions and overlay reveals locked exactly to `TIMINGS.scenes[i].startSec`?
