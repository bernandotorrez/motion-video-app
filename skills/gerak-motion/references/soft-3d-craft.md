# Soft 3D Craft Playbook (`soft-3d`)

Read this before building any `soft-3d` video. The goal: a calm, premium "clay toy render" look, like a frame from a modern 3D product or app explainer. Rounded chunky shapes, soft pastel studio light, coloured bounce light, gentle specular, and soft contact shadows. Everything feels touchable and squishy, never hard-edged or glossy-plastic cheap.


**Golden Example (start here)**: open `examples/soft-3d.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `soft.character()` — clay mascot with blinking glossy eyes, blush, mood mouth (`happy`/`wow`/`calm`/`sad`), `talk` for lip-sync, nub arms with `wave`
- `soft.cloud()` puffy clay clouds, `soft.particles()` bokeh orbs, `soft.blur(ctx, px, draw)` depth of field, `soft.grain()` film grain
- `soft.sphere({ ao })` now darkens the underside (ambient occlusion) by default

---

## 1. Toy Shelf Sheet First

Before writing code, list the hero objects as rounded primitives in a top comment block:

```js
/*
 * SOFT-3D TOY SHEET: <topic>
 * Studio: lavender wall #ECE6FF → blush floor #F8D7E3, floor line y = 1320
 * Key light: upper-left (light = [-0.5, -0.65]) for EVERY object (one light rig)
 * Hero: <name> = sphere body (r 200) + sphere eyes + roundBox base (depth 34)
 * Props: coin = soft.cylinder, card = soft.roundBox, bubble = soft.sphere
 * Layers (back → front): backdrop → floating far props (smaller, paler) → contact shadows → hero → UI pills
 */
```

---

## 2. Soft-Render Rules (Non-Negotiable!)

1. **One Studio, One Light**:
   - Paint the stage with `GerakStudio.soft.backdrop(ctx, { top, bottom, floor, floorY })`: a seamless cyclorama sweep, never a flat solid fill.
   - Use the same `light` vector on every `soft.sphere` call. Mixed light directions break the illusion instantly.
2. **Everything Is Rounded**:
   - Build with `soft.sphere` (heads, balls, planets, bubbles), `soft.roundBox` (cards, phones, platforms, buildings; `r` ≥ 28, `depth` 18–40 for toy thickness), `soft.cylinder` (coins, buttons, cups, towers).
   - Squash a sphere with `sx`/`sy` for blobs and characters. No sharp corners anywhere.
3. **Grounded With Soft Shadows**:
   - Every object touching the floor gets `soft.shadow(ctx, { x, y, rx, ry })` drawn BEFORE the object. Floating objects get a fainter, wider shadow that shrinks as they rise (`rx` minus bob height).
4. **Squishy Motion**:
   - Bounces use `GerakStudio.cartoon.squash(t, period, 0.05–0.08)` → pass `sx`/`sy` into `soft.sphere`.
   - Entrances: `seg(t, start, 0.55, ease.outBack)` scale pops, then a slow idle float (`Math.sin(t * 1.5..2.4) * 12..20`).
   - Camera: a slow 1–2% push-in on the whole stage (`ctx.scale`) per scene. No hard cuts mid-scene.
5. **Pastel Palette, Saturated Accents**:
   - Wall/floor pastels, hero in one saturated candy colour (`#F472B6`, `#8B7CF6`, `#5EEAD4`, `#FCD34D`, `#FDBA74`), and a deep ink `#2B2150` for text and pupils only.
6. **Typography**:
   - `'Outfit', sans-serif` (800) for titles and `#gerak-captions`, `'Manrope', sans-serif` (700) for pill labels.
   - Labels sit on `soft.roundBox` pills (white or pastel, `depth` 8) instead of floating text.

---

## 3. Skeleton

```js
const { soft, cartoon, seg, ease } = GerakStudio;

function onFrame(t) {
  soft.backdrop(ctx, { top: '#ECE6FF', bottom: '#FFE3EC', floor: '#F8D7E3', floorY: 1320 });

  const pop = seg(t, 0.3, 0.6, ease.outBack);
  const bob = Math.sin(t * 2.2) * 16;
  const sq = cartoon.squash(t, 0.9, 0.06);

  soft.shadow(ctx, { x: 540, y: 1330, rx: (190 - bob) * pop, ry: 40 });
  soft.roundBox(ctx, { x: 250, y: 1180, w: 580, h: 130, r: 65, color: '#A5B4FC', depth: 34 });
  soft.sphere(ctx, { x: 540, y: 960 + bob, r: 200 * pop, color: '#F472B6', sx: sq.sx, sy: sq.sy });
  soft.sphere(ctx, { x: 470, y: 920 + bob, r: 34 * pop, color: '#FFFFFF', gloss: 0.2, bounceStrength: 0 });
  soft.cylinder(ctx, { x: 230, y: 1500, r: 90, h: 46, color: '#FCD34D' });
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Flat solid fills with no gradient shading (that is `flat-cartoon`, not Soft 3D).
- Black outlines around objects.
- Different light directions on different objects, or hard black drop shadows.
- Neon / dark cyber palettes; Soft 3D is bright, airy and pastel.
- Objects floating with no shadow below them.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Studio Sweep**: Backdrop is a soft wall-to-floor gradient with a light pool, never flat?
- [ ] **One Light Rig**: Highlights on every sphere and box come from the same direction?
- [ ] **Rounded Everything**: No sharp corners; boxes have `r` ≥ 28 and visible toy thickness?
- [ ] **Soft Contact Shadows**: Every object is grounded or clearly floating with a fading shadow?
- [ ] **Squishy Motion**: Squash/stretch on bounces, `outBack` pops, slow idle float?
- [ ] **Strict Font Lock**: Only `Outfit` (titles/captions) + `Manrope` (labels)?
- [ ] **High Contrast**: Deep ink `#2B2150` text stays readable on pastel backgrounds?
- [ ] **Zero Overlap**: Hero, pills and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
