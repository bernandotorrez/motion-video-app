# Flat Cartoon Craft Playbook (`flat-cartoon`)

Read this before building any `flat-cartoon` video. The goal: bold, clean, modern flat vector animation, the kind used by popular science and brand explainer channels. Solid colour shapes, no outlines, simple geometric characters, long flat shadows, two-tone shading, and snappy confident motion. Clarity beats detail.


**Golden Example (start here)**: open `examples/flat-cartoon.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `flat.character()` — original geometric presenter with poses `idle`/`walk`/`point`/`cheer`/`think`, blinking, `talk`
- `flat.cloud()`, `flat.arrow()` (curved draw-on explainer arrow, optional dashes), `flat.burst()` emphasis lines, `flat.grain()` print grain

---

## 1. Shape Kit Sheet First

Before writing code, define the palette and the shape kit in a top comment block:

```js
/*
 * FLAT-CARTOON SHAPE KIT: <topic>
 * Palette: GerakStudio.flat.palettes.sunny (bg, ink, primary, secondary, accent, soft)
 * Light: one direction, shadows fall to the lower right (longShadow angle = π/4)
 * Characters: capsule body + circle head + dot eyes, NO outlines, NO mouths unless speaking
 * Props: built only from rect / roundRect / circle / triangle Path2D shapes
 * Layers (back → front): bg colour → big soft shapes (hills, blobs) → long shadows → props → characters → labels
 */
```

---

## 2. Flat-Design Rules (Non-Negotiable!)

1. **Limited Palette, No Gradients**:
   - Pick ONE palette from `GerakStudio.flat.palettes` (`sunny`, `ocean`, `dusk`, `mint`) and use only its 6 colours plus white.
   - No gradients, no blur, no textures. Depth comes from shape overlap, two-tone shading and long shadows.
2. **Shapes as Path2D**:
   - Build every object as a `Path2D` (from rects/arcs or an SVG path string: `new Path2D('M...')`) so the same shape feeds `flat.twoTone` and `flat.longShadow`.
3. **Two-Tone Shading**:
   - `flat.twoTone(ctx, path, { fill, cx, cy, angle })` on every big object: one side gets a 20% darker tone along a straight cut. Keep the cut angle consistent with the light.
4. **Long Flat Shadows**:
   - `flat.longShadow(ctx, path, { angle: Math.PI / 4, length: 260–900, color: 'rgba(<ink>,0.14)' })` drawn BEFORE the object. Same angle for every object.
5. **Geometric Characters**:
   - Capsule body (`roundRect` with radius = half width), circle head, dot eyes. Limbs are thick rounded lines. Expressions through eye shape and head tilt.
   - Characters must be original. Never recreate a known cartoon or brand mascot.
6. **Snappy Motion**:
   - Entrances: `flat.pop(t, start)` (overshoot scale) or slide-ins with `ease.outExpo`. Stagger groups by 0.08–0.15 s.
   - Idle: small 2-frame holds and gentle bobs; transitions are clean shape wipes (a big circle or rect in the palette colour sweeping across).
7. **Typography**:
   - `'Poppins', sans-serif` (800) for titles and `#gerak-captions`, `'Inter', sans-serif` (700) for labels and numbers.
   - Labels sit on solid colour tags (`roundRect`, radius 14), never with drop shadows.

---

## 3. Skeleton

```js
const { flat, seg, ease } = GerakStudio;
const P = flat.palettes.sunny;
const sun = new Path2D(); sun.arc(780, 640, 130, 0, Math.PI * 2);
const tower = new Path2D(); tower.rect(370, 900, 230, 570);

function onFrame(t) {
  ctx.fillStyle = P.bg; ctx.fillRect(0, 0, 1080, 1920);
  flat.longShadow(ctx, sun, { length: 900, color: 'rgba(255,140,60,0.16)' });
  flat.twoTone(ctx, sun, { fill: P.accent, cx: 780, cy: 640, angle: 0.8 });

  const s = flat.pop(t, 0.4);
  ctx.save();
  ctx.translate(485, 1470); ctx.scale(1, s); ctx.translate(-485, -1470); // grow from the ground
  flat.longShadow(ctx, tower, { length: 260, color: 'rgba(34,34,59,0.14)' });
  flat.twoTone(ctx, tower, { fill: P.primary, cx: 512, cy: 900, angle: 0 });
  ctx.restore();
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Black or dark outlines around shapes (that is `cute-cartoon` / `vintage-comic`).
- Gradients, glows, blur, paper or noise textures.
- More than 6 colours, or shadows pointing in different directions.
- Detailed realistic faces, hands or anatomy.
- Copying a known channel's characters or a brand mascot.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Palette Lock**: Only one `flat.palettes` set plus white on screen?
- [ ] **Pure Flat**: Zero gradients, blur or textures?
- [ ] **Two-Tone + Long Shadows**: Big objects shaded with one straight cut and one consistent shadow angle?
- [ ] **Geometric Characters**: Simple capsule/circle characters, original designs?
- [ ] **Snappy Motion**: Overshoot pops, staggered entrances, clean shape-wipe transitions?
- [ ] **Strict Font Lock**: Only `Poppins` (titles/captions) + `Inter` (labels)?
- [ ] **High Contrast**: Text on solid tags and `#gerak-captions` is sharply readable?
- [ ] **Zero Overlap**: Shapes, tags and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
