# Vintage Comic Craft Playbook (`vintage-comic`)

Read this before building any `vintage-comic` video. The goal: a 1950s–60s comic book page come to life. Heavy ink panel borders, Ben-Day dot tints, yellowed newsprint, bold action bursts with sound-effect lettering, narration boxes, speech balloons, and dramatic panel-by-panel pacing.


**Golden Example (start here)**: open `examples/vintage-comic.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `comic.focusLines()` manga/comic speed focus lines (flicker at 8 fps), `comic.agePaper()` yellowed edges + crease + grain
- Inked shapes: stroke at double width first, then fill, so overlapping sub-shapes merge into one clean silhouette

---

## 1. Comic Page Layout Sheet First

```js
/*
 * VINTAGE COMIC PAGE: <topic>
 * Paper: aged newsprint #F2E6C9 + gfx.drawParchmentGrain (opacity 0.08)
 * Ink: #16141A (borders 8–10 px, outlines) | Spot colours: #E5302C red, #FFD23A yellow, #2F80C9 blue, #F6A6B2 pink
 * Page grid (9:16): panel A (70,120,940,760) → panel B (70,940,940,820); gutters 40–60 px
 * Panel beats: A = establishing + narration box, B = reaction + speech balloon, then BOOM burst
 */
```

---

## 2. Comic Rules (Non-Negotiable!)

1. **Panels Drive the Story**:
   - Build every scene as 1–3 panels with `GerakStudio.comic.panel(ctx, { x, y, w, h, tilt, progress, draw: (c) => { ... } })`. Content inside `draw` is clipped to the panel. Tilt panels slightly (±0.01–0.02 rad) for energy.
   - Reveal panels one after another (`progress` staggered 0.3–0.6 s) like reading a page.
2. **Ben-Day Dots Everywhere**:
   - Panel backgrounds and skin/sky tints use `print.screenTone(c, { x, y, w, h, color, r, cell })` over a lighter base colour. For painted backgrounds, use `print.halftone(..., { mode: 'duotone' })`.
3. **Action Lettering**:
   - Key moments get `comic.burst()` + `comic.sfx({ text: 'BOOM!' })` (also `ZAP!`, `WHOOSH!`, `KRAK!`, or Indonesian `DUAR!`, `WUSH!`). Max one burst per scene.
   - Speed lines: `GerakStudio.speedLines()` inside a panel for fast motion.
4. **Narration & Dialogue**:
   - Narration in `comic.captionBox()` (yellow box, uppercase) at a panel's top-left corner. Dialogue with `cartoon.drawSpeechBubble(c, { ..., font: '64px "Bangers"', stroke: '#16141A' })`.
5. **Ink Characters**:
   - Characters have thick black outlines (6–10 px), flat spot colours, and dot-tinted skin. Dramatic angles: close-ups, low angles, pointing poses.
   - Original characters only; never draw known superheroes, villains or publisher logos.
6. **Typography**:
   - `'Bangers', cursive` (400) for titles, sound effects, balloons and `#gerak-captions`; `'Comic Neue', sans-serif` (700, uppercase) for narration boxes and labels.

---

## 3. Skeleton

```js
const { comic, print, cartoon, gfx, seg } = GerakStudio;

function onFrame(t) {
  ctx.fillStyle = '#F2E6C9'; ctx.fillRect(0, 0, 1080, 1920);
  comic.panel(ctx, { x: 70, y: 120, w: 940, h: 760, tilt: -0.012, progress: seg(t, 0, 0.5), draw: (c) => {
    c.fillStyle = '#5FB0E5'; c.fillRect(70, 120, 940, 760);
    print.screenTone(c, { x: 70, y: 120, w: 940, h: 760, color: '#2F80C9', r: 4, cell: 16 });
    comic.burst(c, { x: 540, y: 500, r: 300, spikes: 16, progress: seg(t, 0.4, 0.5), t });
    comic.sfx(c, { text: 'BOOM!', x: 540, y: 500, size: 190, fill: '#E5302C', progress: seg(t, 0.55, 0.5) });
  } });
  comic.captionBox(ctx, { x: 100, y: 90, w: 520, text: 'Meanwhile, deep in the lab…', progress: seg(t, 0.2, 0.4) });
  gfx.drawParchmentGrain(ctx, { opacity: 0.08, tint: '#6B5B45' });
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Clean white backgrounds with no dots or paper (looks like modern vector art).
- Thin or missing panel borders.
- Multiple bursts and sound effects per scene (visual noise).
- Modern gradients, glows or 3D shading.
- Any recognisable superhero, publisher character or logo.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Panel Layout**: Scenes told in bordered panels revealed in reading order?
- [ ] **Ben-Day Dots**: Visible dot tints on backgrounds and skin?
- [ ] **Aged Paper**: Newsprint colour and grain?
- [ ] **Action Lettering**: One strong burst + sound effect at the key moment?
- [ ] **Narration & Balloons**: Yellow caption boxes and inked speech balloons?
- [ ] **Strict Font Lock**: Only `Bangers` (titles/SFX/balloons/captions) + `Comic Neue` (narration/labels)?
- [ ] **High Contrast**: Lettering outlined and readable; `#gerak-captions` clear?
- [ ] **Zero Overlap**: Panels, balloons and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
