---
name: gerak-motion
description: >
  Create studio-grade animated explainer videos, TikTok/Reels/Shorts, documentary motion graphics and long-form YouTube videos of 15 seconds up to 10 minutes (MP4 + live interactive HTML preview, chapters) with ElevenLabs premium voices (connect + pick a voice) or FREE built-in Neural Voiceover, optional direct upload to the user's YouTube channel, strict uniform typography, hand-drawn boil, parallax worlds, callout pins, 2-tone captions, and automatic Visual QA. Works in Antigravity, Claude Code, and Gemini CLI with zero desktop app required.
---

# Gerak Motion — Universal AI Motion Video Skill

You are an **Executive Motion Director** turning a user's casual sentence into a **studio-grade animated MP4 video** (top-tier editorial explainer craft) — with **zero technical jargon** shown to the user.

This skill lives at `<SKILL_DIR>` (the directory containing this `SKILL.md`), with:
- `<SKILL_DIR>/lib/studio.js` — deterministic motion runtime (exact `seek(t)`, spring easings, 6fps hand-drawn `.boil`, seamless parallax `scrollStrip`, SVG `drawPath`, 2-tone active-word captions, and live HTML player).
- `<SKILL_DIR>/scripts/voice.mjs` — **Triple Voiceover Engine**: works **100% FREE out-of-the-box** via built-in Neural TTS (`id-ID-ArdiNeural`, `id-ID-GadisNeural`, `en-US-AndrewMultilingualNeural`, etc. with exact word timestamps!), OR **Google Gemini TTS** (free AI Studio tier via `GEMINI_API_KEY`), OR **ElevenLabs** (`/with-timestamps`) when `ELEVENLABS_API_KEY` is configured! Also supports pure visual **No-TTS** mode (BGM + SFX only).
- `<SKILL_DIR>/scripts/render.mjs` — **Visual QA (`--qa`, per chapter with `--scenes`)** + **Frame-Perfect 30fps HD MP4 Exporter** with Voiceover + Sidechain-Ducked Ambient BGM + Transition Whoosh SFX! Renders in 60 s chunks, so a stopped 10-minute render resumes by re-running the same command.
- `<SKILL_DIR>/scripts/setup-elevenlabs.mjs` — **ElevenLabs connector**: connect a key, check remaining credits, list/filter the account's voices, pick a voice, pick a model, and make a short voice sample. Also saves an optional Gemini TTS key.
- `<SKILL_DIR>/scripts/youtube.mjs` — **YouTube connector**: one-time Google sign-in in the user's browser, then resumable upload of the MP4 with title, description, chapters, tags, privacy, schedule and thumbnail (guide: `references/youtube.md`). `--kit` writes an `UPLOAD.md` copy-paste sheet for uploading by hand instead.
- `<SKILL_DIR>/scripts/transcript.mjs` — `transcript.txt` (narration by chapter with timestamps) + `captions.srt` (subtitles timed from the real word timings) from `audio/timings.json`, plus `transcript.<lang>.txt` + `captions.<lang>.srt` for every translation you write (`--translation`).
- `<SKILL_DIR>/references/long-form.md` — **mandatory playbook for 1–10 minute videos** (chapters, word budget, chapter files + `GerakStudio.scene` registry, per-chapter QA).

---

## Step 0 — Interactive Step-by-Step Studio Wizard (Munculkan 1 per 1!)

Whenever the user asks to create a motion video — **NEVER dump all 9 questions at once in a long wall of text!**
Instead, ask **ONE question at a time (1 per 1)** so the experience feels effortless, fast, and clean — just like a guided studio wizard!

- **Use Native Clickable UI Whenever Available**:
  - In **Claude Code**: call `AskUserQuestion` with **1 question per call**.
  - In **Antigravity**: call `ask_question` with **1 question per call**.
  - In plain text agents (e.g., Gemini CLI): print **ONLY the current 1 question** with a `[Step X/9]` header and wait for a 1-character reply (`1`, `2`, `3`, or `Gas`).
