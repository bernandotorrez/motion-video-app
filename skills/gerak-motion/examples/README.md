# Golden Example Scenes

One finished, QA-passed scene per newer style, all on the same topic (the water cycle) so the styles can be compared side by side. Each file registers a pure `(ctx, t, G)` frame function:

```js
window.GERAK_EXAMPLES['soft-3d'](ctx, t); // draws one 1080×1920 frame at time t (seconds)
```

| File | Style key | What to copy |
|---|---|---|
| `soft-3d.js` | `soft-3d` | studio sweep, one light rig, clay character, depth of field, pills |
| `flat-cartoon.js` | `flat-cartoon` | one palette, two-tone shapes, presenter character, dashed arrows, tags |
| `line-art.js` | `line-art` | artist drawing order, offset colour pass, hatching, handwritten notes |
| `halftone-print.js` | `halftone-print` | riso 2-ink print, bare-paper headline, arched art window |
| `pixel-16bit.js` | `pixel-16bit` | parallax planes, outlined sprites, rain, HUD + stage card |
| `ink-silhouette.js` | `ink-silhouette` | sky wash, ridges + mist, lake reflection, heron pose |
| `vintage-comic.js` | `vintage-comic` | 3-panel page, Ben-Day tints, one burst, narration + balloon |
| `pixel-8bit.js` | `pixel-8bit` | 3 parallax hill planes, item blocks, level card, score HUD |
| `lowpoly-90s.js` | `lowpoly-90s` | island diorama, water through a lake hole, clouds + rain, chrome title |

Rules: copy the structure, never the topic or the characters. Load the fonts listed in each file's header (same as `references/styles.md`). Keep the caption band (`bottom: 13%`) free of key text.
