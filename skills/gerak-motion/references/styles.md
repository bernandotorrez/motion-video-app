# Gerak Motion — 7 Studio Visual Presets & Strict Font Lock

Every video MUST choose **exactly ONE preset** below, lock its fonts across ALL scenes, and read its **dedicated Craft Playbook** before writing any scene code.

---

## 1. `kawaii-story` — Explainer Sains & Cerita Ramah
*Best for: "Kenapa Bulan ikut kita?", fakta sains sehari-hari, tips edukasi, konten viral TikTok/Reels/YouTube.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Kalam:wght@700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Headlines, Numbers, Captions: `'Plus Jakarta Sans', sans-serif` (800 ExtraBold, tight `-0.02em` tracking)
  - Small hand-drawn arrow notes ONLY: `'Kalam', cursive` (700)
- **Palette**:
  - Night sky base: `#111834` → `#1E2B58` with subtle twinkling stars
  - Accent highlight pill: `#FCD966` (warm butter yellow) with `#111834` ink
  - Hand-drawn annotation circle: `#F27D63` (warm coral)
  - Hand-drawn curved arrow: `#7DE2B8` (soft mint)
  - Warm ground/props: `#E85D3F` (coral car), `#2D6A4F` (pine trees), `#FDE68A` (glowing moon + headlight beam)
- **Craft Playbook (MANDATORY)**: Read `references/2d-explainer-craft.md` (4-plane parallax, night & daylight palettes, 3-tone cel shading, `.boil`, highlight pill + hand-drawn ring/arrow/`Kalam` note).
- **Audio Mood**: `--mood playful`

---

## 2. `editorial-history` — Dokumenter Sejarah & Buku Ilustrasi
*Best for: Sejarah Nusantara (Sriwijaya, Majapahit, Ibnu Battuta), biografi, dokumenter kultural.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Kalam:wght@700&family=Playfair+Display:ital,wght@0,700;0,800;1,600&family=Plus+Jakarta+Sans:wght@500;600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Headlines, Big Numbers (`600 Tahun`), & Serif Captions: `'Playfair Display', Georgia, serif` (700/800)
  - Subtitles & Clean Metadata: `'Plus Jakarta Sans', sans-serif` (600)
  - Map labels & callout notes: `'Kalam', cursive` (700)
- **Palette**:
  - Deep atmospheric navy/slate: `#0D192B` → `#19304D` OR warm aged parchment `#EFE5CE` → `#DECBA4`
  - Burnished gold accent: `#E4B856` (headline emphasis, compass, glow)
  - Terracotta/cinnabar accent: `#C85A32` (ship sails, wax seals, route ink)
  - Ink on dark: `#F6EFE0` | Ink on parchment: `#2A1F14`
- **Signature Visuals**: Open-book parchment spread, watercolor mountain mist, reflective harbor water, billowing red-sailed Nusantara jong ships, 45° elbow callout pins (`Samudera Pasai`, `Palembang`), subtle film grain & warm vignette.
- **Craft Playbook (MANDATORY)**: Read `references/editorial-history-craft.md` + use `GerakStudio.gfx.drawParchmentGrain()`, `drawPath()`, and `gfx.drawCalloutPin()`.
- **Audio Mood**: `--mood cinematic`

---

## 3. `blueprint-3d` — Sains, Teknologi & Isometrik CAD
*Best for: Cara kerja mesin jet, arsitektur, anatomi/teknologi, data explainer modern.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Headlines & 2-Tone Captions: `'Space Grotesk', sans-serif` (700)
  - Telemetry HUD (`×16 ZOOM`), Elbow Callouts, Metrics: `'JetBrains Mono', monospace` (500/700)
- **Palette**:
  - Blueprint dark teal-slate: `#0D1F29` → `#142E3B` with crisp 1px `rgba(126, 208, 232, 0.08)` graph grid
  - Cold airflow / tech cyan: `#5CE1E6`
  - Combustion / thrust accent: `#FF8C42` & `#FCD966`
  - Metallic light surfaces: `#E2E8F0` → `#94A3B8`
- **Craft Playbook (MANDATORY)**: Read `references/blueprint-craft.md` (and `references/iso-realism.md` for 3D cutaway parts) + use `GerakStudio.gfx.drawBlueprintGrid()`, `gfx.drawParticleStream()`, `gfx.drawWaveform()`, `gfx.drawCalloutPin()`, and `GerakStudio.motion.roll()`.
- **Audio Mood**: `--mood tech`

---

## 4. `paper-cutout` — Kartun Potongan Kertas & Fakta Unik
*Best for: "Ayam itu dinosaurus?", edukasi anak & remaja, trivia tak terduga.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Display Titles & Captions: `'Fredoka', sans-serif` (700)
  - Labels & Tags: `'Plus Jakarta Sans', sans-serif` (700)
- **Palette**:
  - Warm kraft/cardboard backdrop: `#4A3728` → `#3A2A1E` (or warm cream `#FFF8EB`) with vertical paper-fiber grain
  - Crisp off-white die-cut paper border (`stroke="#F8F4E8" stroke-width="6"`) around every character/prop
  - Spotlight beam: `rgba(255, 240, 195, 0.22)` casting bold dark silhouette shadows
  - Cutout accent tiles: `#FCD966`, `#E85D3F`, `#7DE2B8`, `#93C5FD`
