# Pixel Art Craft Playbook (`pixel-8bit` & `pixel-16bit`)

Read this before building any `pixel-8bit` or `pixel-16bit` video. The goal: a convincing retro game look where every pixel sits on a real grid, colours come from a fixed console-style palette, and motion steps at a low frame rate. Two flavours:

| | `pixel-8bit` (8-bit Sprite) | `pixel-16bit` (16-bit Pixel) |
|---|---|---|
| Grid | `scale: 8` (135×240 px) | `scale: 4` (270×480 px) |
| Palette | `'eightBit'` (16 colours) or `'handheld'` (4 greens) | `'sixteenBit'` (32 colours) |
| Dither | `0` (flat colour blocks) | `0.4–0.7` (smooth gradient skies) |
| Motion step | `pixel.step(t, 10)` | `pixel.step(t, 15)` |
| Finish | crisp, no scanlines | `pixel.scanlines()` light CRT |
| Art | flat sprites, 1-colour sky, tile floors | gradient skies, parallax ridges, detailed sprites |


**Golden Example (start here)**: open `examples/pixel-8bit.js` and `examples/pixel-16bit.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `pixel.art` — original sprite library: `heart`, `coin` / `coinMid` / `coinEdge` (spin frames), `star`, `droplet`, `cloud`, `bush`, `pine` (colours from `pixel.artColors`)
- `pixel.sprite(..., { outline: '#0E0F1F' })` — 1-pixel dark outline, the 16-bit look

---

## 1. Level Design Sheet First

```js
/*
 * PIXEL LEVEL SHEET: <topic>  (flavour: 8-bit | 16-bit)
 * Grid: pixel.buffer(ctx, { scale: 8 }) | Palette: 'eightBit' | Dither: 0
 * Sprites (ASCII rows, original designs only): hero (10×12), coin (4×4, 2 frames), cloud (8×4)
 * Tiles: ground 8×8 at px 16 | Parallax: clouds 0.2×, hills 0.5×, ground 1×
 * HUD: score / level text in Press Start 2P, drawn crisp AFTER pixel.present
 */
```

---

## 2. Pixel Rules (Non-Negotiable!)

1. **Draw Into the Low-Res Buffer**:
   - Every frame: `const buf = GerakStudio.pixel.buffer(ctx, { scale })`, draw the whole scene into `buf.ctx` using normal stage coordinates, then `pixel.present(ctx, buf, { palette, dither })`. The palette snap removes every off-palette anti-aliased edge.
   - Any canvas helper works inside the buffer (`ink.ridge` for hills, gradients for skies, `iso.mesh` for 3D props). It all becomes pixel art.
2. **Sprites From ASCII Rows**:
   - Define sprites as string rows and draw with `pixel.sprite(buf.ctx, rows, { x, y, px, colors, anchor: 'bottom' })`. `px` must be a multiple of the buffer scale (8-bit: 8/16/24, 16-bit: 4/8/12/16).
   - Animate with frame swaps: `pixel.frame(t, 6–10, n)` picks walk / blink / spin frames.
   - **Original characters only**: never recreate a known game hero, enemy, item or level layout (no plumbers, hedgehogs, blue robots from famous series, etc.). Build your own robot, explorer, animal or object mascot.
3. **Stepped Motion**:
   - Use `pixel.step(t, fps)` for scrolling and movement and `pixel.snap(v, px)` for positions so nothing slides smoothly between pixels.
   - Jumps follow a parabola (`Math.max(0, Math.sin(t * 3)) * height`), coins bob 1–2 grid cells.
4. **Game-Language Storytelling**:
   - Map the topic to game beats: "LEVEL 1" title cards, a hero collecting the key facts as items, a progress bar as an HP/XP bar, a boss as the big problem, "STAGE CLEAR" for the conclusion.
   - Transitions: `pixel.wipe(ctx, p, { cell: 90 })` diamond wipe, or a hard cut on a beat.
5. **Crisp HUD and Type**:
   - Titles, HUD and labels are drawn AFTER `pixel.present` so they stay sharp. 8-bit: `'Press Start 2P', monospace` (400, sizes 40–72). 16-bit: `'Pixelify Sans', sans-serif` (700) for titles and `'VT323', monospace` for HUD numbers.
   - Use a thick dark outline (`strokeText`, lineWidth 10–14) behind HUD text.

---

## 3. Skeleton

```js
const { pixel } = GerakStudio;
const HERO = ['....yy....', '.....k....', '..kkkkkk..', '.kwwwwwwk.', '.kwkkkkwk.', '.kwkckcwk.', '.kwkkkkwk.', '.kwwwwwwk.', '..kooook..', '.kooyyook.', '..kk..kk..', '.kkk..kkk.'];
const COLORS = { k: '#22223B', w: '#F4F4F0', c: '#9BE7FF', o: '#FF8A3D', y: '#FFD447' };

function onFrame(t) {
  const ts = pixel.step(t, 10);
  const buf = pixel.buffer(ctx, { scale: 8 });
  const c = buf.ctx;
  c.fillStyle = '#4FA4F7'; c.fillRect(0, 0, 1080, 1920);
  c.fillStyle = '#2E9E48'; c.fillRect(0, 1536, 1080, 384);
  const jump = Math.max(0, Math.sin(t * 3)) * 260;
  pixel.sprite(c, HERO, { x: 380, y: pixel.snap(1536 - jump, 8), px: 12, anchor: 'bottom', colors: COLORS });
  pixel.present(ctx, buf, { palette: 'eightBit' });
  // crisp HUD after present
  ctx.font = '64px "Press Start 2P"'; ctx.textAlign = 'center';
  ctx.lineWidth = 12; ctx.strokeStyle = '#0B0B14'; ctx.strokeText('LEVEL 1', 540, 260);
  ctx.fillStyle = '#F4F4F0'; ctx.fillText('LEVEL 1', 540, 260);
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Smooth anti-aliased shapes or blurry upscaling (forgot `pixel.present`).
- Mixed pixel sizes (a sprite `px` that is not a multiple of the buffer scale).
- Smooth sub-pixel motion; everything must step on the grid.
- Recreating a famous game character, enemy, item, logo or level.
- Pixelated, unreadable captions (text belongs on top, crisp).

---

## 5. 8-Point Visual QA Checklist
- [ ] **One Grid**: Every pixel in the art is the same size and aligned?
- [ ] **Palette Lock**: All art colours come from the chosen palette (`present` applied)?
- [ ] **Stepped Motion**: Scrolling and sprites move in grid steps at a retro frame rate?
- [ ] **Original Sprites**: Hero and items are original designs?
- [ ] **Game Beats**: Level card, collect/HP metaphors, clear transitions?
- [ ] **Strict Font Lock**: 8-bit `Press Start 2P` only / 16-bit `Pixelify Sans` + `VT323` only?
- [ ] **High Contrast**: HUD text outlined and `#gerak-captions` sharply readable?
- [ ] **Zero Overlap**: Sprites, HUD and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
