# Ink Silhouette Craft Playbook (`ink-silhouette`)

Read this before building any `ink-silhouette` video. The goal: a cinematic, poetic look built from solid dark silhouettes against a glowing sky, like shadow-puppet theatre or a sunset painting. Layered ridges with atmospheric depth, a big sun or moon, tiny figures that tell the story through pose alone, and slow parallax that feels like a film.


**Golden Example (start here)**: open `examples/ink-silhouette.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `ink.mist()` haze bands between ridges, `ink.rays()` god rays, `ink.ripples()` water reflection streaks
- A lake mirroring the sky + one hero animal/figure whose pose reads in pure black

---

## 1. Atmosphere Sheet First

```js
/*
 * INK SILHOUETTE SHEET: <topic>
 * Sky: ink.wash top #FDE7C3 → bottom #D9573B | Sun/moon: x 540, y 980, r 210
 * Ridges (far → near, each darker and faster):
 *   L1 #B5483A offset t*10 | L2 #7A2E2A offset t*25 | L3 #2A1414 offset t*60 + trees
 * Foreground ink: #120808 (figures, props, ground strip)
 * Story beats told by silhouette pose: <beat 1>, <beat 2>, <beat 3>
 */
```

---

## 2. Silhouette Rules (Non-Negotiable!)

1. **Glowing Sky, Dark Foreground**:
   - `GerakStudio.ink.wash(ctx, { top, bottom, sun: { x, y, r } })` for every scene: sunset, dawn, moonlit night (`#1B2A4A → #5C6F9A` with a pale moon) or misty morning.
2. **Atmospheric Ridge Layers**:
   - At least 3 `ink.ridge(ctx, { y, amp, freq, seed, color, offset })` layers. Far layers: lighter, closer to the sky colour, slower `offset`. Near layers: almost black, faster. Add `trees: 6–10` on the nearest ridge for a forest line.
3. **Readable Silhouettes**:
   - Figures, animals, buildings and machines are solid dark shapes with a clear, readable outline. Pose must read in pure black: arms away from body, side profiles, clear gaps.
   - Use `ink.stroke` for thin parts (staffs, legs, wings, antennas, birds) so they taper naturally.
4. **Slow, Cinematic Motion**:
   - Parallax drift on every ridge (`offset: t * speed`), birds flapping (`Math.sin(t * 9) * 16` wing tip), a figure walking with a gentle bob, the sun slowly sinking.
   - Transitions: fade to the darkest ink colour, or a horizon pan that reveals the next scene.
5. **Light Accents Only**:
   - Allowed glows: windows, fireflies, lanterns, stars. Small, warm, and few.
6. **Typography**:
   - `'Cormorant Garamond', serif` (700 italic) for titles and `#gerak-captions`, `'Inter', sans-serif` (600, letter-spacing 0.12em, uppercase) for small labels.
   - Titles sit in the sky area, coloured with the darkest ink or the pale sun colour.

---

## 3. Skeleton

```js
const { ink } = GerakStudio;

function onFrame(t) {
  ink.wash(ctx, { top: '#FDE7C3', bottom: '#D9573B', sun: { x: 540, y: 980 + t * 4, r: 210, color: '#FFF4DC' } });
  ink.ridge(ctx, { y: 1180, amp: 260, freq: 0.0025, seed: 2, color: '#B5483A', offset: t * 10 });
  ink.ridge(ctx, { y: 1340, amp: 220, freq: 0.0035, seed: 5, color: '#7A2E2A', offset: t * 25 });
  ink.ridge(ctx, { y: 1520, amp: 180, freq: 0.005, seed: 9, color: '#2A1414', offset: t * 60, trees: 9, treeH: 150 });
  for (let i = 0; i < 5; i++) {
    const bx = 300 + i * 90 + t * 40, by = 640 + Math.sin(i * 1.3) * 60, f = Math.sin(t * 9 + i) * 16;
    ink.stroke(ctx, [[bx - 34, by - f], [bx, by + 6], [bx + 34, by - f]], { width: 7, color: '#2A1414', taper: [0.4, 0.4] });
  }
  ctx.fillStyle = '#120808'; ctx.fillRect(0, 1560, 1080, 360);
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Detailed interior shading on silhouettes (faces, clothing folds). Silhouettes are solid.
- Only one flat background layer with no atmospheric depth.
- Poses that merge into a blob (arms against body, front-facing figures).
- Bright saturated UI elements competing with the sky.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Glowing Sky**: Gradient sky with a sun, moon or light source?
- [ ] **Depth Layers**: 3+ ridges fading from sky colour to near-black?
- [ ] **Readable Poses**: Every silhouette reads clearly in solid dark?
- [ ] **Parallax**: Layers drift at different speeds, slow and cinematic?
- [ ] **Few Warm Lights**: Only small, purposeful glows?
- [ ] **Strict Font Lock**: Only `Cormorant Garamond` (titles/captions) + `Inter` (labels)?
- [ ] **High Contrast**: Text placed over sky areas with strong contrast?
- [ ] **Zero Overlap**: Figures, titles and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