- **Craft Playbook (MANDATORY)**: Read `references/paper-cutout-craft.md` + use `GerakStudio.gfx.ensurePaperFilters()` (`#paper-cutout`), `gfx.drawParchmentGrain()`, `gfx.drawSpotlight()`, brass-brad pivots, and cast wall shadows.
- **Audio Mood**: `--mood playful`

---

## 5. `infographic` — Infografis & Data Modern
*Best for: Statistik viral, perbandingan kota/bisnis/ekonomi (ala "Kota termacet bukan Jakarta?"), presentasi data tajam.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Headlines, Big Stat Counters & Captions: `'Plus Jakarta Sans', sans-serif` (700/800, `tabular-nums`)
  - Axis Labels, Badges & Percentage Tags: `'JetBrains Mono', monospace` (700)
- **Palette**:
  - Crisp slate-navy `#0F172A` → `#1E293B` (or warm editorial off-white `#FAF8F5` with `#0F172A` ink)
  - Primary data bar / highlight: `#38BDF8` (sky) or `#FCD966` (amber)
  - Alert / comparison accent: `#F43F5E` (rose) vs `#10B981` (emerald ideal zone)
- **Signature Visuals**: Animated progress/gauge bars (`7%` vs `ideal 12–15%`), spring-animated bar/donut charts, clean card stacks, smooth tabular-nums count-up, crisp hairline dividers.
- **Craft Playbook (MANDATORY)**: Read `references/infographic-craft.md` + use `GerakStudio.chart.formatNum()`, `chart.drawBar()`, `chart.drawDonut()`, `chart.drawSparkline()`, and `gfx.drawCalloutPin()`.
- **Audio Mood**: `--mood tech`

---

## 6. `isometric-3d` — Animasi Isometrik 3D
*Best for: Cara kerja server/cloud/AI, arsitektur & kota pintar, mesin & pabrik, cutaway ruangan 3D, supply chain, sistem keuangan & teknologi.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Headlines, Stage Titles & 2-Tone Captions: `'Space Grotesk', sans-serif` (700)
  - Telemetry HUD (`×16 ZOOM`), Isometric Node Labels & 45° Callouts: `'JetBrains Mono', monospace` (500/700)
- **Lighting & Materials (one light rig for the whole video)**:
  - Stage base: deep architectural navy `#0B1524` → `#13263E`; floor grid only on the ground (`iso.drawGrid({ cam, fade: true })`), never in space or sky scenes.
  - Call `iso.setLight(...)` once; never hand-pick top/left/right face colours. Surfaces come from real material presets (`iso.mat('paintWhite' | 'steel' | 'aluminium' | 'engineBell' | 'concrete' | 'glass' | 'solarCell' | 'hot' | 'xray' ...)`).
  - Accent colours (cyan `#67E8F9`, amber `#FDE68A`, emerald `#86EFAC`) are for flows, arrows, callouts and HUD, not for repainting real objects in fantasy colours.
- **Built-In Engine (`GerakStudio.iso`) — read `references/iso-realism.md` first**:
  - Write an anatomy sheet (real dimensions, parts, signature details) and model the hero with `iso.mesh()`: `lathe` + `iso.profile.ogive/dome/bell/cone` for round objects, `box`, `tube`, `fins`/`plate`, `truss` for lattice structures, `arrow` for forces. Never a plain stacked cylinder or solid block as a stand-in.
  - Ground it: `mesh.shadow` (cast shadow) + `iso.drawContactShadow`, `iso.drawGlow` under anything that emits light.
  - Effects: `iso.drawPlume` (kerolox / hydrolox / solid / methalox, sea-level → vacuum), `iso.drawSmoke` (billowing clouds), `drawFlow({ cam, dashed: false })` along real pipes.
  - Camera: `iso.camera` / `iso.cameraPath` that pushes in and follows the hero; `shake` only on ignition/impact. Callout dots anchored with `cam.project(...)` every frame.
  - Signature choreography: real-physics motion (`motion.accel`, `motion.settle`, `motion.roll`), wedge cutaways (`lathe({ sweep })`) and x-ray shells (`iso.mat('xray')`) to show insides, turntable spins (`xform({ spin })`), stage separations with tumble, 3D force arrows.
- **Audio Mood**: `--mood tech`

---

## 7. `cute-cartoon` — Kartun Lucu & Karakter Ekspresif
*Best for: Cerita karakter chibi lucu, fakta unik santai, edukasi anak & remaja, maskot brand ramah, komedi edukasi.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Baloo+2:wght@700;800&family=Nunito:wght@700;800&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Display Titles, Speech Bubbles & Captions: `'Baloo 2', 'Fredoka', sans-serif` (800 ExtraBold)
  - Comic Badges & Tags: `'Nunito', sans-serif` (800)
- **Palette**:
  - Sunny Candy Meadow: `#38BDF8` → `#E0F2FE` sky, `#4ADE80` → `#22C55E` hills, `#FDE047` butter yellow, `#FB7185` coral, `#1E1B4B` thick rounded cartoon ink
  - OR Cozy Pastel Room: `#FFF7ED` → `#FFEDD5` cream backdrop with `#FDBA74`, `#7DD3FC`, `#C4B5FD` accents and `#1E1B4B` ink
- **Craft Playbook (MANDATORY)**: Read `references/cute-cartoon-craft.md` + use `GerakStudio.cartoon.squash()`, `cartoon.blink()`, `cartoon.mouthOpen()`, `cartoon.drawSpeechBubble()`, `cartoon.drawReactionFx()`, and `cartoon.drawSunburst()`.
- **Audio Mood**: `--mood playful`
