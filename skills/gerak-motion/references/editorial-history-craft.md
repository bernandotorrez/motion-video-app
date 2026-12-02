# Editorial History & Documentary Craft Playbook (`editorial-history`)

Read this before building any `editorial-history` video. The goal: museum-grade historical storytelling — atmospheric painted skies, parchment manuscripts, animated sea/land routes, shimmering water, and dignified serif typography — NEVER a sterile PowerPoint slide with bullet points.

---

## 1. Historical Research & Craft Sheet First

Before writing code, document the historical world in a top comment block:

```js
/*
 * EDITORIAL HISTORY SHEET: <historical topic>
 * Era & Setting: <e.g., Nusantara, Abad ke-7 – ke-11 Masehi>
 * Palette Mode: "night-sea" (#0D192B -> #19304D + gold #E4B856) OR "parchment" (#EFE5CE -> #DECBA4 + cinnabar #C85A32)
 * Hero Subjects (historically accurate silhouettes):
 *   - Vessel / Architecture: <e.g., Jong Nusantara multi-mast rigged ship, Candi step-pyramid silhouette>
 *   - Cartography Props: <archipelago outline map, compass rose, wax seal, ink quill route>
 * Verified Historical Anchors: <real dates, places, routes, numbers>
 */
```

---

## 2. Two Complete Documentary Palettes

- **Royal Navy Night-Sea** (maritime empires, voyages, biographies, epic turning points):
  - Sky/Sea: `#0D192B` → `#19304D` → `#10243C`
  - Burnished Gold: `#E4B856` (accented keywords, compass rose, rim light, lantern glow)
  - Cinnabar / Terracotta: `#C85A32` (ship sails, wax seals, route ink)
  - Ink: `#F6EFE0` (warm ivory, never harsh `#FFFFFF`)
- **Aged Manuscript Parchment** (ancient texts, maps, timelines, cultural archives):
  - Paper Base: `#EFE5CE` → `#DECBA4` with `gfx.drawParchmentGrain(ctx, { opacity: 0.11, tint: '#5C4028', fibers: 160 })` + warm edge vignette `rgba(58, 36, 18, 0.42)`
  - Ink: `#2A1F14` (deep sepia) | Accent: `#C85A32` (cinnabar) & `#B45309` (antique bronze)

---

## 3. Painterly Depth & Atmospheric Craft

Every scene MUST layer **4 painterly planes**:
1. **Texture & Vignette**: `gfx.drawParchmentGrain(...)` + subtle radial vignette so the canvas feels like tactile archival paper/canvas.
2. **Far Horizon (`0.18x`)**: Layered watercolor mountain silhouettes (`opacity: 0.35`, soft mist gradient at base) + soft glowing crescent/full moon halo.
3. **Midground Living World (`0.55x–1.0x`)**:
   - **Sea/River Scenes**: Animated multi-band water ripples + vertical golden/moonlight reflection shimmer (`sin(t * 2.2 + i)`) + articulated ship (`part-hull` slow pitch/bob, `part-sail` billowing sway, `part-flag` rippling wave, glowing cabin lantern).
   - **Map Scenes**: Archipelago/continent coastline SVG with subtle hatched coastline rings + animated dashed route (`GerakStudio.drawPath(routeEl, seg(...))`) + traveling ship/marker moving along `routeEl.getPointAtLength(p * len)`!
4. **Editorial Foregrounds & Annotations**:
   - `Playfair Display` (700/800, italic optional for poetic contrast) headline with ONE burnished gold word.
   - `Kalam` handwritten map notes (`Selat Malaka`, `683 M`) + 45° hairline callout pins.
   - Stamped cinnabar wax seal (`scale: 1.5 -> 1.0` with `ease.outBack`) or slowly rotating brass compass rose.

---

## 4. Typography & Transition Grammar

- **Strict Font Lock**:
  - Headlines, Big Era Numbers (`600 TAHUN`), Captions: `'Playfair Display', Georgia, serif` (700/800, `tabular-nums`)
  - Clean Dates / Subtitles: `'Plus Jakarta Sans', sans-serif` (600)
  - Map Annotations ONLY: `'Kalam', cursive` (700)
- **Transitions**: Contemplative **0.5s cross-dissolve + gentle zoom-push (`1.00 -> 1.05`)**, or vertical parchment reveal wipe aligned to `TIMINGS.scenes[i].startSec`. Never abrupt strobe cuts.

---

## 5. Skeleton

```js
const { seg, ease, drawPath, gfx } = GerakStudio;

function onFrame(t) {
  // Parchment fiber overlay
  gfx.drawParchmentGrain(ctx, { seed: 21, opacity: 0.08, tint: '#E4B856', fibers: 130 });

  // Ship bobbing & billowing sails
  const bob = Math.sin(t * 1.4) * 5;
  const pitch = Math.sin(t * 1.1) * 1.6;
  shipEl.setAttribute('transform', `translate(0 ${bob.toFixed(2)}) rotate(${pitch.toFixed(2)} 540 1080)`);

  // Animated map route & traveling marker along SVG path
  const routeP = seg(t, 8.2, 4.5, ease.inOutCubic);
  drawPath(routePathEl, routeP);
  const pt = routePathEl.getPointAtLength(routeP * routeLen);
  travelerEl.setAttribute('transform', `translate(${pt.x.toFixed(1)} ${pt.y.toFixed(1)})`);

  // Compass rose slow drift
  compassEl.setAttribute('transform', `rotate(${(t * 4).toFixed(2)} 0 0)`);
}
```

---

## 6. Anti-Patterns (Fail QA Immediately)
- Plain dark/beige rectangle with bullet-list text slides and no illustrated world.
- Using futuristic neon cyan (`#5CE1E6`) or monospace HUD boxes on a historical documentary.
- Unanimated static maps (routes MUST draw progressively and ships/markers MUST travel along them).
- Mixing `Space Grotesk` or `Fredoka` into a `Playfair Display` piece.

---

## 7. 8-Point Visual QA Checklist
- [ ] **Archival Atmosphere**: Parchment grain + vignette + layered watercolor mist/sea reflections present?
- [ ] **Historical Accuracy**: Ship rigs, architecture silhouettes, maps, and dates match the era?
- [ ] **Continuous Living Motion**: Water shimmers, sails sway, compass turns, routes draw progressively, camera slowly pushes in?
- [ ] **Font Hierarchy**: `Playfair Display` headlines/captions, `Plus Jakarta Sans` metadata, `Kalam` map notes only?
- [ ] **Color Harmony**: Warm ivory/sepia ink with burnished gold (`#E4B856`) and cinnabar (`#C85A32`) accents — no neon clash?
- [ ] **Signature Devices**: Animated map route, compass rose, wax seal, or 45° callout pins cleanly integrated?
- [ ] **High Contrast**: Serif captions (`#F6EFE0` or `#2A1F14` with subtle halo) effortlessly readable at phone size?
- [ ] **Zero Overlap**: Map labels, ship masts, and `#gerak-captions` (`bottom: 13%`) completely clear of each other?
