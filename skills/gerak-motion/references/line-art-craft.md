# Line Art Craft Playbook (`line-art`)

Read this before building any `line-art` video. The goal: elegant single-ink line drawing that draws itself on screen, like a designer sketching live on warm paper. Pressure-sensitive brush lines with tapered ends, a hand-drawn line boil, hatching for shade, and at most ONE accent colour. Minimal, smart and calm.


**Golden Example (start here)**: open `examples/line-art.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `ink.colorFill(ctx, path2D, { color, dx, dy, progress })` — offset marker/watercolour pass under the ink, wiped on with a brushy edge
- Handwritten notes rotated along arrows, one accent colour for arrows + key word

---

## 1. Sketchbook Sheet First

Before writing code, plan the drawing order in a top comment block:

```js
/*
 * LINE-ART SKETCH SHEET: <topic>
 * Paper: warm off-white #FBF7EE + gfx.drawParchmentGrain (opacity 0.06)
 * Ink: #14110F (all lines) | Accent: ONE colour, e.g. #E4572E (highlights, arrows, key word)
 * Drawing order per scene: outline (0–1.6 s) → inner details → hatching → accent marks → label
 * Line weights: contour 10–12, detail 6–7, hatching 2–3, accent 8–9
 */
```

---

## 2. Line-Drawing Rules (Non-Negotiable!)

1. **Every Line Draws Itself**:
   - Draw with `GerakStudio.ink.stroke(ctx, points, { width, progress })` and drive `progress` with `seg(t, start, dur, ease.inOutCubic)`. Contours first, details after, like a real artist.
   - Pass a few control points; `ink.stroke` smooths them (Catmull-Rom) and tapers both ends (`taper: [0.18, 0.32]`).
2. **Living Line Boil**:
   - Add `wobble: 1–1.6, t, seed` to every stroke so lines shimmer at 8 fps like hand animation. Keep the boil subtle; it must never look shaky.
3. **Hatching, Not Fills**:
   - Shade with `ink.hatch(ctx, { x, y, w, h, clip: shapePath2D, gap: 12–18, width: 2–3, angle })`. One hatch angle per video.
   - Allow at most one soft flat accent fill (pale yellow glow, light wash) behind a key object, revealed after its outline.
4. **One Accent Colour**:
   - Everything is ink black except one accent colour used for emphasis: arrows, underline of the key word, sparkle marks, the single number that matters.
5. **Morphs and Continuous Lines**:
   - Transitions: the last stroke of one scene becomes the first stroke of the next (a line that keeps flowing), or the drawing erases by running `progress` back to 0.
6. **Typography**:
   - `'Kalam', cursive` (700) for titles, notes and `#gerak-captions`, `'Inter', sans-serif` (600) for small labels.
   - Hand-drawn arrows (`ink.stroke`) point from labels to parts.

---

## 3. Skeleton

```js
const { ink, gfx, seg, ease } = GerakStudio;
const bulb = [[540, 1260], [420, 1120], [380, 960], [430, 800], [540, 740], [650, 800], [700, 960], [660, 1120], [540, 1260]];
const bulbClip = new Path2D(); bulbClip.moveTo(540, 1260); bulb.forEach(([x, y]) => bulbClip.lineTo(x, y));

function onFrame(t) {
  ctx.fillStyle = '#FBF7EE'; ctx.fillRect(0, 0, 1080, 1920);
  gfx.drawParchmentGrain(ctx, { opacity: 0.06, tint: '#8B7355' });

  ink.stroke(ctx, bulb, { width: 12, progress: seg(t, 0, 1.6, ease.inOutCubic), wobble: 1.4, t, seed: 3, taper: [0.06, 0.06] });
  ink.hatch(ctx, { x: 560, y: 760, w: 160, h: 480, clip: bulbClip, gap: 16, width: 3, progress: seg(t, 1.1, 0.6), t });
  ink.stroke(ctx, [[790, 710], [860, 640]], { width: 9, color: '#E4572E', smooth: false, progress: seg(t, 1.4, 0.3) });
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Uniform-width `ctx.stroke()` lines with no taper (looks like vector clip art, not drawing).
- Lines that pop in fully drawn instead of drawing on.
- Multiple accent colours or full colour fills.
- Heavy boil (`wobble` > 2.5) that makes the drawing look jittery.
- Dark backgrounds; line art lives on warm paper.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Draw-On**: Every line is drawn on with `progress`, in a believable artist order?
- [ ] **Brush Pressure**: Strokes taper at both ends with visible weight variation?
- [ ] **Subtle Boil**: Lines shimmer gently, never shake?
- [ ] **Hatch Shading**: Shade made of hatching inside clipped shapes, one consistent angle?
- [ ] **One Accent**: Ink black plus exactly one accent colour?
- [ ] **Strict Font Lock**: Only `Kalam` (titles/notes/captions) + `Inter` (labels)?
- [ ] **High Contrast**: Ink text on warm paper is sharply readable?
- [ ] **Zero Overlap**: Drawing, notes and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
