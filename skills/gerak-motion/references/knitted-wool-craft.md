# Knitted Wool & Felt Stop-Motion Craft Playbook (`knitted-wool`)

Read this before building any `knitted-wool` video. The goal: cozy, tactile, handmade yarn, amigurumi, and stitched felt stop-motion magic — plump knitted characters with button eyes, braided yarn strands, blanket-stitched felt patches, fuzzy wool edges, and gentle 12 fps handcrafted motion.

---

## 1. Wool & Amigurumi Craft Sheet First

Before writing code, document the tactile props and materials in a top comment block:

```js
/*
 * KNITTED WOOL CRAFT SHEET: <topic>
 * Palette Mode: "oatmeal-terracotta" (#F4E8D6 -> #E6D3B8) OR "night-yarn" (#1E2542 -> #2E3963)
 * Tactile Layer Stack (back -> front):
 *   Layer 0: Woven knit/linen backdrop (wool.drawKnitTexture + gfx.drawParchmentGrain) + soft table vignette
 *   Layer 1: Hanging felt clouds/stars/moon suspended by swaying braided wool yarn (wool.drawYarnStrand)
 *   Layer 2: Stuffed felt hills & amigurumi hero (filter="url(#wool-fuzzy)", plush radial shading, dashed seams)
 *   Layer 3: Stitched felt title patches (wool.drawFeltPatch) + button pins (wool.drawButton)
 *   Layer 4: Quicksand 2-tone captions + smooth 30 fps macro camera push-in (puppets at 12 fps stop-motion)
 */
```

---

## 2. Two Cozy Tactile Palettes

- **Warm Oatmeal & Terracotta Craft** (stories, food, crafts, everyday science, cozy explainers):
  - Backdrop: `#F4E8D6` → `#E6D3B8` (oatmeal linen with `wool.drawKnitTexture` in `#8C6D53`)
  - Yarn & Felt Accents: Terracotta `#D96B43`, Sage Wool `#6B9080`, Mustard `#E9B44C`, Dusty Rose `#D98A8C`
  - Warm Cocoa Ink & Stitches: `#3D2B1F` and Cream Thread `#FFF8EE`
- **Cozy Night Yarn** (space, sleep, lullabies, bedtime facts, astronomy):
  - Backdrop: `#1E2542` → `#2E3963` (deep knitted indigo with `#141A33` stitch grid)
  - Yarn & Felt Accents: Buttercream Felt `#FCE7A2`, Coral Yarn `#F2846E`, Mint Wool `#7BC6A4`
  - Stitches & Captions: Warm Ivory `#FFF8EE`

---

## 3. Tactile Wool & Felt Craft Rules (Non-Negotiable!)

1. **Fuzzy Wool Edges (`wool.ensureWoolFilters()`)**:
   - Call `GerakStudio.wool.ensureWoolFilters()` once at startup.
   - Apply `filter="url(#wool-fuzzy)"` to every felt/knitted SVG character and prop `<g>` so edges look organically furry and cast a soft tabletop plush shadow — NEVER sterile razor-sharp plastic vectors!
2. **Plush Pillow Shading + Stitched Seams**:
   - Give every wool/felt shape a radial gradient (warm highlight top-left → cozy deeper tone bottom-right) plus a subtle `fill="url(#wool-stitch)"` overlay and dashed hand-sewn seam lines (`stroke-dasharray="9 6"`).
3. **Braided Yarn Strands & Hanging Mobiles (`wool.drawYarnStrand`)**:
   - Suspend clouds, stars, moons, or floating props from top-of-frame braided wool threads (`wool.drawYarnStrand` with `fuzz: true`), or draw animated yarn routes linking cause and effect!
4. **Amigurumi Button Eyes & Pins (`wool.drawButton`)**:
   - Give knitted creatures real stitched 4-hole or 2-hole wooden/acrylic buttons with crossed thread (`wool.drawButton`), plus stitched felt title patches (`wool.drawFeltPatch`).
