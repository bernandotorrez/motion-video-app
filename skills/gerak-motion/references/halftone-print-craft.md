# Halftone Print Craft Playbook (`halftone-print`)

Read this before building any `halftone-print` video. The goal: everything looks printed on paper with a real dot screen, like a vintage poster, risograph zine or old magazine. Four-colour (CMYK) or duotone dots at classic screen angles, slightly misregistered plates, warm paper grain, and bold condensed poster type.


**Golden Example (start here)**: open `examples/halftone-print.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `mode: 'riso'` with `print.risoInks.pinkBlue` / `pinkBlueYellow` / `tealOrange` / `greenRed` (2–3 spot drums)
- `texture` (0.1–0.2) uneven ink take-up per dot, `print.grain()` paper grain
- Poster layout: bare paper at the top for the headline, art inside an arched or framed window, registration marks

---

## 1. Print Job Sheet First

Before writing code, define the print job in a top comment block:

```js
/*
 * HALFTONE PRINT JOB: <topic>
 * Mode: 'cmyk' (full colour poster) | 'duotone' (key + one spot ink, riso zine) | 'mono' (newspaper)
 * Paper: #F3EBD7 (cream) | Screen: cell 13–18 px | Misregister: 1.5–2.5 px | Press wobble: 1–1.5
 * Scene art: painted in FULL COLOUR into print.source(), then re-printed with print.halftone()
 * Crisp layer on top (NOT halftoned): headline type, small labels, captions
 */
```

---

## 2. Print Rules (Non-Negotiable!)

1. **Paint in Colour, Print in Dots**:
   - Each frame: `const src = GerakStudio.print.source(ctx, { scale: 3 })`, paint the whole scene into `src.ctx` in normal stage coordinates (big gradients, soft shapes, bold silhouettes work best), then `print.halftone(ctx, src, { mode, cell, misregister, wobble, t })`.
   - Big smooth gradients are where halftone shines: suns, skies, glowing objects, portraits in light.
2. **Real Screen Angles**:
   - Keep the built-in angles (C 15°, M 75°, Y 0°, K 45°). Never rotate the screen per frame; it causes moiré flicker.
3. **Imperfect Press**:
   - `misregister: 1.5–2.5` keeps the plates slightly apart; `wobble: 1–1.5` adds a slow press drift with `t`. Finish with `gfx.drawParchmentGrain(ctx, { opacity: 0.07, tint: '#6B5B45' })`.
4. **Crisp Type on Top**:
   - Headlines are drawn AFTER the halftone, with `ctx.globalCompositeOperation = 'multiply'` so the ink sits into the paper.
   - Flat colour blocks (badges, stripes) can use `print.screenTone()` for an even Ben-Day tint.
5. **Motion That Suits Paper**:
   - Slow push-ins and parallax of the painted layers (the dots stay fixed on the paper while the image moves under them, which looks great).
   - Transitions: a paper slide (whole frame slides up like a new sheet) or a wipe of solid ink colour.
   - Keep `cell` constant within a video.
6. **Typography**:
   - `'Anton', sans-serif` (400) for headlines and `#gerak-captions`, `'Space Mono', monospace` (700) for dates, labels and numbers.

---

## 3. Skeleton

```js
const { print, gfx } = GerakStudio;

function onFrame(t) {
  const src = print.source(ctx, { scale: 3 });
  const c = src.ctx;
  const sky = c.createLinearGradient(0, 0, 0, 1920);
  sky.addColorStop(0, '#FFC94A'); sky.addColorStop(1, '#F25C54');
  c.fillStyle = sky; c.fillRect(0, 0, 1080, 1920);
  const sun = c.createRadialGradient(540, 820, 20, 540, 820, 330);
  sun.addColorStop(0, '#FFF6D8'); sun.addColorStop(1, '#FF7A3D');
  c.fillStyle = sun; c.beginPath(); c.arc(540, 820 - t * 6, 300, 0, Math.PI * 2); c.fill();

  print.halftone(ctx, src, { cell: 15, mode: 'cmyk', misregister: 2.2, wobble: 1.2, t });
  gfx.drawParchmentGrain(ctx, { opacity: 0.07, tint: '#6B5B45' });

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.font = '170px Anton'; ctx.textAlign = 'center'; ctx.fillStyle = '#1D1B22';
  ctx.fillText('HALFTONE', 540, 380);
  ctx.restore();
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Halftoning the text (it becomes unreadable). Text always stays crisp on top.
- Tiny cells (< 10 px) that read as noise on a phone, or huge cells (> 24 px) that destroy the image.
- Pure white backgrounds; always a paper colour.
- Busy, detailed scene art; halftone needs big simple shapes and smooth gradients.
- Rotating or rescaling the dot screen over time.

---

## 5. 8-Point Visual QA Checklist
- [ ] **True Dot Screen**: Scene art is visibly made of halftone dots at classic angles?
- [ ] **Imperfect Press**: Slight plate misregistration and paper grain visible?
- [ ] **Paper Base**: Cream paper colour, never pure white or pure black?
- [ ] **Bold Simple Art**: Big shapes and smooth gradients that read well as dots?
- [ ] **Crisp Type**: Headlines and labels sharp, multiplied into the paper?
- [ ] **Strict Font Lock**: Only `Anton` (headlines/captions) + `Space Mono` (labels)?
- [ ] **High Contrast**: `#gerak-captions` and headlines readable over the dot pattern?
- [ ] **Zero Overlap**: Art, type and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