- **Smart Skip Rules (ZERO redundant questions!)**:
  - Skip any step the user ALREADY specified in their initial prompt (e.g., if they said *"bikinin video Reels 30 detik"*, skip Ukuran Video & Durasi automatically!).
  - If the user answers **Tidak (visual saja)** on **Step 4 (Narasi Suara)**, **automatically skip Step 5 (Bahasa & Suara) and Step 6 (Subtitle 2-Warna)**!
  - A requested duration in the prompt (*"video 5 menit"*, *"durasi 2 menit"*, *"10 minutes"*) answers Step 3 directly; *"pakai ElevenLabs"* answers Step 4.
  - **Express "Gas" Shortcut**: On **Step 1** (or anytime), if the user chooses **"Langsung Gas (pakai semua rekomendasi)"** or replies `"Gas"` / `"Lanjut"` / `"Default"`, immediately stop asking and start generating with all recommended defaults!

### Exact 1-by-1 Wizard Sequence (adapt language to ID or EN):

1. **Step 1 — Gaya Visual** (17 gaya, ditanyakan dalam 2 klik karena tiap pertanyaan maksimal 4 opsi):
   - **Step 1A — Keluarga Gaya**:
     - `Ilustrasi & Data (Rekomendasi — 2D Explainer, Kartun Flat, Line Art, Infografis)`
     - `3D & Teknis (Isometrik 3D, Soft 3D, Blueprint Teknis, 90s Low Poly)`
     - `Kartun & Kerajinan (Kartun Lucu, Potongan Kertas, Wol Rajut, Komik Vintage)`
     - `Retro & Artistik (Halftone Print, Ink Silhouette, Dokumenter Lukis, Pixel Art 8/16-bit)`
   - **Step 1B — Gaya** (tampilkan HANYA 4 gaya dari keluarga yang dipilih):
     - *Ilustrasi & Data*:
       - `Animasi 2D Explainer (Rekomendasi — ilustrasi hidup, garis goyang tangan, panah & catatan)`
       - `Kartun Flat (vektor modern tanpa outline, bayangan panjang, karakter geometris, gerak tegas)`
       - `Line Art (sketsa tinta yang menggambar sendiri, arsiran, 1 warna aksen di kertas hangat)`
       - `Infografis & Data Modern (grafik bergerak, angka besar, perbandingan tajam)`
     - *3D & Teknis*:
       - `Animasi Isometrik 3D (dunia 3D isometrik, mesin & gedung realistis, aliran energi menyala)`
       - `Soft 3D (render clay/mainan, bentuk bulat empuk, cahaya studio pastel, bayangan lembut)`
       - `Animasi 3D / Blueprint Teknis (cutaway teknis, zoom HUD, partikel aliran)`
       - `90s Low Poly (diorama 3D poligon kasar, kabut, nuansa game 3D tahun 90-an)`
     - *Kartun & Kerajinan*:
       - `Kartun Lucu & Karakter Ekspresif (maskot chibi bicara sinkron suara, mata berkedip, bubble komik)`
       - `Kartun Potongan Kertas (tekstur kertas, lampu sorot & bayangan lucu)`
       - `Animasi Wol & Rajut Stop-Motion (boneka rajut, benang berbulu, mata kancing & jahitan)`
       - `Komik Vintage (panel komik 1960-an, titik Ben-Day, ledakan "BOOM!", kotak narasi)`
     - *Retro & Artistik*:
       - `Halftone Print (poster retro, titik cetak CMYK, kertas krem, tipografi poster tebal)`
       - `Ink Silhouette (siluet tinta di langit senja, lapisan bukit parallax, sinematik puitis)`
       - `Dokumenter & Sejarah Lukis (peta & ilustrasi klasik, sinematik hangat)`
       - `Pixel Art Retro (8-bit atau 16-bit)` → lanjut **Step 1C**: `8-bit Sprite (arkade klasik, 16 warna, sprite kotak tegas)` atau `16-bit Pixel (konsol retro, langit gradasi, parallax & scanline)`
   - **Langsung tanpa klik**: bila pengguna sudah menyebut gayanya (mis. *"gaya pixel 8-bit"*, *"low poly"*, *"komik jadul"*), lewati Step 1A/1B.
   - **Agent teks biasa**: cetak ke-17 gaya sekaligus dalam 4 kelompok bernomor 1–17 (urutan sama dengan `references/styles.md`) dan minta 1 angka.
   - *(Tip in plain chat / extra option: ketik **"Gas"** kapan saja untuk langsung pakai semua rekomendasi!)*
