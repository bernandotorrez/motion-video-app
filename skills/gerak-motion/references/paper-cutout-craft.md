# Paper-Cutout Craft Playbook (`paper-cutout`)

Read this before building any `paper-cutout` video. The goal: tactile handmade paper-theater stop-motion magic — every character and prop looks physically cut from thick colored cardstock with crisp off-white die-cut borders, pinned together with tiny brass brads, and lit by a warm theatrical spotlight casting dramatic shadows onto corrugated kraft cardboard.

---

## 1. Craft-Table Prop Sheet First

Before writing code, document the layered paper-theater props in a top comment block:

```js
/*
 * PAPER-CUTOUT CRAFT SHEET: <topic>
 * Stage Backdrop: Warm kraft cardboard (#4A3728 -> #3A2A1E) OR Cream cardstock (#FFF8EB) + paper fibers
 * Cutout Layer Stack (back -> front):
 *   Layer 0: Kraft wall + subtle vertical paper grain + dark cast silhouette shadows
 *   Layer 1: Theatrical warm spotlight cone (gfx.drawSpotlight)
 *   Layer 2: Cutout scenery hills / clouds / props (filter="url(#paper-cutout)")
 *   Layer 3: Articulated hero puppet with brass-brad pivot joints + .boil stop-motion wobble
 *   Layer 4: Die-cut title tiles + Fredoka 2-tone captions
 */
```

---

## 2. Tactile Paper-Craft Rules (Non-Negotiable!)

1. **Die-Cut Off-White Paper Border + Lift Shadow**:
   - Call `GerakStudio.gfx.ensurePaperFilters()` once during init.
   - Wrap EVERY cutout SVG character/prop group with `filter="url(#paper-cutout)"` (adds a crisp `7px` `#FFFDF7` die-cut sticker edge + physical offset drop shadow!) OR draw a manual `stroke="#FFFDF7" stroke-width="10" stroke-linejoin="round"` outer silhouette behind the colored paper shapes.
2. **Warm Kraft / Cardstock Texture**:
   - Paint the stage with `gfx.drawParchmentGrain(ctx, { opacity: 0.10, tint: '#F5E6C8', fibers: 150 })` + vertical cardboard rib stripes (`rgba(0,0,0,0.06)`).
3. **Volumetric Spotlight + Cast Silhouette Shadow**:
   - Render `gfx.drawSpotlight(ctx, { x0: 540, y0: -40, x1: 540, y1: 1560, spread: 340, color: 'rgba(255,240,195,0.22)' })`.
   - Duplicate the hero SVG silhouette behind and offset (`translate(28, 22)`, `fill="rgba(18, 12, 8, 0.36)"`, `filter: blur(8px)`) so the paper puppet casts a real shadow onto the kraft wall!
4. **Brass-Brad Articulated Joints (Paper Puppet Physics)**:
   - Every moving wing, arm, jaw, tail, or wheel rotates around an explicit pivot point marked with a tiny 2-ring metallic **brass brad** (`#D97706` outer ring + `#FDE68A` specular dot, `r = 6`).
   - Combine with `.boil` (6 fps) and stepped/snappy stop-motion pacing (`Math.floor(t * 12) / 12` for puppet poses or crisp `ease.outBack` pops) so it feels like real stop-motion animation!
5. **Cutout Tile Typography**:
   - Lock `'Fredoka', sans-serif` (700) for display titles and `#gerak-captions`, and `'Plus Jakarta Sans', sans-serif` (700) for short tags.
   - Style hero badge tags as slightly tilted (`rotate(-2deg)`) die-cut paper cards (`#FCD966`, `#E85D3F`, `#7DE2B8`, `#93C5FD`) with a `#FFFDF7` border and drop shadow.

---

## 3. Skeleton

```js
const { gfx, seg, ease } = GerakStudio;

// Inject #paper-cutout and #paper-grain SVG filters once
gfx.ensurePaperFilters({ border: 7, borderColor: '#FFFDF7', shadowBlur: 10, shadowDx: 6, shadowDy: 10 });

function onFrame(t) {
  ctx.fillStyle = '#433123';
  ctx.fillRect(0, 0, 1080, 1920);
  gfx.drawParchmentGrain(ctx, { seed: 7, opacity: 0.10, tint: '#F5E6C8', fibers: 150 });
  gfx.drawSpotlight(ctx, { x0: 540, y0: -60, x1: 540, y1: 1580, spread: 330 });

  // Articulated wing/limb pivoting around its brass-brad fastener
  const flap = Math.sin(t * 7.5) * 18;
  wingEl.setAttribute('transform', `rotate(${flap.toFixed(1)} 480 920)`);
  shadowWingEl.setAttribute('transform', `rotate(${flap.toFixed(1)} 480 920)`);

  // Pop-in paper cutout card
  const pop = seg(t, 0.5, 0.55, ease.outBack);
  titleCardEl.style.transform = `translateY(${((1 - pop) * 40).toFixed(1)}px) rotate(-2deg) scale(${pop.toFixed(3)})`;
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Flat vector shapes with NO white die-cut paper border and NO drop shadow (looks like generic 2D, not paper cutout).
- Missing spotlight cone or cast silhouette shadow on the background cardboard.
- Detaching limbs during rotation because `rotate(angle cx cy)` wasn't centered on the brass-brad pivot coordinate.
- Using cold sci-fi monospace HUD grids (`JetBrains Mono`) inside a warm handmade paper theater.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Die-Cut Borders**: Every cutout character/prop has a crisp `#FFFDF7` paper edge (`#paper-cutout`) and drop shadow?
- [ ] **Kraft & Fiber Texture**: Background shows warm cardboard/paper grain — never flat solid color?
- [ ] **Spotlight & Wall Shadow**: Warm spotlight beam + dark cast silhouette shadow clearly visible behind hero?
- [ ] **Brass-Brad Pivots**: Moving limbs/wings/parts hinge cleanly around visible brass-brad fasteners without detaching?
- [ ] **Stop-Motion Charm**: `.boil` + playful `outBack` pops + tilted paper tag tiles feel tactile and lively?
- [ ] **Strict Font Lock**: Only `Fredoka` (headlines/captions) + `Plus Jakarta Sans` (labels/tags)?
- [ ] **High Contrast**: Text on tilted cutout tiles and `#gerak-captions` sharply readable against kraft/cream backdrop?
- [ ] **Zero Overlap**: Cutout props, title tiles, and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins with clean breathing room?
