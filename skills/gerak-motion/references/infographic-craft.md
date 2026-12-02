# Modern Infographic & Data Storytelling Playbook (`infographic`)

Read this before building any `infographic` video. The goal: razor-sharp editorial data storytelling (Vox / Kurzgesagt data beats) — bold `tabular-nums` hero numbers, smooth animated charts, unmistakable visual contrast, and zero boring PowerPoint bullet slides.

---

## 1. Data Story Sheet First

Before writing code, verify the numbers and visual metaphor in a top comment block:

```js
/*
 * INFOGRAPHIC DATA SHEET: <topic>
 * Core Contrast / Insight: <e.g., 7% actual vs 12-15% ideal zone, or Rp 120rb -> Rp 1.8jt>
 * Verified Numbers (MUST match narration 100%):
 *   - Hero Metric: <e.g., 384.400 KM / 7% / 42.5%>
 *   - Comparison / Benchmark: <e.g., Ideal 12-15%, Top 3 cities>
 * Visual Chart Sequence across Scenes:
 *   Scene 1 (Hook): Giant tabular-nums counter + dramatic comparison bar/icon matrix
 *   Scene 2 (Breakdown): Donut / multi-bar comparison with highlighted ideal zone
 *   Scene 3 (Trend): Progressive area sparkline + peak callout pin
 *   Scene 4 (Takeaway): Summary benchmark card + action highlight pill
 */
```

---

## 2. Anti-Slide-Deck Composition Grammar

Never put 4 bullet points or small tables on screen! Every scene gets **AT MOST**:
1. **1 Crisp Headline** (`Plus Jakarta Sans` 800, ≤ 6 words, with 1 highlighted accent pill).
2. **1 Hero Data Visualization** filling the center stage (`y: 420..1240` on 9:16) using `GerakStudio.chart`:
   - **Hero Counter**: Giant `110px–140px` `tabular-nums` number counting up smoothly with `chart.formatNum(...)` + crisp unit tag (`JetBrains Mono`).
   - **Animated Bar Comparison (`chart.drawBar`)**: Stacked or side-by-side bars with `idealRange` shaded emerald zone (`#10B981`) vs alert rose (`#F43F5E`) or sky (`#38BDF8`)!
   - **Animated Donut / Ring (`chart.drawDonut`)**: Bold ring thickness (`28–38px`) with centered `tabular-nums` percentage readout.
   - **Animated Trend Sparkline (`chart.drawSparkline`)**: Progressive curve reveal with glowing end dot + 45° elbow callout (`gfx.drawCalloutPin`) at the inflection point!
3. **1 Contextual Icon / Silhouette Layer** (optional subtle grid/cityscape/map silhouette at `opacity: 0.16` behind the chart so the data feels grounded in the real world).

---

## 3. Color Semantics & Typography Lock

- **Backdrop**: Crisp slate-navy `#0F172A` → `#1E293B` (with subtle 1px `rgba(148,163,184,0.08)` grid drifting slowly) OR warm editorial off-white `#FAF8F5` with `#0F172A` ink.
- **Data Semantics**:
  - Primary focus / baseline: `#38BDF8` (sky) or `#FCD966` (amber)
  - Problem / bottleneck / alert: `#F43F5E` (rose)
  - Ideal / target / growth: `#10B981` (emerald)
- **Strict Font Lock**:
  - Headlines, Big Stat Counters & Captions: `'Plus Jakarta Sans', sans-serif` (700/800, `font-variant-numeric: tabular-nums`)
  - Axis Labels, Badges, Units & Percentage Tags: `'JetBrains Mono', monospace` (700, `tabular-nums`)

---

## 4. Skeleton

```js
const { chart, gfx, seg, ease, lerp } = GerakStudio;

function onFrame(t) {
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 1080, 1920);
  gfx.drawBlueprintGrid(ctx, { step: 64, major: 4, color: 'rgba(148,163,184,0.06)', majorColor: 'rgba(148,163,184,0.12)', ticks: false });

  // 1. Animated hero counter (tabular-nums)
  const grow = seg(t, 0.4, 1.4, ease.outExpo);
  const pct = lerp(0, 7.4, grow);
  counterEl.textContent = chart.formatNum(pct, { decimals: 1, suffix: '%' });

  // 2. Bar with shaded ideal zone (12% - 15% out of 25% max)
  chart.drawBar(ctx, {
    x: 110, y: 820, w: 860, h: 52, value: 7.4, max: 25, progress: grow,
    color: '#F43F5E', idealRange: [12, 15], idealColor: 'rgba(16,185,129,0.28)',
  });

  // 3. Trend sparkline in lower card
  chart.drawSparkline(ctx, {
    x: 120, y: 1020, w: 840, h: 220,
    points: [18, 22, 21, 29, 34, 48, 63, 79],
    progress: seg(t, 1.6, 1.8, ease.inOutCubic),
    color: '#38BDF8',
  });
}
```

---

## 5. Anti-Patterns (Fail QA Immediately)
- Static charts that appear already 100% drawn on frame 1 instead of animating with narration beats.
- Missing `font-variant-numeric: tabular-nums` (causes numbers to jitter horizontally every frame as digits change!).
- Cramming 5+ small charts or paragraphs of explanatory prose onto one phone frame.
- Mismatched numbers between the voiceover narration and the on-screen counter/chart.

---

## 6. 8-Point Visual QA Checklist
- [ ] **1 Hero Insight per Scene**: Clean visual hierarchy — headline, 1 primary animated chart/counter, subtle grid/context?
- [ ] **`tabular-nums` Stability**: Every counter and percentage uses `tabular-nums` with zero horizontal jitter?
- [ ] **Meaningful Color Contrast**: Problem (`#F43F5E`), ideal (`#10B981`), and focus (`#38BDF8`/`#FCD966`) immediately obvious?
- [ ] **Smooth Data Motion**: Bars, donuts, sparklines, and counters animate progressively with `ease.outExpo` / `inOutCubic`?
- [ ] **Data Accuracy**: Every number, unit, and percentage matches the spoken script?
- [ ] **Strict Font Lock**: Only `Plus Jakarta Sans` (headlines/numbers/captions) + `JetBrains Mono` (axis/tags/badges)?
- [ ] **Phone-Size Legibility**: Axis labels ≥ `20px`, hero counters ≥ `96px`, captions `#gerak-captions` at `bottom: 13%`?
- [ ] **Zero Overlap**: Chart labels, callout pins, benchmark badges, and captions cleanly separated inside `6%` margins?