5. **12 fps Stop-Motion Puppets + 30 fps Macro Camera**:
   - Drive puppet steps, swings, and hops using `const tStop = wool.stopMotionT(t, 12)` while keeping the subtle macro camera push-in (`1.00 -> 1.05`) smooth at full 30 fps!

---

## 4. Strict Typography Lock

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Quicksand:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Display Titles, Felt Patch Labels & 2-Tone Captions: `'Quicksand', 'Fredoka', sans-serif` (700 Bold)
  - Small Stitched Margin Notes: `'Caveat', 'Kalam', cursive` (700)

---

## 5. Skeleton

```js
const { wool, gfx, seg } = GerakStudio;

// Inject #wool-fuzzy filter and #wool-stitch pattern once
wool.ensureWoolFilters({ fuzz: 3.8, shadowOpacity: 0.28 });

function onFrame(t) {
  ctx.fillStyle = '#EFE0CB';
  ctx.fillRect(0, 0, 1080, 1920);
  wool.drawKnitTexture(ctx, { cell: 24, color: '#8C6D53', opacity: 0.14 });
  gfx.drawParchmentGrain(ctx, { opacity: 0.06, tint: '#6B4F35', fibers: 90 });

  // 12 fps handcrafted stop-motion timing for puppets & hanging mobiles
  const tStop = wool.stopMotionT(t, 12);
  const sway = Math.sin(tStop * 2.1) * 18;

  // Braided yarn thread holding a felt moon/prop
  wool.drawYarnStrand(ctx, {
    points: [[780, -20], [780 + sway * 0.5, 220], [780 + sway, 460]],
    progress: 1, width: 10, color: '#D96B43', fuzz: true,
  });

  // Stitched felt title patch + amigurumi button eyes
  wool.drawFeltPatch(ctx, {
    x: 540, y: 310, w: 680, h: 150, fill: '#FFF8EE', stitchColor: '#D96B43',
    progress: seg(t, 0.2, 0.55),
  });
  wool.drawButton(ctx, { x: 495, y: 890 + Math.sin(tStop * 4) * 6, r: 18, color: '#3D2B1F' });
  wool.drawButton(ctx, { x: 585, y: 890 + Math.sin(tStop * 4) * 6, r: 18, color: '#3D2B1F' });
}
```

---

## 6. Anti-Patterns (Fail QA Immediately)
- Smooth flat glossy SVG gradients with razor-sharp vector edges (missing `#wool-fuzzy` and stitched seams).
- Missing knitted/felt background texture (`drawKnitTexture` / `#wool-stitch`).
- Harsh neon sci-fi cyan (`#00FFFF`) or futuristic monospace HUD boxes (`JetBrains Mono`) inside a warm wool craft world.
- Stiff linear sliding instead of cozy `12 fps` stop-motion puppet charm.

---

## 7. 8-Point Visual QA Checklist
- [ ] **Fuzzy Wool Edges**: All main felt/knitted shapes use `#wool-fuzzy` and plush pillow shading?
- [ ] **Knit & Stitch Texture**: Background shows knit stitches (`drawKnitTexture`) and shapes show dashed seams?
- [ ] **Yarn & Button Craft**: Braided yarn strands (`drawYarnStrand`) and stitched buttons (`drawButton`) cleanly integrated?
- [ ] **Cozy Tactile Palette**: Warm harmonious yarn/felt tones (Oatmeal-Terracotta or Night Yarn) with soft shadows?
- [ ] **Handcrafted Motion**: Puppets step at `12 fps` (`stopMotionT`) while camera breathes smoothly?
- [ ] **Strict Font Lock**: Only `Quicksand` (titles, felt badges, captions) + `Caveat` (small notes)?
- [ ] **Caption Safe Zone**: `#gerak-captions` at `bottom: 13%` (9:16) with high contrast and clear word spacing?
- [ ] **Zero Overlap**: Felt patches, hanging yarn props, character faces, and captions cleanly separated inside `6%` margins?
