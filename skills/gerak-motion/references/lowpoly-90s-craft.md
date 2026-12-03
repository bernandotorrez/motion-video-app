# 90s Low Poly Craft Playbook (`lowpoly-90s`)

Read this before building any `lowpoly-90s` video. The goal: the charm of late-90s real-time 3D. Faceted flat-shaded polygons, chunky low-segment models, floating diorama islands, distance fog, slightly jittery vertices, a low internal resolution, and bold chrome-era title type. Nostalgic, playful and clearly 3D.


**Golden Example (start here)**: open `examples/lowpoly-90s.js` before writing scenes. It is a finished, QA-passed scene on the same topic for every style (the water cycle): copy its layer stack, motion and text treatment, then swap in your topic. New helpers it uses:
- `lowpoly.water()` animated faceted water + `terrain({ lake: 'hole' })` (draw the water mesh first, then the island) and `m.waterZ`
- `lowpoly.cloud()` faceted clouds, `lowpoly.house()` gabled houses
- Chrome-era title: gradient fill with a hard horizon break + thick dark outline

---

## 1. Diorama Sheet First

```js
/*
 * LOW POLY DIORAMA: <topic>
 * Island: lowpoly.terrain size 640, cells 12, height 150, water 0.32, skirt 40
 * Props: lowpoly.tree ×5 (segs 5), lowpoly.rock ×2, hero model from iso.mesh (box / lathe segs 5–8)
 * Light: iso.setLight({ dir: [0.5, 0.2, 0.85], sky: '#5B6E9E', ground: '#3A2E3A', rimStrength: 0.12 })
 * Render: pixel.buffer scale 2 → mesh.draw({ snap: 4, fog }) → pixel.present({ palette: null })
 * Sky: gradient #3B5BA9 → #E9A8B8 → #F7D6A8 | Fog colour matches the horizon
 */
```

---

## 2. Low-Poly Rules (Non-Negotiable!)

1. **Built on the Iso Engine, Kept Low**:
   - Model everything with `GerakStudio.iso.mesh()` and the `lowpoly` kit: `lowpoly.terrain()`, `lowpoly.tree()`, `lowpoly.rock()`. For custom objects use `box` and `lathe` with `segs: 5–8` (never 48), then `lowpoly.triangulate(m)` + `lowpoly.jitter(m, 2–6, seed)` for hand-made facets.
   - Materials are matte: `lowpoly.mat('#7DBA4A')`. No metal, no glass, no glossy spec.
2. **Plant Props on the Ground**:
   - After `lowpoly.terrain(m, ...)`, place props with `z: m.heightAt(x, y)` so trees and rocks sit on the hills instead of floating.
3. **The 90s Render Pipeline**:
   - Draw into `pixel.buffer(ctx, { scale: 2 })`, call `mesh.draw(buf.ctx, cam, { snap: 4, fog: { color, from, to, max: 0.5 } })`, then `pixel.present(ctx, buf, { palette: null })`.
   - `snap` creates the classic vertex wobble as the camera moves; `fog` fades distant faces into the horizon colour.
4. **Diorama Camera Moves**:
   - Slow turntable spin of the whole island (`iso.xform({ spin: t * 0.2–0.35 })` applied to the points), camera drift (`iso.camera({ drift: 6 })`), and push-ins with `iso.cameraPath`.
   - Islands float in the sky with soil skirts (`skirt: 40`); scene changes fly the camera from one island to the next.
5. **Chunky Characters & Objects**:
   - Characters are 6–12 polygons: box body, faceted sphere head (`lathe` with `iso.profile.dome`, segs 6), stubby limbs. Motion is stepped and simple (bob, turn, hop).
6. **Typography**:
   - `'Chakra Petch', sans-serif` (700) for titles and `#gerak-captions`, `'VT323', monospace` for HUD-style labels.
   - Titles get a thick dark outline (`strokeText`, lineWidth 12) and are drawn AFTER `pixel.present`.

---

## 3. Skeleton

```js
const { iso, lowpoly, pixel } = GerakStudio;
iso.setLight({ dir: [0.5, 0.2, 0.85], sky: '#5B6E9E', ground: '#3A2E3A', rimStrength: 0.12 });
const island = iso.mesh();
lowpoly.terrain(island, { size: 640, cells: 12, height: 150, seed: 7, water: 0.32 });
[[-180, -120], [140, -180], [200, 60]].forEach(([x, y]) => lowpoly.tree(island, { x, y, z: island.heightAt(x, y) - 4, h: 120, r: 38 }));
lowpoly.rock(island, { x: 60, y: 200, z: island.heightAt(60, 200) - 10, r: 50, seed: 3 });

function onFrame(t) {
  const buf = pixel.buffer(ctx, { scale: 2, key: 'lowpoly' });
  const c = buf.ctx;
  const sky = c.createLinearGradient(0, 0, 0, 1920);
  sky.addColorStop(0, '#3B5BA9'); sky.addColorStop(0.55, '#E9A8B8'); sky.addColorStop(1, '#F7D6A8');
  c.fillStyle = sky; c.fillRect(0, 0, 1080, 1920);

  const spin = iso.xform({ spin: t * 0.25 });
  const view = iso.mesh();
  island.faces.forEach((f) => view.faces.push(Object.assign({}, f, { pts: f.pts.map((p) => spin(p[0], p[1], p[2])) })));
  const cam = iso.camera({ cx: 540, cy: 1150, target: [0, 0, 60], zoom: 1, t, drift: 6 });
  view.draw(c, cam, { snap: 4, fog: { color: '#E9B8C0', from: 200, to: -500, max: 0.55 } });

  pixel.present(ctx, buf, { palette: null });
}
```

---

## 4. Anti-Patterns (Fail QA Immediately)
- Smooth high-segment models (`segs: 48`); that is `isometric-3d`, not low poly.
- Shiny metal/glass materials or realistic textures.
- Props floating above or sunk into the terrain (use `heightAt`).
- Crisp high-res output with no fog and no snap (loses the 90s feel).
- Copying a specific 90s game's characters, logos or levels.

---

## 5. 8-Point Visual QA Checklist
- [ ] **Faceted Models**: Visible flat polygons, low segment counts, matte colours?
- [ ] **Diorama Island**: Terrain with water, props planted with `heightAt`, soil skirt?
- [ ] **90s Render**: Low internal resolution, vertex snap and horizon fog?
- [ ] **Camera Life**: Turntable spin or drift plus push-ins between beats?
- [ ] **Chunky Characters**: Simple polygon characters with stepped, readable motion?
- [ ] **Strict Font Lock**: Only `Chakra Petch` (titles/captions) + `VT323` (labels)?
- [ ] **High Contrast**: Outlined titles and `#gerak-captions` readable over the sky gradient?
- [ ] **Zero Overlap**: Island, titles and `#gerak-captions` (`bottom: 13%`) stay inside `6%` margins?
