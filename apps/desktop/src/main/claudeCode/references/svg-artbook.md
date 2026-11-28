# Studio SVG Artbook (`gerak_import_svg`)

When `gerak_search_library` does not have the exact hero subject, draw a bespoke SVG and import it via `gerak_import_svg`. **Never settle for primitive 5-shape clip-art.**

## Non-Negotiable Visual Craft Standard
Every custom hero SVG MUST include all 5 layers of polish:

1. **Generous ViewBox & Organic Silhouette**
   - Use `viewBox="0 0 280 280"` or `"0 0 360 320"` with ~8% breathing margin and **no solid background rectangle**.
   - Shape organic subjects with smooth cubic/quadratic Beziers (`C`, `Q`), never stiff raw rectangles or spiky triangles.
   - Characters/animals MUST have **shoulder-integrated curved limbs** (never detached floating pill shapes!).

2. **Multi-Stop Gradients with Globally Unique IDs**
   - Put `<linearGradient>` / `<radialGradient>` inside `<defs>` using a short unique prefix per SVG (e.g., `car1-body`, `car1-glass`, `dino2-skin`) so inline SVGs never collide in DOM.
   - Bind core colors to theme tokens `var(--p-primary)`, `var(--p-accent)`, `var(--p-accent2)`, `var(--p-surface)`, `var(--p-ink)`, `var(--p-outline, #1E1B4B)` so switching themes stays harmonious; use curated highlight/shadow stops for luminous realism.

3. **3-Tone Volume Shading + Rim Highlight**
   - **Base**: radial or directional linear gradient fill.
   - **Shadow crescent/facet**: darker curved overlay along the unlit edge (`opacity="0.22..0.34"`).
   - **Specular rim highlight**: crisp bright arc or highlight pill along the top-left lit edge (`stroke="#FFFFFF"` or `var(--p-ink)` at `opacity="0.65..0.85"`).

4. **Genre-Defining Secondary Details**
   - **Historical / Nusantara**: stitched inner border (`stroke-dasharray="5 3"`), wood planks/battens, rigging lines, geometric tumpal triangles, glowing amber lanterns.
   - **Kawaii / Explainer**: crater shadow rims, glossy double-highlight eyes, rosy blush ellipses, hand-drawn callout rings, tiny 4-point sparkles.
   - **Paper-Cutout Collage**: outer jagged white die-cut paper border (`stroke="#FFFDF7" stroke-width="10"` behind main art) + tiny 3D-shaded brass brad pin at pivot joints.
   - **Science / Anatomy**: soft inner radial glow, translucent overlapping lobes, delicate branching vessels/fibers, subtle specular sheen.
   - **Vehicles / Machines**: tinted sloped glass with reflection stripe, spoked wheels (`part-wheel-front`, `part-wheel-back`), warm translucent headlight beam cone, panel seams.

5. **Articulated `part-*` Groups with Exact `data-pivot`**
   - Wrap every independently animated sub-element in `<g id="part-<name>" data-pivot="x,y">` (fractions `0..1` of that group's bounding box):
     - Sails / trees / limbs anchored at bottom: `data-pivot="0.5,0.92"`
     - Flags / ribbons anchored on left pole: `data-pivot="0.1,0.5"`
     - Wheels / propellers / sun rays / compass needles: `data-pivot="0.5,0.5"`
     - Waving arms anchored at shoulder: `data-pivot="0.2,0.82"`
   - Then drive those parts in `gerak_write_scene` with `partMotion` (`sway`, `bob`, `wave`, `spin`, `flap`, `flicker`).

## Hard Safety Rules (Validated by `gerak_import_svg`)
- Allowed SVG tags only: `svg`, `g`, `defs`, `path`, `circle`, `ellipse`, `rect`, `line`, `polyline`, `polygon`, `linearGradient`, `radialGradient`, `stop`, `clipPath`, `mask`.
- **Forbidden**: `<script>`, `<style>`, `<foreignObject>`, `<image>`, `<use>`, `<filter>`, `<animate>`, `<set>`, `<text>`, `on*` event attributes, external URLs. (The engine renders text, rim lights, shadows, and hand-drawn line boil automatically.)
- Keep file size well under 40 KB and under 400 primitives — clean Bezier craftsmanship beats bloated noisy exports.