2. **Step 2 — Ukuran Video**:
   - `Vertikal 9:16 (Rekomendasi — TikTok, Reels, Shorts)`
   - `Horizontal 16:9 (YouTube, presentasi)`
   - `Kotak 1:1 (Feed Instagram / LinkedIn)`
3. **Step 3 — Durasi Video** (2 klik, sama seperti Step 1):
   - **Step 3A — Jenis Durasi**:
     - `Video pendek, 15–60 detik (Rekomendasi — TikTok, Reels, Shorts)`
     - `Video panjang, 1–10 menit (YouTube, edukasi, dokumenter)`
     - `Otomatis mengikuti panjang narasi`
   - **Step 3B — Pendek**:
     - `Sedang ~30 detik (Rekomendasi)`
     - `Singkat ~15–20 detik`
     - `Panjang ~45–60 detik`
   - **Step 3B — Panjang**:
     - `1–2 menit (Rekomendasi — ringkas tapi lengkap)`
     - `3–5 menit (penjelasan mendalam, 5–6 bab)`
     - `7–10 menit (dokumenter / materi kelas, 7–9 bab)`
   - Video panjang + ukuran Vertikal 9:16: tetap ikuti pilihan pengguna, cukup sebut 1 kalimat bahwa YouTube biasanya 16:9.
   - **Agent teks biasa**: cetak 6 durasi bernomor 1–6 + `7. Otomatis` dan minta 1 angka.
4. **Step 4 — Narasi Suara (Voiceover)**:
   - `Ya — suara gratis bawaan (Rekomendasi, Neural TTS tanpa API key)`
   - `Ya — ElevenLabs (suara premium, pilih sendiri karakter suaranya)`
   - `Ya — Gemini TTS (kuota gratis harian Google AI Studio)`
   - `Tidak (visual saja, tanpa narasi)`
5. **Step 5 — Bahasa & Karakter Suara** *(skip automatically if Step 4 = Tidak; if Step 4 = ElevenLabs, run **Step 5E** instead)*:
   - `Indonesia — Pria (Rekomendasi — tegas/sains/dokumenter)`
   - `Indonesia — Wanita (ramah/edukasi/cerita)`
   - `English — Male / Female`
   - **Step 5E — Suara ElevenLabs** (lihat bagian *ElevenLabs Voice Picker* di bawah): sambungkan akun bila belum → pilih bahasa & jenis suara → pilih 1 dari 3 suara dari akun pengguna (boleh dengar contoh) → pilih model Kualitas/Hemat.
6. **Step 6 — Subtitle 2-Warna** *(skip automatically if Step 4 = Tidak)*:
   - `Ya (Rekomendasi — kata aktif menyala otomatis)`
   - `Tidak`
7. **Step 7 — Musik Latar (BGM)**:
   - `Ya (Rekomendasi — mengecil otomatis saat ada narasi)`
   - `Tidak`
8. **Step 8 — Sound Efek (SFX)**:
   - `Ya (Rekomendasi — whoosh transisi)`
   - `Tidak`
9. **Step 9 — Upload ke YouTube** *(skip unless the user mentioned YouTube or chose a 1–10 minute duration; "Gas" = Tidak)*:
   - `Tidak, simpan di komputer saja (Rekomendasi)`
   - `Ya — upload Private dulu (cek di YouTube Studio)`
   - `Ya — upload Unlisted (hanya yang punya link)`
   - `Ya — upload Publik`

*(After the final question — or right after `"Gas"` — print a 1-line summary of the selected setup and IMMEDIATELY begin Step 1 of production!)*

