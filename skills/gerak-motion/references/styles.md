# Gerak Motion — 17 Studio Visual Presets & Strict Font Lock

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

---

## 8. `knitted-wool` — Animasi Wol, Rajut & Felt Stop-Motion
*Best for: Cerita hangat, dongeng & edukasi anak, fakta unik nyaman, kerajinan, makanan & gaya hidup cozy.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Quicksand:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Display Titles, Felt Badges & Captions: `'Quicksand', 'Fredoka', sans-serif` (700 Bold)
  - Small Stitched Notes ONLY: `'Caveat', 'Kalam', cursive` (700)
- **Palette**:
  - Warm Oatmeal & Terracotta: `#F4E8D6` → `#E6D3B8` oatmeal knit base, `#D96B43` terracotta yarn, `#6B9080` sage wool, `#E9B44C` mustard, `#3D2B1F` cocoa stitches
  - OR Cozy Night Yarn: `#1E2542` → `#2E3963` indigo knit base, `#FCE7A2` buttercream felt, `#F2846E` coral yarn, `#7BC6A4` mint wool
- **Craft Playbook (MANDATORY)**: Read `references/knitted-wool-craft.md` + use `GerakStudio.wool.ensureWoolFilters()` (`#wool-fuzzy`), `wool.stopMotionT()`, `wool.drawKnitTexture()`, `wool.drawYarnStrand()`, `wool.drawButton()`, and `wool.drawFeltPatch()`.
- **Audio Mood**: `--mood playful`

---

## 9. `soft-3d` — Soft 3D (Render Clay / Mainan)
*Best for: Explainer aplikasi & produk, teknologi yang ramah, cerita brand/startup, sains anak, maskot 3D lucu.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Outfit:wght@700;800&family=Manrope:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Outfit', sans-serif` (800)
  - Label, Tag & Angka: `'Manrope', sans-serif` (700)
- **Palette**:
  - Pastel studio sweep: `#ECE6FF` lavender wall → `#FFE3EC` blush → `#F8D7E3` floor
  - Candy hero colours: `#F472B6`, `#8B7CF6`, `#5EEAD4`, `#FCD34D`, `#FDBA74`
  - Deep ink for text & pupils only: `#2B2150`
- **Craft Playbook (MANDATORY)**: Read `references/soft-3d-craft.md` + use `GerakStudio.soft.backdrop()`, `soft.sphere()`, `soft.roundBox()`, `soft.cylinder()`, `soft.shadow()` + `cartoon.squash()`.
- **Audio Mood**: `--mood playful`

---

## 10. `flat-cartoon` — Kartun Flat (Vektor Modern)
*Best for: Explainer bisnis & keuangan, cara kerja sesuatu, sejarah singkat, konten brand & HR, kanal edukasi yang bersih.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@700;800&family=Inter:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Poppins', sans-serif` (800)
  - Label, Tag & Angka: `'Inter', sans-serif` (700)
- **Palette**:
  - One `GerakStudio.flat.palettes` set: `sunny` (`#FFE9C7` bg, `#FF6B4A`, `#2EC4B6`, `#FFC93C`, `#22223B` ink), `ocean`, `dusk` or `mint`
  - No gradients, no outlines, no textures: depth from two-tone shading + long shadows
- **Craft Playbook (MANDATORY)**: Read `references/flat-cartoon-craft.md` + use `GerakStudio.flat.twoTone()`, `flat.longShadow()`, `flat.pop()` with `Path2D` shapes.
- **Audio Mood**: `--mood playful`

---

## 11. `line-art` — Line Art (Sketsa Tinta Menggambar Sendiri)
*Best for: Ide & konsep, desain/arsitektur, filosofi & pengembangan diri, explainer minimalis premium, sketsa produk.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Kalam:wght@700&family=Inter:wght@600;700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Kalam', cursive` (700)
  - Label, Tag & Angka: `'Inter', sans-serif` (600)
- **Palette**:
  - Warm paper `#FBF7EE` + fine grain
  - Ink `#14110F` for every line
  - Exactly ONE accent: `#E4572E` (or `#2B6CB0` / `#2F855A`)
- **Craft Playbook (MANDATORY)**: Read `references/line-art-craft.md` + use `GerakStudio.ink.stroke()` (draw-on, taper, boil), `ink.hatch()`, `ink.smooth()` + `gfx.drawParchmentGrain()`.
- **Audio Mood**: `--mood cinematic`

---

## 12. `halftone-print` — Halftone Print (Poster Retro & Riso)
*Best for: Sejarah retro, musik & budaya, poster & pengumuman, "hari ini dalam sejarah", iklan jadul, hook editorial.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Anton&family=Space+Mono:wght@700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Anton', sans-serif` (400)
  - Label, Tag & Angka: `'Space Mono', monospace` (700)
- **Palette**:
  - Cream paper `#F3EBD7`
  - CMYK inks: cyan `#00A0D8`, magenta `#E33B86`, yellow `#FFD23A`, key `#1D1B22` (or duotone key + spot `#E3463B`)
  - Scene art: warm sunset gradients `#FFC94A` → `#F25C54`, deep teal `#1B998B` → `#0B3C49`
- **Craft Playbook (MANDATORY)**: Read `references/halftone-print-craft.md` + use `GerakStudio.print.source()` → `print.halftone()` (`cmyk` / `duotone` / `mono`), `print.screenTone()` + `gfx.drawParchmentGrain()`.
- **Audio Mood**: `--mood cinematic`

---

## 13. `pixel-16bit` — 16-bit Pixel (Petualangan Konsol Retro)
*Best for: Budaya game & teknologi, cerita perjalanan & progres, "level" belajar, cerita nostalgia, fakta petualangan.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@600;700&family=VT323&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Pixelify Sans', sans-serif` (700)
  - Label, Tag & Angka: `'VT323', monospace` (400)
