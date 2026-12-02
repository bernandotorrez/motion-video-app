# Cute Cartoon & Expressive Character Craft Playbook (`cute-cartoon`)

Read this before building any `cute-cartoon` video. The goal: lively, adorable Saturday-morning / chibi character animation with bouncy squash-and-stretch physics, real voiceover lip-sync, blinking expressive eyes, thick rounded cartoon ink outlines, pop-in speech bubbles, and floating emotion FX — NEVER stiff static clipart!

---

## 1. Character & Cast Sheet First

Before writing code, document the mascot & cast proportions in a top comment block:

```js
/*
 * CUTE CARTOON CAST SHEET: <topic>
 * Mascot / Cast: <e.g., Bimo the Chibi Astronaut / Koko the Curious Cat>
 * Chibi Proportions:
 *   - Head = 48–55% of total height (oversized rounded head, soft chubby cheeks)
 *   - Eyes = large glossy ovals with 2 white catchlight dots + curved blink arcs
 *   - Blush = soft coral ovals (#FDA4AF, opacity 0.65) under outer eye corners
 *   - Hands & Feet = simple rounded mittens/paws (no stiff stick fingers)
 * Consistent Ink Line: stroke="#1E1B4B" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"
 * Expressions across Scenes: happy -> curious -> surprised -> proud -> oops
 * Palette Mode: "sunny-candy" OR "cozy-pastel"
 */
```

---

## 2. Two Vibrant Cartoon Palettes

- **Sunny Candy Meadow** (fun facts, kids science, daily habits, upbeat promos):
  - Sky: `#38BDF8` → `#BAE6FD` → `#E0F2FE` with puffy thick-ink clouds `#FFFFFF`
  - Rolling Hills: `#4ADE80` → `#22C55E` with cute wildflowers `#FDE047` / `#FB7185`
  - Accents: Butter yellow `#FDE047`, strawberry coral `#FB7185`, lavender `#A78BFA`
  - Ink Outline (MANDATORY): `#1E1B4B` (deep indigo, softer and richer than pure black!)
- **Cozy Pastel Studio / Room** (stories, life tips, food/UMKM, cozy explanations):
  - Backdrop: `#FFF7ED` → `#FFEDD5` with subtle radial sunburst (`cartoon.drawSunburst`)
  - Props & Tiles: Peach `#FDBA74`, sky `#7DD3FC`, mint `#6EE7B7`, lavender `#C4B5FD`
  - Ink Outline: `#1E1B4B` (`stroke-width="5"`)

---

## 3. Thick-Ink Cartoon Craft & Living Character Acting

Every cartoon character MUST feel alive at every second `t` using `GerakStudio.cartoon`:
1. **Squash & Stretch (`cartoon.squash(t, period, amp)`)**:
   - Anchor the character's feet at `(cx, groundY)` and apply `translate(cx, groundY + ty) scale(sx, sy) translate(-cx, -groundY)` so bounces preserve volume!
2. **Blinking Expressive Eyes (`cartoon.blink(t, interval, dur)`)**:
   - Scale eye groups vertically by `blink(t)` around eye center `y`, or crossfade to a cute curved happy-arc `<path>` when `blink < 0.2`.
3. **Voiceover-Synced Lip-Sync (`cartoon.mouthOpen(t, TIMINGS.words)`)**:
   - Drive the character's mouth height/shape directly from `TIMINGS.words`! When `open > 0.05`, open a happy rounded D-mouth with pink tongue; when silent, show a cute `ω` / smile curve.
4. **Thick Ink + 2-Tone Shading + Glossy Highlight + `.boil`**:
   - Base fill + 1 shadow crescent along bottom/right (`rgba(30,27,75,0.14)`) + 1 glossy white specular pill (`opacity="0.7"`) + `.boil` class (6 fps subtle hand-drawn wobble).
5. **Comic Speech Bubbles, Sunburst & Emotion FX**:
   - Pop-in bubbles with `cartoon.drawSpeechBubble(ctx, { x, y, tailX, tailY, text, progress })` timed right to key phrases!
   - Floating emotion reactions with `cartoon.drawReactionFx(ctx, { kind: 'sparkle' | 'sweat' | 'idea' | 'heart' | 'music', ... })`.
   - Rotating joyful `cartoon.drawSunburst(ctx, { t })` behind big punchline / celebration moments.