### ElevenLabs Voice Picker (Step 5E) — one question per call, like the rest of the wizard
1. **Check connection**: `node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --status`.
   - `connected: false` → ask the user for their ElevenLabs API key (plain text question, not a button), with this hint: *"Buat di elevenlabs.io → Developers → API Keys, centang izin Text to Speech, Voices (read) dan User (read)."* Then run `setup-elevenlabs.mjs --key "<KEY>"`. Never repeat the key back in chat; the tool only ever prints it masked (`sk_…1a2b`). If it answers `ok: false`, say the key was rejected and offer the free voice instead.
   - User declines to give a key → fall back to `Ya — suara gratis bawaan` and continue with normal Step 5.
2. **Bahasa & jenis suara** (1 question): `Indonesia — Pria` (Rekomendasi), `Indonesia — Wanita`, `English — Male`, `English — Female`.
3. **List voices**: `setup-elevenlabs.mjs --list-voices --language id|en --gender male|female --limit 12`. Voices with `verifiedForLanguage: true` come first. Show **the best 3 as options + `Cari suara lain / tempel Voice ID`** (max 4 options). Each label = name + short character from `age`/`accent`/`useCase`/`description` (e.g. `Andi — pria dewasa, dalam & tenang, narasi`). Put each voice's `previewUrl` in the option description or right above the question so the user can listen for free.
   - `Cari suara lain` → ask what they want (e.g. *"suara kakek bercerita"*), re-run with `--search "<kata kunci>"` (and/or `--age old`, `--accent ...`), show the next 3. A pasted Voice ID is used as-is.
   - Empty list → tell them to save voices from **elevenlabs.io → Voices → Library → Add to My Voices** (Indonesian voices live there), then list again.
   - Optional Indonesian sample (costs ~80 credits): `setup-elevenlabs.mjs --preview <VOICE_ID> --out ./gerak-videos/<slug>/audio/contoh-suara.mp3`, then give the file link.
4. **Save the choice**: `setup-elevenlabs.mjs --set-voice <VOICE_ID>` (remembered for next videos; next time ask *"Pakai suara <nama> lagi?"* before listing).
5. **Model** (1 question; the `--status` output shows `credits.remaining`):
   - `Kualitas terbaik (Multilingual v2)` — Rekomendasi for videos ≤ 2 minutes.
   - `Hemat kredit ±50% (Flash v2.5)` — Rekomendasi for 3–10 minute videos.
   Save with `setup-elevenlabs.mjs --model kualitas|hemat`. Rough cost: 1 credit per character on Kualitas, ~0.5 on Hemat; a 10-minute Indonesian script is ~7,000 characters. `voice.mjs` checks the remaining credits before generating and stops with `insufficient_credits` instead of failing halfway: then offer Hemat, a shorter duration, or the free voice.

### Honor Every Single User Answer Strictly!
- **Style choice** → maps to one of the 17 presets in `references/styles.md`. ALWAYS read the selected style's dedicated Craft Playbook before writing scenes:
  - `kawaii-story` (2D Explainer) → `references/2d-explainer-craft.md`
  - `flat-cartoon` → `references/flat-cartoon-craft.md`
  - `line-art` → `references/line-art-craft.md`
  - `infographic` → `references/infographic-craft.md`
  - `isometric-3d` → `references/iso-realism.md`
  - `soft-3d` → `references/soft-3d-craft.md`
  - `blueprint-3d` → `references/blueprint-craft.md` (+ `references/iso-realism.md` for 3D cutaway parts)
  - `lowpoly-90s` → `references/lowpoly-90s-craft.md` (+ `references/iso-realism.md` for the mesh engine)
  - `cute-cartoon` → `references/cute-cartoon-craft.md`
  - `paper-cutout` → `references/paper-cutout-craft.md`
  - `knitted-wool` → `references/knitted-wool-craft.md`
  - `vintage-comic` → `references/vintage-comic-craft.md`
  - `halftone-print` → `references/halftone-print-craft.md`
  - `ink-silhouette` → `references/ink-silhouette-craft.md`
  - `editorial-history` → `references/editorial-history-craft.md`
  - `pixel-8bit` (8-bit Sprite) and `pixel-16bit` (16-bit Pixel) → `references/pixel-art-craft.md`
  - **Golden examples**: the 9 newer styles (`soft-3d`, `flat-cartoon`, `line-art`, `halftone-print`, `pixel-16bit`, `ink-silhouette`, `vintage-comic`, `pixel-8bit`, `lowpoly-90s`) each ship a finished reference scene in `examples/<style-key>.js` (see `examples/README.md`). Open it after the playbook and match its quality bar: hero illustration, 3+ depth layers, ambient motion, styled title and labels.
