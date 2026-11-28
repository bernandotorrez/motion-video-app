# Studio Video Archetypes Playbook

Choose the archetype that best fits the brief, then combine its **theme**, **scene structure**, **object craft**, **motion language**, and **audio mood**.

---

## Archetype 1: Kawaii / Friendly Science Explainer (e.g., *"Kenapa Bulan Mengikuti Kita?"*)
- **Theme**: `kawaii-explainer` (warm pastel cream/twilight, soft paper texture + automatic 6 fps hand-drawn line boil).
- **Hook Shot (Scene 1)**:
  - `sceneKit`: `kawaii/space-pastel` (layered snow-capped mountains, village houses with warm windows, utility poles + sagging wires, asphalt road + red sedan with glowing headlight beam).
  - Hero: `kawaii/moon` (or bespoke SVG imported via `gerak_import_svg`) with an attached `face` element (`expression: "curious"`, `talking: true`), hand-drawn coral highlight ring, and a curved dashed teal `route` callout arrow pointing down to the car.
  - Motion: gentle `bob` + `sway` on moon, `drawProgress` keyframes on callout arrow, `push-in` camera 4–6%.
  - Optional Pro `code` centerpiece: continuous scrolling parallax strips (mountains `0.15x`, houses/trees `0.45x`, utility poles/road dashes `1.0x`) + bouncing sedan with rotating spoked wheels.
- **Middle Scenes**: Alternate `big-number` (`384.400 km` with `count-up`), `versus-compare` (near vs far parallax angle), and `object-spotlight` (telescope/diagram with 3 concise callouts).
- **Typography**: Headline with `==keyword==` highlighted in warm sticker/pill emphasis; keep lines ≤ 6 words.
- **Audio**: Upbeat cozy marimba/acoustic CC0 music + `pop-bubble` SFX on callout pops.

---

## Archetype 2: Historical / Cultural Manuscript Documentary (e.g., *"Sriwijaya yang Terlupa"*)
- **Theme**: `cinematic-story` (deep royal navy, antique gold `#D4AF37`, warm crimson ribbons, parchment grain & vignette).
- **Hook Shot (Scene 1)**:
  - `sceneKit`: `sea-night` (`variant: "night-moon"`, subtle kawung batik sky + tumpal border + shimmering sea) + `lighting: { preset: "night-moon", direction: 300 }` + `atmosphere: { color: "$bg2", strength: 0.26, fog: true }`.
  - Hero: `cine/jong-ship` (slatted wood-grain sails, lotus crest, gold tumpal hull, prow spiral, glowing cabin lanterns) with full `partMotion`: `part-hull` (`bob`), `part-sail-front` & `part-sail-back` (`sway`), `part-flag` (`wave`); topped with floating jeweled `cine/crown`.
  - Typography: `ink-serif` headline with `gold-metal` shimmer on ONE hero word (`==HILANG==`), paired with a crimson-gold subtitle ribbon (`cine/deco-frame`).
- **Middle Scenes**: `map-journey` (`cine/scroll-map` + animated dashed sea route + `cine/sailboat-lateen` traveler), `timeline-strip` (4 historical milestones), `inscription-reveal` (`texture: "parchment"` + `cine/wax-seal`).
- **Transitions**: `ornament-wipe` or `page-turn` between eras; `crossfade` for contemplative beats.
- **Audio**: Epic/orchestral ambient CC0 track + `whoosh-soft` on map sweeps.

---

## Archetype 3: Kids Cartoon Story & Curiosity (e.g., *"Kenapa Langit Biru?"*)
- **Theme**: `kids-cartoon` (sunny sky blue, vibrant primary accents, crisp dark-indigo outlines, automatic 6 fps line boil).
- **Cast**: Use the built-in 5-pose mascots (`kids/mascot-bear`, `kids/mascot-cat`, `kids/mascot-owl`) as `type: "character"` elements — switch `pose` across scenes (`wave` → `point` → `think` → `celebrate`) and set `talking: true` so mouths sync automatically when voiceover is generated!
- **Backdrop & Props**: `kids/meadow-park` or `kids/sunny-bay` + animated props (`kids/sun-smile` with `part-rays` spinning, `kids/rainbow`, `kids/sailboat`).
- **Typography**: `chunky-sticker` headline with high-contrast pop keyword; big friendly font size (≥ 96 units at 9:16).
- **Audio**: Playful bouncy CC0 music + `pop-bubble` / `chime-sparkle` SFX.

---

## Archetype 4: 2D Science & Anatomy Explainer (e.g., *"Hati Bisa Tumbuh Lagi?"*)
- **Theme**: `cinematic-story` or `flat-2d` (deep dark navy/burgundy backdrop so glowing shaded organs & technical callouts pop).
- **Hero Craft**: Always draw bespoke multi-layered SVGs via `gerak_import_svg`:
  - Organic radial-gradient shaded main subject (amber-to-crimson or teal-to-emerald volume + soft specular sheen + crisp white highlight contour around the focal lobe/part).
  - Secondary muted anatomical/structural context behind it (`opacity="0.32"`) + crisp branching vessels/nerves (`part-vessels`) + floating glowing cellular particles (`particles-dust` / `particles-sparkles`).
  - Thin crisp white leader lines (`route` with `drawProgress` keyframes) pointing to crisp 2–3 word technical labels.
- **Motion**: Slow `push-in` macro camera (6–8%), gentle `breathe`/`bob` on the organ, subtle `flicker` (≤ 2 Hz) on cellular glow accents.

---

## Archetype 5: Paper-Cutout Collage & 3D Isometric Cutaway (e.g., *"Dinosaurus Belum Punah?"* / *"Mesin Jet Dibongkar"*)
- **Paper-Cutout Collage** (`paper-history` theme):
  - Kraft/parchment backdrop + custom SVGs wrapped in a **thick slightly irregular white die-cut cutout border** (`stroke="#FFFDF7" stroke-width="10"` behind the art) + soft offset drop shadow (`shadow: { kind: "drop", opacity: 0.35, blur: 14, offset: [6, 10] }`).
  - Add a tiny metallic **brass-brad fastener circle** at limb/wing `data-pivot` joints so articulated `partMotion` (`sway`/`flap`) feels like real pinned paper craft!
  - Bold red callout leader lines + crisp uppercase micro-labels (`GIGI`, `CAKAR`).
- **3D Isometric Cutaway** (`isometric-3d` theme):
  - Set `stage3d` with `lights: "studio-soft"`, `environment: "floor"` or `"grid"`, smooth camera `dolly-in` or `orbit`.
  - Use procedural 3D models (`iso/cutaway-engine` — 16-blade spinning metallic turbofan, `iso/cutaway-house`, `iso/server-rack`, `iso/cloud-node`, `lowpoly/rocket`) paired with crisp 2D technical pointer `route`s and glowing cyan anchor dots!