---

## 4. Strict Typography Lock

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Nunito:wght@700;800&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Display Titles, Speech Bubbles & 2-Tone Captions: `'Baloo 2', 'Fredoka', sans-serif` (800 ExtraBold, crisp dark-indigo outline or drop shadow)
  - Comic Badges & Micro Tags: `'Nunito', sans-serif` (800)

---

## 5. Skeleton

```js
const { cartoon, seg, ease } = GerakStudio;

function onFrame(t) {
  ctx.fillStyle = '#38BDF8';
  ctx.fillRect(0, 0, 1080, 1920);

  // 1. Joyful rotating comic sunburst behind the hero
  cartoon.drawSunburst(ctx, { cx: 540, cy: 940, r: 1100, rays: 14, t, speed: 0.16 });

  // 2. Squash & stretch bounce anchored at character feet (540, 1260)
  const { sx, sy, ty } = cartoon.squash(t, 0.72, 0.09);
  heroEl.setAttribute('transform', `translate(540 ${(1260 + ty).toFixed(1)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(-540 -1260)`);

  // 3. Deterministic eye blink & voiceover-synced mouth
  const eyeScaleY = Math.max(0.08, cartoon.blink(t, 3.1, 0.14));
  eyesEl.setAttribute('transform', `translate(0 ${(680 * (1 - eyeScaleY)).toFixed(1)}) scale(1 ${eyeScaleY.toFixed(3)})`);

  const talk = cartoon.mouthOpen(t, TIMINGS.words);
  mouthOpenEl.setAttribute('transform', `translate(0 ${(755 * (1 - Math.max(0.15, talk))).toFixed(1)}) scale(1 ${Math.max(0.15, talk).toFixed(3)})`);
  mouthOpenEl.style.opacity = talk > 0.05 ? '1' : '0';
  mouthSmileEl.style.opacity = talk > 0.05 ? '0' : '1';

  // 4. Pop-in comic speech bubble & floating emotion FX
  cartoon.drawSpeechBubble(ctx, {
    x: 540, y: 470, w: 460, h: 140, tailX: 500, tailY: 640,
    text: 'Kok bisa gitu ya?!', progress: seg(t, 0.8, 0.45),
  });
  cartoon.drawReactionFx(ctx, { kind: 'idea', x: 760, y: 690, t, progress: seg(t, 1.4, 0.5) });
}
```

---

## 6. Anti-Patterns (Fail QA Immediately)
- Stiff puppet with completely frozen eyes and mouth while narration speaks.
- Thin 1px hairline strokes or muddy dark grays instead of bold `#1E1B4B` (`4–6px`) rounded cartoon ink outlines.
- Mixing futuristic `JetBrains Mono` or formal `Playfair Display` into a cute cartoon world.
- Speech bubble tail pointing nowhere near the speaker's head/mouth, or overlapping the `#gerak-captions` zone (`bottom: 13%`).

---

## 7. 8-Point Visual QA Checklist
- [ ] **Chibi Charm & Consistent Proportions**: Mascot keeps exact head-to-body ratio, rosy cheeks, and glossy eyes across every scene?
- [ ] **Thick Ink & 2-Tone Shading**: Every character and prop has bold `#1E1B4B` rounded outlines, shadow plane, glossy highlight, and `.boil`?
- [ ] **Living Acting**: Squash-and-stretch bounce, blinking eyes, and real voiceover lip-sync active throughout?
- [ ] **Comic Storytelling FX**: Speech bubbles (`drawSpeechBubble`), emotion icons (`drawReactionFx`), and sunbursts cleanly timed to beats?
- [ ] **Vibrant Harmonious Palette**: Cheerful high-key colors (Sunny Candy or Cozy Pastel) with clear figure-ground separation?
- [ ] **Strict Font Lock**: Only `Baloo 2` (titles, bubbles, captions) + `Nunito` (tags)?
- [ ] **Caption Safe Zone**: `#gerak-captions` at `bottom: 13%` (9:16) with high contrast and clean spacing?
- [ ] **Zero Overlap**: Speech bubbles, reaction icons, headlines, and captions never collide with the mascot's face or each other?