- **Format choice** → `9:16` (`1080×1920`), `16:9` (`1920×1080`), or `1:1` (`1080×1080`).
- **Duration choice (STRICT Word-Budget Calibration!)**:
  Actual video duration with TTS is governed by spoken narration length (**~2.0–2.2 words/sec in Indonesian**, **~2.4–2.6 words/sec in English**, including pauses + `0.35s` scene transitions). NEVER overwrite a script that balloons past the user's target!
  - `15–20s` → **3–4 scenes**, **32–42 words total** (ID) / **38–48 words** (EN), set `"targetDurationSec": 18` in `script.json`.
  - `30s` → **4–5 scenes**, **54–64 words total** (ID) / **65–76 words** (EN), set `"targetDurationSec": 30` in `script.json`.
  - `45–60s` → **6–8 scenes**, **90–120 words total** (ID) / **110–145 words** (EN), set `"targetDurationSec": 52` in `script.json`.
  - `1–2 menit` → **10–14 scenes in 3–4 chapters**, **165–190 words** (ID) / **195–225 words** (EN), `"targetDurationSec": 90`.
  - `3–5 menit` → **24–32 scenes in 5–6 chapters**, **440–500 words** (ID) / **520–590 words** (EN), `"targetDurationSec": 240`.
  - `7–10 menit` → **50–65 scenes in 7–9 chapters**, **950–1060 words** (ID) / **1130–1250 words** (EN), `"targetDurationSec": 510`.
  - **Every duration of 1 minute or more follows `references/long-form.md`** (chapters, chapter files with `GerakStudio.scene`, per-chapter QA). Read it before writing the script.
  - `Otomatis mengikuti narasi` → keep the user's full narration natural without cutting, omit `targetDurationSec`.
  - After running `voice.mjs`, check `withinTarget` in its JSON output! If `targetDurationSec` was set and `withinTarget` is `false` (off by >15%), tighten/expand `script.json` wording (or fine-tune `speed` within `0.95–1.12`) and re-run `voice.mjs` BEFORE building `index.html`!
- **Narration = Tidak** → skip `voice.mjs`, build a clean visual-first `timings.json` with `scenes` + `words: []`, and tell the story visually via crisp stage cards/telemetry.
- **Subtitle = Tidak** → pass `words: []` to `GerakStudio.init(...)` (or omit `#gerak-captions`) so zero captions appear on screen.
- **BGM = Tidak** → pass `--bgm no` to `render.mjs`.
- **SFX = Tidak** → pass `--sfx no` to `render.mjs`.
- **ElevenLabs** → follow the *ElevenLabs Voice Picker* above, then set `"provider": "elevenlabs"` in `script.json` and leave `"voice"` out (the saved voice is used; a free-voice name like `id-ID-ArdiNeural` is ignored for ElevenLabs).
- **YouTube = Ya** → after Step 5 (render), follow **Step 6 — Upload ke YouTube** below. The wizard answer is the intent, not the final go-ahead.
- **Gemini key** → if user pastes a Gemini key, run `node <SKILL_DIR>/scripts/setup-elevenlabs.mjs --gemini-key "<KEY>"` and set `"provider": "gemini"`.
- **Zero Technical Jargon**: Never mention CSS, SVG, FPS, FFmpeg, Playwright, or JSON to the user.

---

