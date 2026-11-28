# Visual QA Rubric (`gerak_preview_frames`)

**Every scene MUST be inspected via `gerak_preview_frames` before moving on.** Look at all 3 rendered PNGs (25%, 60%, 95% of scene duration) like a strict motion-design creative director.

## The 7-Point Studio Pass/Fail Checklist

1. **Thumbnail Test (Instant Readability at Phone Size)**
   - Can you understand the scene's topic in under 1 second at 360 px width?
   - Is there ONE unmistakable hero subject occupying ~30–50% of the visual focus area?
   - **Fail → Fix**: Scale hero up, remove cluttering secondary props, or redraw a sharper custom SVG via `gerak_import_svg`.

2. **Object Craftsmanship (Zero Clip-Art Tolerance)**
   - Does the hero object have rich gradients, shading, rim highlights, and believable silhouette details?
   - Are character limbs attached smoothly at shoulders (never floating detached pills)?
   - **Fail → Fix**: Redraw the prop using `./references/svg-artbook.md` and swap `assetId` via `gerak_edit_scene`.

3. **Typography Legibility & Hierarchy**
   - Is every word crisp and instantly legible against the background (no dark-on-dark shadows turning text into a blob, no text colliding with the hero or top/bottom safe edges)?
   - Is ONE keyword accented with `==keyword==`? Are headlines concise (≤ 7 words)?
   - **Fail → Fix**: Shorten copy, adjust `transform.y`, switch treatment to `clean-bold`/`chunky-sticker`/`gold-metal`, or darken/lighten backdrop behind text.

4. **Depth & Atmospheric Polish (≥ 3 Planes)**
   - Do you clearly see **Far** (`sceneKit` sky/mountains + fog/glow) → **Mid** (hero with `shadow` + `rimLight`) → **Near** (foreground typography/callouts)?
   - **Fail → Fix**: Add a `sceneKit`, `lighting` preset, `atmosphere`, and `shadow: { kind: "drop", ... }` on the hero.

5. **Visible Motion Across the Scene (No Dead Frames)**
   - Compare Frame 1 (25%), Frame 2 (60%), and Frame 3 (95%): did something meaningfully progress or animate (camera push-in, `partMotion` sway/spin/wave, route drawing, face blinking/talking, callout sweep)?
   - **Fail → Fix**: Add `partMotion`, animated `route` pointers (`drawProgress`), `ambient` particles/clouds/waves, or stronger camera drift (4–6%).

6. **Layout Balance & Safe Area**
   - On `9:16` Shorts/Reels, leave top ~12% and bottom ~18% clear of critical text (platform UI chrome overlaps those bands).
   - No unintended overlap between text boxes, face rigs, and props.

7. **Zero Technical Glitches**
   - Zero magenta `#FF00FF` fallback colors, zero dashed missing-asset boxes, zero clipped strokes at SVG edges.

## Iteration Discipline
- Fix all issues found in ONE `gerak_edit_scene` (or `gerak_write_scene` with `sceneId`) call, then call `gerak_preview_frames` again to confirm.
- 2–3 rounds per scene is normal; once all 7 points pass cleanly, move to the next scene.
