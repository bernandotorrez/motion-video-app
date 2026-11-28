# Custom Animated `code` Mechanisms Playbook

When `gerak_guide` indicates `type: "code"` is enabled, use **at most ONE** `code` element per scene for visual mechanisms that static SVGs + `partMotion` cannot express cleanly:
- Infinite horizontal **scrolling parallax strips** (night road + mountains + houses + utility poles + moving car, just like viral explainer hooks).
- **Physics & science simulations** (Rayleigh light scattering, orbital parallax geometry, cellular regeneration particles, sound/EM waves).
- **Precision mechanical cycles** (rotating spoked wheels, jet intake airflow streams, reciprocating pistons).

## Golden Rules for `type: "code"`
1. **100% Pure Function of Time (`api.t`, `api.p`, `api.frame`)**: never store module/global state; derive every coordinate from `api.t`, `api.p`, and `api.rand(i)`.
2. **Expose Tunable `props`**: put theme colors (`$primary`, `$accent`, `$accent2`, `$ink`) and key speeds/counts in `props` so users can tweak them in Gerak Studio's Inspector!
3. **Beat-Aware Entrance**: ease elements in over the first 15–20% of `api.p` (`api.ease.out(Math.min(1, api.p * 5))`), run smoothly, never jump abruptly.
4. **Never Draw Text Inside `code`**: theme fonts live outside the sandbox; place headlines and labels as regular `text` elements on top.
5. **High Visual Craft**: use `<linearGradient>`/`<radialGradient>` (SVG mode) or `createRadialGradient` (Canvas mode), layered depth opacity, glowing rim strokes, and optional quantized 6 fps micro-wobble (`const step = Math.floor(api.frame / 5)`).

---

## Pattern A: Infinite Scrolling Parallax Road + Sedan (SVG Mode)
Great for *"Kenapa Bulan Mengikuti Kita?"*, travel explainers, or speed/relativity topics:
- Compute seamless tile wrap with `const wrap = (x, span) => ((x % span) + span) % span;`
- Layer 3 scrolling speeds inside one `<svg>`:
  1. **Far snow-capped mountains** (`speed * 0.15`): deep indigo triangles with pale snow peaks.
  2. **Mid village houses + pine trees** (`speed * 0.48`): dark navy houses with glowing `#FFE066` windows + layered green triangles.
  3. **Near utility poles + sagging catenary wires + dashed asphalt road** (`speed * 1.0`): brown poles, quadratic wire arcs between consecutive poles, dark road strip with scrolling white dashes.
  4. **Hero car** centered near bottom (`y = h * 0.80 + Math.sin(api.t * 14) * 1.6 * u`): shaded coral sedan + tinted cabin + driver silhouette + translucent yellow headlight beam cone (`linearGradient`) + two spinning spoked wheels (`rotate(api.t * 360)`).

## Pattern B: Orbital / Parallax Geometry Diagram (SVG Mode)
Great for astronomy, optics, and angle-comparison beats:
- Draw Earth/observer moving horizontally across the bottom while a near tree whips past rapidly (`dx_tree = -v * t`) and a distant moon barely shifts its sightline angle (`atan2(my - cy, mx - cx)`).
- Render animated sightline rays with `stroke-dasharray` moving from eye to moon (`stroke-dashoffset = -api.t * 40`), plus a glowing angle arc at the observer!

## Pattern C: Glowing Particle / Cellular Regeneration Flow (Canvas Mode)
Great for biology/anatomy (*"Hati Bisa Tumbuh Lagi?"*), neural signals, or data packets:
- Use `api.ctx` with `globalCompositeOperation = 'lighter'` for warm luminous particles drifting smoothly along Bezier paths using `api.rand(i)` phase offsets, pulsing gently at ≤ 1.5 Hz (WCAG safe).
- Always reset `c.globalCompositeOperation = 'source-over'` and `c.globalAlpha = 1` before finishing.