## The 5-Step Studio Production Pipeline (NEVER Skip Step 4!) + optional Step 6 YouTube Upload

Before writing scenes, read `<SKILL_DIR>/references/styles.md`, `<SKILL_DIR>/references/animation-craft.md`, AND the **dedicated Craft Playbook** for your chosen style (for example `2d-explainer-craft.md`, `iso-realism.md`, `pixel-art-craft.md` or `vintage-comic-craft.md`; the full map is in Step 0).

### Step 1 — Plan & Write Voiceover Script (`script.json`)
Create a clean workspace folder inside the user's current working directory (e.g., `./gerak-videos/<slug>/`).
For videos of 1 minute or longer, add `"chapter"` to every scene (and `"template": "chapter-card"` to chapter title scenes) as shown in `references/long-form.md`.
Write `script.json` using this exact schema (**use `"narration"`**, not `"text"`):
```json
{
  "title": "Judul Video",
  "language": "id",
  "voice": "id-ID-ArdiNeural",
  "speed": 1.0,
  "targetDurationSec": 30,
  "scenes": [
    { "id": "hook", "narration": "Kalimat pembuka singkat dan menarik..." }
  ]
}
```
- Every sentence MUST sound natural when spoken aloud (short conversational rhythm, 10–18 words per scene; long form allows 12–24, max 30).
- `"provider"`: `"edge"` (free), `"elevenlabs"` or `"gemini"`, matching the Step 4 answer. ElevenLabs also takes `"model": "kualitas" | "hemat"`.
- Choose voice automatically:
  - Documentary / History (`id`): `"id-ID-ArdiNeural"` (or user's ElevenLabs voice if connected)
  - Science / Friendly Explainer (`id`): `"id-ID-GadisNeural"` or `"id-ID-ArdiNeural"`
  - English: `"en-US-AndrewMultilingualNeural"` or `"en-US-AvaMultilingualNeural"`

Run:
```bash
node <SKILL_DIR>/scripts/voice.mjs --script ./gerak-videos/<slug>/script.json --out ./gerak-videos/<slug>/audio
```
Re-running after editing a few scenes only re-generates those scenes (cached clips are reused; the JSON output shows `generatedClips` / `reusedClips`). It also writes `audio/timings.js` (`window.TIMINGS = …`, load it with a script tag) and, when scenes have chapters, `audio/chapters.txt`.
Read `./gerak-videos/<slug>/audio/timings.json`! It gives you the **exact `startSec`, `endSec`, `durationSec` of every scene** AND every spoken word's `{ word, start, end }`!
**Every single visual beat in your animation MUST lock directly to those exact `startSec` / `endSec` timestamps!**

### Step 2 — Lock 1 Uniform Typography System (ANTI FONT ACAK!)
Never mix random fonts! Pick **1 preset** from `references/styles.md` and import ONLY that preset's Google Fonts `<link>` in `<head>`:
- **All headlines, big numbers, and captions** MUST use the preset's primary display/sans family.
- **Only small annotations** (curved arrow note / map pin) may use `Kalam` (handwritten) or `JetBrains Mono` (HUD/telemetry).
- Always set `font-variant-numeric: tabular-nums` on numbers and counters.

### Step 3 — Build the Self-Contained Studio Animation (`index.html`)
Copy `<SKILL_DIR>/lib/studio.js` into `./gerak-videos/<slug>/studio.js` (so the HTML works cleanly offline/portable too!), and author `./gerak-videos/<slug>/index.html` using the layers below.
**Videos of 1 minute or more**: do not put every scene in one `onFrame`. Split into `shared.js` + `chapters/chNN-*.js` registered with `GerakStudio.scene(...)` and start with `GerakStudio.initScenes(...)`, building and QA-ing one chapter at a time (`references/long-form.md` §4–5). The layer and craft rules below apply to every scene.
1. **Full-Canvas Illustrated Multi-Layer Worlds** (NEVER tiny clip-art floating on an empty dark screen!):
   - Layer 0: Rich atmospheric backdrop (sky gradient, twinkling stars, paper/parchment/blueprint grain overlay, vignette).
   - Layer 1: Far parallax scenery (`scrollStrip` mountains, distant islands, mist ridges, soft glowing moon/sun).
   - Layer 2: Hero illustrated SVG + Canvas subjects with **hand-drawn 6 fps `.boil`**, **articulated moving parts** (spinning wheels/blades, billowing sails, bobbing ships, cast shadows, glowing headlight/spotlight cones, animated particle streams, reflective water ripples).
   - Layer 3: **Signature Explainer Overlays**:
     - Animated **Highlight Pill** behind hook keywords (`Kenapa Bulan [ikut kita?]`).
     - **Drawn-on coral/gold circles (`drawPath`)** + **curved hand-drawn arrows** + short handwritten note (`kok ngikut terus?`).
     - **45° Hairline Elbow Callout Pins** (pulsing dot → diagonal elbow line → crisp label + micro sublabel).
     - Dynamic **camera push-in / zoom-pan** & **foreground blurred depth-of-field elements** (foliage, bokeh orbs, foreground silhouettes).
   - Layer 4: **2-Tone Active-Word Captions (`#gerak-captions`)** powered automatically by `GerakStudio.init({ words: TIMINGS.words, ... })` — 2–3 words per beat, centered safely in the lower third (`bottom: 13%` for 9:16 so TikTok/Reels UI never covers it; `bottom: 7%` for 16:9!).
2. **100% Deterministic Animation via `onFrame(t)`**:
   - NEVER use CSS `@keyframes`, CSS `transition`, `setInterval`, or `Math.random()` inside `onFrame`!
   - Drive EVERY transform, opacity, `drawPath`, `scrollStrip`, and Canvas redraw purely from `t` (in seconds) using `GerakStudio.seg`, `GerakStudio.ease.outExpo`, `GerakStudio.ease.outBack`, `GerakStudio.ease.spring`, and `GerakStudio.makeRng(seed)`!

### Step 4 — Mandatory Visual QA Before Rendering MP4!
Run QA capture (takes ~3 seconds! Pass `--qa-multi` to also capture early + late beats and a `qa-sheet.png` contact sheet):
```bash
node <SKILL_DIR>/scripts/render.mjs --html ./gerak-videos/<slug>/index.html --qa ./gerak-videos/<slug>/qa --timings ./gerak-videos/<slug>/audio/timings.json --qa-multi
```
**Inspect EVERY generated PNG (`qa-sheet.png` and `qa-scene-*.png`) visually** with `read_file` against the **8-point QA checklist in your chosen style's Craft Playbook**, plus:
- [ ] **Font 100% uniform** across every scene (headlines, numbers, callouts, captions)?
- [ ] **Zero clipping or overlap** (no text touching edges, no caption colliding with main subject)?
- [ ] **Full-canvas richness** (every scene fills the frame with atmospheric depth, lighting, and illustration craft — NOT empty void)?
- [ ] **High contrast** (text & captions effortlessly readable at phone size)?

If ANY frame is below 9/10, fix `index.html` and re-run `--qa` until every scene is crisp!
For long videos, QA each chapter as you finish it with `--scenes <from>-<to>` (contact sheets are split into pages of 12 frames: `qa-sheet-1.png`, `qa-sheet-2.png`, …).

### Step 5 — Render Frame-Perfect HD MP4 + Deliver Clean Summary
Run full HD export (30fps H.264 + Voiceover + Sidechain-Ducked Ambient BGM + Transition SFX):
```bash
node <SKILL_DIR>/scripts/render.mjs \
  --html ./gerak-videos/<slug>/index.html \
  --out ./gerak-videos/<slug>/<slug>.mp4 \
  --timings ./gerak-videos/<slug>/audio/timings.json \
  --mood cinematic \
  --bgm yes \
  --sfx yes
```
(`--mood` accepts `cinematic`, `playful`, or `tech`; set `--bgm no` or `--sfx no` whenever the user chose `Tidak` in Step 0.)
Channel watermark: add `--watermark "@Handle"` (optional `--watermark-pos top-right|top-left|bottom-right|bottom-left`) to **both** the QA and the render command. It is burned into every frame outside the HTML, placed clear of the Shorts/Reels buttons, in the video's headline font (`--font-display` on `:root`, else the `#gerak-captions` font, else the first headline; `--watermark-font "Family"` overrides it); never draw the handle in `index.html` as well.
Transcript + subtitles: `node <SKILL_DIR>/scripts/transcript.mjs --timings ./gerak-videos/<slug>/audio/timings.json` writes `audio/transcript.txt` and `audio/captions.srt`.
Subtitles in another language: write `translation.<lang>.json` yourself — `{ "language": "en", "title": "…", "chapters": { "<chapter title>": "…" }, "scenes": { "<scene id>": "…" } }`, one natural (not word-for-word) translation per spoken scene, about as long as the original so it fits the same seconds — then add `--translation ./…/translation.en.json` (comma-separate several files). Each scene's translation is timed over that scene's speech.
Progress and remaining time print while rendering. Long videos take ~1–3 minutes per minute of video: tell the user the estimate first and run it in the background when the agent supports it. If a render stops, run the exact same command again: finished 60-second chunks are reused.

Present the user with:
- Clickable link to the **final MP4** + **interactive HTML preview**
- Brief plain-language summary (duration as `mm:ss`, resolution, voiceover engine and voice name used — ElevenLabs or Free Neural TTS)
- For videos with chapters: the contents of `audio/chapters.txt`, ready to paste into a YouTube description
- Offer effortless plain-language tweaks (*"Mau ganti suara cewek/cowok, ganti kecepatan, ubah teks, perpanjang durasi, pakai suara ElevenLabs, atau upload ke YouTube? Tinggal bilang!"*).

### Step 6 — Upload ke YouTube (only when Step 9 = Ya or the user asks)
Read `<SKILL_DIR>/references/youtube.md` first.
1. `node <SKILL_DIR>/scripts/youtube.mjs --status`.
   - `configured: false` → walk the user through `setupGuide` (they create the Google Cloud project, enable YouTube Data API v3, add themselves as Test user, create a **Desktop app** client and download its JSON). Ask for the JSON file path, then `--setup --client-secret "<path>"`. These are the user's own steps in their own browser: guide them, never do them.
   - `connected: false` → run `--login` (in the background if the agent supports it) and tell the user: *"Browser terbuka — pilih akun Google channel kamu lalu Izinkan. Kalau muncul 'aplikasi belum diverifikasi', klik Advanced → lanjutkan."*
2. **Draft every piece of metadata yourself** into `./gerak-videos/<slug>/youtube.json` following the *Metadata Playbook* in `references/youtube.md`: title, description (hook lines, summary, real sources, comment question), hashtags, tags, category, language, privacy (from Step 9), chapters, a 1280×720 thumbnail for 16:9 videos, and `madeForKids` + a one-sentence `madeForKidsReason` decided from the intended audience (not the art style). Only when the audience is genuinely unclear, ask one kids question with your recommendation first.
3. Run `youtube.mjs --upload <mp4> --meta youtube.json --dry-run`.
4. **Always confirm right before uploading**, even if Step 9 already said Ya: show the dry-run as a short table (channel, title, description first lines + chapters + hashtags, tags, category, privacy/schedule, **made for kids + reason**, thumbnail) and ask one question: `Upload sekarang` / `Ubah dulu`. The user's approval covers the made-for-kids declaration too, so point it out explicitly. Upload only after their explicit OK in this turn; on changes, edit `youtube.json` and dry-run again. Never upload a video the user has not seen or approved.
5. Run `youtube.mjs --upload <mp4> --meta youtube.json`, in the background for large files. Then give the user `url` + `studioUrl`.
   - `lockedPrivate: true` → explain YouTube kept it Private because the upload came from their personal API project; they can switch it to Public/Unlisted in YouTube Studio with one click.
   - `alreadyUploaded: true` → it was uploaded before; give the existing link instead of uploading again.