- **Palette**:
  - `GerakStudio.pixel.palettes.sixteenBit` (32 colours): dusk sky `#2B3466` → `#F27A4A` → `#FFE27A`, purple ridges `#6B3A8C` / `#3A1F52`, forest `#1F5A35` / `#2F8A45`
  - Grid `scale: 4`, dither `0.4–0.7`, light CRT scanlines
- **Craft Playbook (MANDATORY)**: Read `references/pixel-art-craft.md` + use `GerakStudio.pixel.buffer()` → draw → `pixel.present({ palette: 'sixteenBit', dither })`, `pixel.sprite()`, `pixel.frame()`, `pixel.step()`, `pixel.wipe()`, `pixel.scanlines()` + `ink.ridge()` for parallax hills.
- **Audio Mood**: `--mood playful`

---

## 14. `ink-silhouette` — Ink Silhouette (Teater Bayangan Senja)
*Best for: Legenda & cerita rakyat, sejarah & perjalanan, kisah emosional/puitis, alam & satwa, narasi motivasi.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@1,600;1,700&family=Inter:wght@600&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Cormorant Garamond', serif` (700 italic)
  - Label, Tag & Angka: `'Inter', sans-serif` (600, uppercase, letter-spacing 0.12em)
- **Palette**:
  - Sunset wash `#FDE7C3` → `#D9573B` with pale sun `#FFF4DC` (or night `#1B2A4A` → `#5C6F9A` + moon)
  - Ridges far → near: `#B5483A` → `#7A2E2A` → `#2A1414`
  - Foreground ink `#120808`; tiny warm glows only
- **Craft Playbook (MANDATORY)**: Read `references/ink-silhouette-craft.md` + use `GerakStudio.ink.wash()`, `ink.ridge()` (3+ parallax layers, `trees`), `ink.stroke()` for birds and thin parts.
- **Audio Mood**: `--mood cinematic`

---

## 15. `vintage-comic` — Komik Vintage (Buku Komik 1960-an)
*Best for: Cerita dramatis "lalu apa yang terjadi", penemuan sains, kisah pahlawan brand, fakta unik dengan twist, konten anak.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Bangers&family=Comic+Neue:wght@700&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Bangers', cursive` (400)
  - Label, Tag & Angka: `'Comic Neue', sans-serif` (700, uppercase)
- **Palette**:
  - Aged newsprint `#F2E6C9`, ink `#16141A`
  - Spot colours: red `#E5302C`, yellow `#FFD23A`, blue `#2F80C9` / `#5FB0E5`, pink tint `#F6A6B2`
  - Ben-Day dot tints on every panel background
- **Craft Playbook (MANDATORY)**: Read `references/vintage-comic-craft.md` + use `GerakStudio.comic.panel()`, `comic.burst()`, `comic.sfx()`, `comic.captionBox()`, `print.screenTone()`, `cartoon.drawSpeechBubble()` + `speedLines()`.
- **Audio Mood**: `--mood playful`

---

## 16. `pixel-8bit` — 8-bit Sprite (Arkade Klasik)
*Best for: Tips bergaya game, konten kuis & tantangan, belajar "naik level", proses sederhana sebagai stage game, hook anak & Gen-Z.*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Press Start 2P', monospace` (400; captions 36–44px)
  - Label, Tag & Angka: `'Press Start 2P', monospace` (400, small)
- **Palette**:
  - `GerakStudio.pixel.palettes.eightBit` (16 colours): sky `#4FA4F7`, ground `#2E9E48` / `#8C5430`, hero accents `#FF8A3D`, `#FFD447`, ink `#0B0B14`
  - Or `handheld` 4-green palette for a pocket-console look
  - Grid `scale: 8`, no dither, no scanlines
- **Craft Playbook (MANDATORY)**: Read `references/pixel-art-craft.md` + use `GerakStudio.pixel.buffer({ scale: 8 })` → `pixel.present({ palette: 'eightBit' })`, `pixel.sprite()` (ASCII sprites), `pixel.frame()`, `pixel.snap()`, `pixel.wipe()`.
- **Audio Mood**: `--mood playful`

---

## 17. `lowpoly-90s` — 90s Low Poly (Diorama 3D Retro)
*Best for: Geografi & alam, membangun dunia, nostalgia teknologi, explainer ala game, cerita perjalanan & "cara dunia bekerja".*

- **Google Fonts Lock**:
  ```html
  <link href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=VT323&display=swap" rel="stylesheet">
  ```
- **Font Roles (STRICT)**:
  - Judul, Headline & Caption: `'Chakra Petch', sans-serif` (700)
  - Label, Tag & Angka: `'VT323', monospace` (400)
- **Palette**:
  - Sky `#3B5BA9` → `#E9A8B8` → `#F7D6A8`, horizon fog `#E9B8C0`
  - Terrain ramp: water `#2F6FB0`, sand `#E3C98A`, grass `#7DBA4A` / `#4E8C3A`, rock `#8A7F74`, snow `#F2F4F7`, soil `#6B4A3A`
  - Matte materials only (`lowpoly.mat()`)
- **Craft Playbook (MANDATORY)**: Read `references/lowpoly-90s-craft.md` + use `GerakStudio.lowpoly.terrain()` (+ `heightAt`), `lowpoly.tree()`, `lowpoly.rock()`, `lowpoly.triangulate()`, `lowpoly.jitter()`, `iso.mesh().draw({ snap, fog })` inside `pixel.buffer({ scale: 2 })`.
- **Audio Mood**: `--mood tech`
