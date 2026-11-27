# 03 — Scene Spec (Format Data Video)

> Scene Spec adalah **kontrak** antara AI, editor UI, dan engine render. Implementasinya ada di `packages/scene-spec` sebagai skema **Zod**. Tipe TypeScript dihasilkan dengan `z.infer`, dan JSON Schema untuk structured output LLM dihasilkan otomatis (`zod-to-json-schema` atau `z.toJSONSchema` di Zod 4).
>
> **Aturan emas:** setiap perubahan skema wajib menaikkan `SPEC_VERSION`, menyertakan fungsi migrasi di `packages/scene-spec/src/migrations/`, dan menambah fixture test.

---

## 1. Konvensi

| Konvensi | Nilai |
|----------|-------|
| Satuan waktu | **frame** (integer) untuk data tersimpan. Detik hanya dipakai di UI dan prompt AI, lalu dikonversi dengan `secToFrames(sec, fps)` |
| Koordinat | Sistem 0–1000 relatif terhadap sisi pendek kanvas, dengan titik (0,0) di tengah. Dengan begitu layout bisa dipakai di semua rasio. Helper `toPx()` di engine |
| Warna | Hex `#RRGGBB`/`#RRGGBBAA` **atau** token tema `"$primary"`, `"$bg"`, `"$accent2"` |
| Font | Token tema `"$display"`, `"$body"`, atau nama font dari Brand Kit |
| ID | Huruf/angka/`_`/`-` (maks. 40; contoh `nanoid(10)` atau `title`). Unik di antara storyboard, di antara adegan, dan di antara elemen **dalam satu adegan** (agar adegan yang dibuat paralel oleh AI boleh memakai id seperti `title`). Dilarang berisi `/` atau `@` karena dipakai selector patch |
| Teks | String biasa. Penekanan inline memakai markup mini `**tebal**` dan `==sorot==` |

## 2. Struktur Tingkat Atas

```ts
const SPEC_VERSION = 3;

ProjectDocument = {
  specVersion: 3,
  id: string,
  meta: {
    title: string,
    brief: string,                    // brief asli pengguna
    language: 'id' | 'en' | string,   // BCP-47
    audience?: string,                // "anak SD", "profesional", ...
    createdAt: string, updatedAt: string,
  },
  settings: {
    aspect: '16:9' | '9:16' | '1:1' | '4:5',
    width: number, height: number,    // diturunkan dari aspect + preset, mis. 1080×1920
    fps: 24 | 25 | 30 | 60,
    themeId: ThemeId,
    themeOverrides?: Partial<ThemeTokens>,
    brandKitId?: string,
    seed: number,                     // untuk noise/partikel deterministik
    motionStyle?: MotionStyle,        // Gaya Gerak level proyek (11-PRODUCT-STRATEGY §4.1)
    beatMap?: { bpm: number, beats: number[] /* frame */ },   // hasil deteksi ketukan musik
    formats?: ('16:9'|'9:16'|'1:1'|'4:5')[],                  // rasio tambahan untuk ekspor multi-format
    languageVariants?: { lang: string, narration: Record<string /*storyboardId*/, string>, onScreen: Record<string, string> }[],
  },
  storyboard: StoryboardScene[],      // hasil tahap perencanaan
  scenes: Scene[],                    // hasil tahap animasi (urutan = urutan putar)
  audio: AudioTrackSet,
  captions: CaptionTrack,
  assets: AssetRef[],
}
```

### 2.1 StoryboardScene
```ts
StoryboardScene = {
  id: string,
  order: number,
  title: string,                      // label pendek untuk kartu
  narration: string,                  // teks yang dibacakan VO ('' bila tanpa narasi)
  onScreenText?: string,              // teks utama yang tampil di layar
  visualIntent: string,               // deskripsi visual bahasa natural untuk AI tahap 2
  layoutHint?: LayoutHint,            // 'title' | 'split' | 'list' | 'stat' | 'quote' | 'diagram' | 'map' | 'character' | 'fullscreen-visual'
  targetDurationSec: number,
  status: 'draft' | 'approved' | 'generating' | 'ready' | 'error',
}
```

### 2.2 Scene
```ts
Scene = {
  id: string,
  storyboardId: string,
  name: string,
  recipe: RecipeId,                   // shot recipe yang dipakai (10-VISUAL-QUALITY §2), mis. 'hero-landscape-title'
  durationInFrames: number,
  durationLocked: boolean,            // true = tidak ikut durasi VO
  background: Background,
  sceneKit?: { kitId: string, variant?: string },   // layer latar ilustratif dari pustaka (laut, pelabuhan, gunung, ...)
  atmosphere?: { color, strength: number /*0..1*/, fog?: boolean },   // atmospheric perspective otomatis berdasarkan depth
  lighting?: { preset: 'day'|'golden-hour'|'sunset'|'night-moon'|'interior-warm'|'studio', direction?: number /*derajat*/ },
  look?: LookOverride,                // menimpa look tema untuk adegan ini (§3.6)
  ambient: AmbientPreset[],           // minimal 2 (lihat validasi §4)
  camera?: Camera2D,                  // pan/zoom seluruh adegan (Ken Burns)
  stage3d?: Stage3D,                  // bila ada elemen model3d
  elements: Element[],                // urutan = z-order (index 0 paling belakang)
  transitionIn?: Transition,          // transisi dari adegan sebelumnya
  notes?: string,                     // catatan AI/pengguna, tidak dirender
  generatedBy?: { provider: string, model: string, at: string },
  validation?: { warnings: string[] },
}
```

## 3. Elemen

Semua elemen memiliki basis yang sama:

```ts
BaseElement = {
  id: string,
  type: ElementType,
  name: string,                       // nama di layer list ("Judul", "Ikon roket")
  from: number,                       // frame mulai relatif ke awal adegan
  duration?: number,                  // default: sampai akhir adegan
  transform: {
    x: number, y: number,             // 0-1000 koordinat (lihat §1)
    width?: number, height?: number,
    rotation?: number,                // derajat
    scale?: number,                   // default 1
    anchor?: [number, number],        // 0..1, default [0.5, 0.5]
    opacity?: number,                 // 0..1
  },
  depth?: number,                     // 0 = paling dekat kamera, 1 = horizon. Mengatur parallax, kabut, DoF (default 0.3)
  shadow?: { kind: 'contact'|'drop'|'long', opacity, blur, offset? },
  enter?: AnimationPreset,            // animasi masuk
  exit?: AnimationPreset,             // animasi keluar
  emphasis?: AnimationPreset[],       // penekanan di tengah (pulse, wiggle, ...)
  keyframes?: Keyframes,              // animasi kustom per properti (menimpa preset di rentangnya)
  locked?: boolean, hidden?: boolean,
  a11yLabel?: string,                 // deskripsi untuk audio description / ekspor transkrip
}
```

### 3.1 Katalog `type`

| type | Properti khusus | Catatan |
|------|-----------------|---------|
| `text` | `text`, `style: { font, size, weight, color, align, lineHeight, letterSpacing, stroke?, shadow?, highlightColor? }`, `treatment?: TextTreatment`, `emphasisStyle?: { scale, treatment }`, `split?: 'none'\|'word'\|'char'\|'line'`, `maxWidth` | Ukuran font dalam unit 0–1000. `treatment` = `gold-metal\|ink-serif\|chunky-sticker\|poster-shadow\|neon-tube\|clean-bold\|handwritten\|label-tag` (10 §7). Kata dalam `==…==` memakai `emphasisStyle` |
| `illustration` | `source: { libraryId } \| { assetId }` (SVG prop ilustratif dengan bagian bernama), `palette?: { name: string, color }[]` (menimpa variabel palet SVG), `partMotion?: { part: string, preset: 'sway'\|'bob'\|'spin'\|'flap'\|'blink'\|'flicker'\|'wave', amplitude, speed, phase? }[]`, `drawOn?: boolean`, `rimLight?: boolean` | **Elemen utama untuk visual berkualitas.** Bagian bernama (`part-*`) bisa dianimasikan terpisah (follow-through) |
| `face` | `attachTo: elementId`, `anchor: [x,y]` (0..1 di bbox target), `eyes`, `mouth`, `brows?`, `cheeks?: boolean`, `accessory?: 'sunglasses'\|'hat'\|'none'`, `expression: 'happy'\|'excited'\|'curious'\|'surprised'\|'wink'\|'worried'\|'cool'`, `talking?: boolean` | Face rig untuk benda berwajah (10 §5.3). Kedip & napas otomatis |
| `ornament` | `libraryId` (bingkai, garis art-deco, mahkota, pita, cap lilin), `drawOn: boolean`, `color` | Dekorasi tema dengan animasi *draw-on* |
| `route` | `points: [x,y][]`, `style: 'dashed'\|'dotted'\|'solid'`, `progress` (keyframe-able), `traveler?: elementId` | Garis perjalanan di peta; `traveler` bergerak mengikuti progres |
| `shape` | `shape: 'rect'\|'circle'\|'ellipse'\|'line'\|'arrow'\|'polygon'\|'star'\|'blob'`, `fill`, `stroke`, `strokeWidth`, `radius`, `points?`, `drawProgress?` | `drawProgress` 0..1 untuk efek garis tergambar |
| `image` | `assetId`, `fit: 'cover'\|'contain'`, `radius`, `filter?` | Aset dari impor atau AI image |
| `svg` | `markup` (tersanitasi) **atau** `assetId`, `colorize?`, `drawOn?: boolean` | AI boleh membuat SVG sederhana (≤ 8 KB) |
| `icon` | `set: 'phosphor'\|'tabler'`, `iconName`, `color`, `weight` | `iconName` (bukan `name`, yang sudah dipakai sebagai nama layer di bentuk dasar) divalidasi terhadap daftar ikon yang tersedia |
| `lottie` | `assetId` atau `libraryId`, `speed`, `loop`, `colorMap?: { from: '#RRGGBB', to: color }[]` | Pustaka Lottie bawaan per tema |
| `chart` | `chartType: 'bar'\|'line'\|'donut'\|'pie'\|'counter'\|'progress'`, `data: {label,value,color?}[]`, `unit?`, `showValues`, `growFrom?` | Animasi tumbuh otomatis |
| `group` | `children: Element[]`, `layout?: 'free'\|'row'\|'column'\|'grid'`, `gap`, `stagger?: number` | `stagger` = jeda frame antar anak saat masuk |
| `model3d` | `primitive?: 'cube'\|'sphere'\|'cylinder'\|'cone'\|'torus'\|'plane'\|'text3d'`, `libraryId?`, `assetId?` (glTF), `material: MaterialPreset`, `position3d`, `rotation3d`, `scale3d` | Butuh `stage3d` di adegan |
| `particles` | `preset: 'confetti'\|'snow'\|'sparkles'\|'bubbles'\|'stars'\|'dust'`, `count`, `colors` | Deterministik dengan `settings.seed` |
| `character` | `libraryId` (maskot bawaan tema), `pose`, `expression`, `lookAt?`, `talking?: boolean` | `talking` = gerak mulut sinkron dengan amplitudo VO |
| `caption` | `trackRef: 'main'`, `style: CaptionStyle` | Biasanya otomatis, satu per adegan |
| `code` *(v3, Pro)* | `mode` (`svg`\|`canvas`), `source` (badan `function (api)`, ≤ 8.000 karakter), `props?` (≤ 24 `{name, value}`; warna boleh token), wajib `transform.width/height` & `a11yLabel`; maks 1 per adegan | Sandbox (ARCHITECTURE §8, ADR-013). `api`: `frame,t,p,fps,w,h,u,seed,props,rand(i),ease,ctx` |

### 3.2 AnimationPreset
```ts
AnimationPreset = {
  preset: PresetName,
  at?: number,                 // frame relatif terhadap from (untuk emphasis)
  duration: number,            // frame
  easing?: EasingName,
  params?: { direction?: 'left'|'right'|'up'|'down', distance?: number, amount?: number, angle?: number,
             scaleFrom?: number, frequency?: number /* Hz untuk shake/glitch */ },   // objek bertipe (bukan record bebas)
}

PresetName =
  // masuk/keluar
  'fade' | 'slide' | 'scale' | 'pop' | 'blur' | 'rotate' | 'flip' | 'wipe' | 'mask-reveal'
  | 'typewriter' | 'word-by-word' | 'char-cascade' | 'draw-on' | 'bounce' | 'drop' | 'elastic'
  | 'zoom-through' | 'glitch' | 'none'
  // penekanan
  | 'pulse' | 'wiggle' | 'shake' | 'float' | 'spin' | 'highlight-sweep' | 'underline' | 'count-up' | 'heartbeat'
  // gerak berkelanjutan (v2)
  | 'sway'         // goyang rotasi ±amount° (bawaan 4), tidak meluruh, kembali tegak di ujung jendela
  | 'drift'        // geser pelan sejauh distance (bawaan 40) ke direction (bawaan right); MENAHAN posisi akhir setelah jendela
  | 'dash-travel'  // pola garis berjalan pada stroke (path/line/polyline, shape berstroke, route solid):
                   // amount = jumlah ruas sepanjang garis (bawaan 5; ruas 82%, celah 18%), frequency = periode yang lewat per detik (bawaan 1,2)

EasingName =
  'linear' | 'easeInQuad' | 'easeOutQuad' | 'easeInOutQuad' | 'easeInCubic' | 'easeOutCubic'
  | 'easeInOutCubic' | 'easeOutQuart' | 'easeInOutQuart' | 'easeOutExpo' | 'easeInOutExpo'
  | 'easeOutBack' | 'easeInOutBack' | 'easeOutElastic' | 'easeOutBounce' | 'spring-soft'
  | 'spring-snappy' | 'spring-bouncy' | `cubic-bezier(${number},${number},${number},${number})`
```

### 3.3 Keyframes
```ts
Keyframes = { [P in AnimatableProp]?: Array<{ frame: number; value: number | string; easing?: EasingName }> }   // objek dengan satu properti opsional per AnimatableProp
AnimatableProp = 'x' | 'y' | 'scale' | 'rotation' | 'opacity' | 'width' | 'height'
               | 'color' | 'fill' | 'drawProgress' | 'blur' | 'value'   // value = chart/counter
```

### 3.4 Background, Camera, Stage3D, Transition
```ts
Background =
  | { kind: 'solid', color }
  | { kind: 'gradient', stops: {color, pos}[], angle, animate?: 'shift' | 'none' }
  | { kind: 'pattern', pattern: 'dots'|'grid'|'stripes'|'waves'|'confetti', color, bg, scale, drift? }
  | { kind: 'texture', texture: 'paper'|'chalkboard'|'parchment'|'noise', tint? }
  | { kind: 'image', assetId, blur?, dim? }

Camera2D = { keyframes: { frame, x, y, zoom, rotation? }[] }

Stage3D = {
  camera: { type: 'perspective' | 'orthographic', fov?, position: [x,y,z], lookAt: [x,y,z],
            move?: 'orbit' | 'dolly-in' | 'pan' | 'none', moveAmount?: number },
  lights: 'studio-soft' | 'sunset' | 'night' | 'flat' | 'dramatic',
  environment?: 'none' | 'floor' | 'grid' | 'sky',
  fog?: { color, near, far },
}

Transition = { type: 'cut'|'crossfade'|'slide'|'wipe'|'zoom'|'circle-reveal'|'glitch'|'page-turn'
                     |'whip-pan'|'match-cut'|'ornament-wipe'|'ink-bleed'|'dip-to-color',
               duration: number, direction?: 'left'|'right'|'up'|'down', matchElement?: string /* id elemen untuk match-cut */ }
```

### 3.5b MotionStyle (Gaya Gerak)
```ts
MotionStyle = {
  vibe: { energy: number, mood: number, tempo: number, camera: number, density: number, texture: number },   // 0..100
  presetId?: 'halus-elegan'|'memantul-ceria'|'snappy-shorts'|'dokumenter'|'kinetik-cepat'|'retro'|string,
  beatSync?: { cuts: boolean, emphasis: boolean, pulse: boolean },
}
// Scene.motionStyle? dan BaseElement.motionStyle? menimpa level di atasnya (merge dangkal).
// Engine: vibeToMotionStyle(vibe) → { easingFamily, durationScale, staggerScale, overshoot, cameraAmp, ambientScale, lookScale } (fungsi murni)
```

### 3.6 Ambient & Look
```ts
AmbientPreset = {
  preset: 'water-shimmer'|'waves-layered'|'clouds-drift'|'sway'|'bob'|'breathe'|'light-flicker'|'god-rays'|'birds'
        | 'particles-dust'|'particles-embers'|'particles-ash'|'particles-snow'|'particles-fireflies'
        | 'particles-stars'|'particles-petals'|'particles-bubbles'|'particles-rain',
  target?: string,          // id elemen (untuk sway/bob/breathe), kosong = seluruh adegan
  intensity: number,        // 0..1
  depth?: number,           // untuk partikel: lapis kedalaman
  region?: { x, y, width, height },
}

// Look tema didefinisikan di ThemeDefinition.look; adegan/proyek hanya menimpa sebagian
LookOverride = Partial<{
  grain: { amount: number, size: number, animated: boolean },
  texture: { kind: 'paper'|'parchment'|'canvas'|'concrete'|'none', opacity: number },
  vignette: { strength: number, softness: number, color?: string },
  colorGrade: { lut?: string, lift?: [r,g,b], gamma?: [r,g,b], gain?: [r,g,b], saturation?: number },
  bloom: { threshold: number, intensity: number },
  lightLeak: { position: [x,y], color: string, intensity: number },
  dustScratches: { density: number },
  chromatic: { amount: number },
  depthOfField: { focusDepth: number, strength: number },
  motionBlur: { samples: 1|4|8, shutter: number },
}>
```

### 3.5 Audio & Caption
```ts
AudioTrackSet = {
  voiceover: { sceneId: string, assetPath: string, durationInFrames: number, voiceId: string,
               words?: { text: string, startFrame: number, endFrame: number }[] }[],
  music?: { assetPath: string, volume: number, fadeInFrames: number, fadeOutFrames: number, ducking: boolean },
  sfx: { id, assetPath, atFrame: number /* global */, volume }[],
  masterVolume: number,
}

CaptionTrack = {
  enabled: boolean,
  style: { preset: 'clean' | 'bold-pop' | 'karaoke' | 'boxed' | 'kids', position: 'bottom' | 'center' | 'top',
           maxWordsPerLine: number, font, color, highlightColor, bg? },
  // segmen diturunkan otomatis dari voiceover.words. Edit manual disimpan sebagai override
  overrides?: { startFrame, endFrame, text }[],
}
```

## 4. Batasan Validasi (diterapkan oleh Zod `.superRefine`)

1. `from + duration ≤ scene.durationInFrames` untuk setiap elemen (auto-clamp bila lebih, dengan warning).
2. Total durasi video ≤ 600 dtk.
3. Jumlah elemen per adegan ≤ 40 (lebih dari itu → warning performa).
4. Teks harus berada di dalam **safe area** (5% tepi; untuk 9:16 bagian bawah 15% dicadangkan untuk UI platform & caption). Linter memberi warning, bukan error.
5. Kontras teks terhadap latar ≥ 4.5:1 (teks < 60 unit) atau ≥ 3:1 (teks besar). Linter menghitung kontras dari warna latar dominan dan memberi warning plus saran perbaikan otomatis.
6. `icon.iconName` harus ada di indeks ikon; `lottie.libraryId`/`character.libraryId` harus ada di tema aktif.
7. `svg.markup` lolos sanitasi dan ≤ 8 KB. Ilustrasi hasil AI Illustrator disimpan sebagai aset (`illustration.source.assetId`) dengan batas ≤ 40 KB dan ≤ 1.500 node.
10. **Kualitas** (`lintSceneQuality`, warning, lihat `10-VISUAL-QUALITY.md §9`): minimal 3 nilai `depth` berbeda, `ambient.length ≥ 2`, ada kamera drift atau recipe statis, minimal satu elemen `illustration`/`model3d`/`sceneKit` (kecuali recipe `quote-kinetic`), entrance tidak memakai `linear`, elemen bersamaan diberi stagger.
8. Elemen `model3d` hanya valid bila `scene.stage3d` ada.
9. Tidak ada animasi berkedip > 3 kali per detik (WCAG 2.3.1 untuk konten video). `glitch`/`shake` dibatasi oleh linter.

Error validasi dikembalikan dalam format yang ramah LLM (path + pesan + nilai yang diizinkan) untuk dipakai prompt repair (lihat `04-AI-PIPELINE.md §4`).

## 5. Contoh Lengkap (dipangkas)

> Contoh di bawah memakai tema anak dan sengaja disederhanakan untuk menunjukkan struktur. Untuk contoh yang memenuhi standar kualitas visual, lihat §5.1.

```json
{
  "specVersion": 1,
  "id": "p_7Hk2mQ9xZa",
  "meta": { "title": "Kerajaan Sriwijaya", "brief": "Shorts 30 detik tentang Sriwijaya untuk anak SD", "language": "id", "audience": "anak SD", "createdAt": "2026-11-21T10:00:00Z", "updatedAt": "2026-11-21T10:05:00Z" },
  "settings": { "aspect": "9:16", "width": 1080, "height": 1920, "fps": 30, "themeId": "kids-cartoon", "seed": 42 },
  "storyboard": [
    { "id": "sb1", "order": 0, "title": "Pembuka", "narration": "Tahukah kamu? Dulu ada kerajaan laut yang sangat kuat di Sumatra!", "onScreenText": "Kerajaan Sriwijaya", "visualIntent": "Kapal layar kartun berlayar di laut biru, judul besar memantul masuk", "layoutHint": "title", "targetDurationSec": 5, "status": "ready" }
  ],
  "scenes": [
    {
      "id": "s1", "storyboardId": "sb1", "name": "Pembuka", "recipe": "hero-landscape-title", "durationInFrames": 165, "durationLocked": false,
      "ambient": [],
      "background": { "kind": "gradient", "stops": [{ "color": "$sky", "pos": 0 }, { "color": "$sea", "pos": 1 }], "angle": 180 },
      "elements": [
        { "id": "e1", "type": "lottie", "name": "Ombak", "from": 0, "transform": { "x": 0, "y": 380, "width": 1000 }, "libraryId": "kids/waves", "speed": 1, "loop": true },
        { "id": "e2", "type": "svg", "name": "Kapal", "from": 6, "transform": { "x": -40, "y": 220, "width": 360 }, "assetId": "kids/ship",
          "enter": { "preset": "slide", "duration": 24, "easing": "easeOutBack", "params": { "direction": "left", "distance": 600 } },
          "emphasis": [{ "preset": "float", "at": 30, "duration": 120 }] },
        { "id": "e3", "type": "text", "name": "Judul", "from": 18, "transform": { "x": 0, "y": -300, "width": 860 },
          "text": "Kerajaan **Sriwijaya**", "split": "word",
          "style": { "font": "$display", "size": 110, "weight": 800, "color": "$ink", "align": "center", "stroke": { "color": "#FFFFFF", "width": 8 } },
          "enter": { "preset": "pop", "duration": 18, "easing": "spring-bouncy" } },
        { "id": "e4", "type": "particles", "name": "Kilau", "from": 30, "transform": { "x": 0, "y": -300, "width": 900, "height": 300 }, "preset": "sparkles", "count": 24, "colors": ["$accent", "#FFFFFF"] }
      ],
      "transitionIn": { "type": "cut", "duration": 0 }
    }
  ],
  "audio": {
    "voiceover": [{ "sceneId": "s1", "assetPath": "audio/vo/scene-s1.mp3", "durationInFrames": 153, "voiceId": "eleven:xxxx" }],
    "music": { "assetPath": "audio/music/happy-ukulele.mp3", "volume": 0.35, "fadeInFrames": 15, "fadeOutFrames": 45, "ducking": true },
    "sfx": [{ "id": "fx1", "assetPath": "lib:sfx/pop", "atFrame": 18, "volume": 0.6 }],
    "masterVolume": 1
  },
  "captions": { "enabled": true, "style": { "preset": "kids", "position": "bottom", "maxWordsPerLine": 4, "font": "$display", "color": "#FFFFFF", "highlightColor": "$accent" } },
  "assets": []
}
```

### 5.1 Contoh adegan berkualitas (tema `cinematic-story`, recipe `hero-landscape-title`)

```json
{
  "id": "s1", "storyboardId": "sb1", "name": "Pembuka", "recipe": "hero-landscape-title",
  "durationInFrames": 165, "durationLocked": false,
  "background": { "kind": "gradient", "stops": [{ "color": "#0B1433", "pos": 0 }, { "color": "#1F2F66", "pos": 0.7 }, { "color": "#3A3F7A", "pos": 1 }], "angle": 180 },
  "sceneKit": { "kitId": "sea-night", "variant": "calm" },
  "atmosphere": { "color": "#2A3570", "strength": 0.55, "fog": true },
  "lighting": { "preset": "night-moon", "direction": 300 },
  "camera": { "keyframes": [{ "frame": 0, "x": 0, "y": 0, "zoom": 1 }, { "frame": 165, "x": 0, "y": -20, "zoom": 1.06 }] },
  "ambient": [
    { "preset": "particles-stars", "intensity": 0.6, "depth": 1 },
    { "preset": "waves-layered", "intensity": 0.5 },
    { "preset": "water-shimmer", "intensity": 0.7, "region": { "x": 0, "y": 420, "width": 400, "height": 300 } },
    { "preset": "bob", "target": "ship", "intensity": 0.4 }
  ],
  "elements": [
    { "id": "moon", "type": "illustration", "name": "Bulan", "from": 0, "depth": 0.95,
      "transform": { "x": 170, "y": -560, "width": 220 }, "source": { "libraryId": "cine/moon-glow" },
      "enter": { "preset": "fade", "duration": 30, "easing": "easeOutQuart" } },
    { "id": "ship", "type": "illustration", "name": "Kapal jong", "from": 8, "depth": 0.35, "rimLight": true,
      "transform": { "x": -40, "y": 260, "width": 620 }, "source": { "libraryId": "cine/jong-ship" },
      "partMotion": [{ "part": "part-sail-front", "preset": "sway", "amplitude": 2.5, "speed": 0.6 },
                     { "part": "part-flag", "preset": "wave", "amplitude": 8, "speed": 1.4, "phase": 0.3 }],
      "enter": { "preset": "slide", "duration": 40, "easing": "easeOutExpo", "params": { "direction": "left", "distance": 500 } } },
    { "id": "frame", "type": "ornament", "name": "Bingkai art-deco", "from": 10, "depth": 0,
      "transform": { "x": 0, "y": -120, "width": 900, "height": 1500 }, "libraryId": "cine/deco-frame", "drawOn": true, "color": "#D9B45A",
      "enter": { "preset": "draw-on", "duration": 36, "easing": "easeInOutCubic" } },
    { "id": "crown", "type": "ornament", "name": "Mahkota", "from": 30, "depth": 0, "transform": { "x": 0, "y": -620, "width": 160 },
      "libraryId": "cine/crown", "color": "#E8C46A", "enter": { "preset": "pop", "duration": 16, "easing": "easeOutBack" } },
    { "id": "title", "type": "text", "name": "Judul", "from": 40, "depth": 0,
      "transform": { "x": 0, "y": -360, "width": 880 }, "text": "Kerajaan yang namanya\n==HILANG==", "split": "word",
      "style": { "font": "$display", "size": 78, "weight": 700, "color": "#F4EBD0", "align": "center", "lineHeight": 1 },
      "treatment": "ink-serif", "emphasisStyle": { "scale": 2, "treatment": "gold-metal" },
      "enter": { "preset": "word-by-word", "duration": 24, "easing": "easeOutQuart" } }
  ],
  "look": { "grain": { "amount": 0.35, "size": 1.2, "animated": true }, "vignette": { "strength": 0.55, "softness": 0.6 }, "bloom": { "threshold": 0.75, "intensity": 0.4 } },
  "transitionIn": { "type": "dip-to-color", "duration": 12 }
}
```

## 6. Operasi Edit (JSON Patch)

Edit dari chat AI maupun dari UI dinyatakan sebagai **RFC 6902 JSON Patch** relatif terhadap `ProjectDocument`:

```json
[
  { "op": "replace", "path": "/scenes/0/elements/2/style/size", "value": 130 },
  { "op": "replace", "path": "/scenes/0/elements/2/style/color", "value": "#1D4ED8" },
  { "op": "add", "path": "/scenes/0/elements/-", "value": { "id": "e5", "type": "icon", "...": "..." } }
]
```

- Untuk AI, path memakai **ID**, bukan index (`/scenes/@s1/elements/@e3/style/size`). Ini lebih stabil terhadap halusinasi. Resolver `resolveIdPath()` mengubahnya ke path index sebelum diterapkan.
- Patch diterapkan ke salinan, divalidasi ulang, lalu di-commit ke store sebagai **satu langkah undo** dengan label (mis. "AI: Perbesar judul").
- Inverse patch dari Immer disimpan untuk undo.

## 7. Migrasi
```ts
// packages/scene-spec/src/migrations/index.ts
export const migrations: Record<number, (doc: unknown) => unknown> = {
  1: (doc) => ({ ...doc, specVersion: 2 }),  // v2 hanya menambah preset sway/drift/dash-travel
  2: (doc) => ({ ...doc, specVersion: 3 }),  // v3 hanya menambah elemen code
};
export function migrate(doc: unknown): ProjectDocument  // terapkan berurutan lalu parse Zod
```
Setiap migrasi wajib punya fixture `tests/fixtures/spec-v{n}.json` dan test round-trip.

## 8. Semantik Waktu & Animasi (keputusan implementasi T-013 s.d. T-022)

Ditetapkan saat engine ditulis; mengikat bagi semua renderer (preview dan ekspor).

**Timeline**
- Adegan berurutan **tanpa tumpang tindih**: total frame = jumlah `durationInFrames`.
- **Transisi** (`transitionIn`) diputar di `duration` frame pertama adegan masuk (dijepit ke panjang adegan). `progress` = frame lokal / duration (0 di frame pertama, tidak pernah tepat 1). **Adegan keluar terus berjalan**: frame lokalnya = durasinya + frame lokal adegan masuk, jadi animasi elemen menahan keadaan akhir sedangkan ambient (ombak, partikel) tidak membeku. Adegan pertama dengan transisi (mis. `dip-to-color`) bertransisi "dari warna" (tanpa adegan keluar). `cut` atau durasi 0 = tanpa transisi.
- Frame di luar rentang dijepit ke [0, total−1].

**Elemen**
- Jendela tampil: `[from, from+duration)`; tanpa `duration` elemen bertahan sampai adegan usai dan terus ditahan selama transisi keluar.
- Urutan komposisi: dasar (`transform`) → `enter` → `emphasis` → `exit` → `keyframes`.
- **Arah preset** (`params.direction`) = sisi asal untuk masuk dan sisi tujuan untuk keluar: `slide` dari `left` mulai di kiri posisi akhir; keluar ke `left` bergerak ke kiri. Keluar memakai preset yang sama dengan `p` dibalik (1 → 0).
- Easing bawaan: masuk `easeOutCubic`, keluar `easeInCubic`, penekanan `easeInOutCubic`, keyframe `easeInOutCubic` (untuk segmen yang dimulai di keyframe itu).
- Jendela `emphasis` default mulai **setelah** `enter` selesai; jendela keluar default berakhir di akhir elemen (atau akhir adegan). `exit.at` (frame relatif `from`) menimpa awal jendela keluar.
- **Keyframe** memakai frame **relatif awal adegan** (bukan `from` elemen) dan bernilai **absolut** (bukan selisih). Sebelum keyframe pertama dipakai nilai dasar/preset; di dalam rentang dan sesudahnya nilai keyframe **menimpa** hasil preset (nilai terakhir ditahan). Warna hex diinterpolasi; token tema (`$accent`) ditahan sampai keyframe berikutnya.
- `elastic` memakai kurva pegas sendiri (`easeOutElastic` atas kemajuan ber-easing) sehingga benar-benar melampaui ukuran akhir lalu mendarat; `pop` tidak pernah melampaui 1.
- `drift` satu-satunya penekanan yang menahan hasil akhirnya setelah jendela usai; penekanan lain kembali ke dasar. `dash-travel` tidak diterapkan selama `draw-on` masih berjalan (draw-on menang).
- **Ritme (v2):** `motionBeats(scene)` mencatat momen (masuk, awal penekanan, keluar, keyframe) elemen di depan latar jauh (depth < 0,9, bukan partikel). `choreographScene(scene, fps)` (dipakai recipe themes dan tahap ANIMATE/auto-fix) menyebar separuh akhir entrance yang menumpuk di < 35% durasi sampai ±60%, menambah gerak berkelanjutan (`float`/`dash-travel`) pada ilustrasi/svg/route depan yang diam, lalu mengisi jeda > 2 dtk dengan aksen sekali-jalan. Murni dan idempoten.
- Efek berbasis kemajuan (`wipe`, `mask-reveal`, `typewriter`, `word-by-word`, `char-cascade`, `draw-on`) hanya aktif selama p < 1; setelah tuntas keadaannya identik dengan elemen biasa.
- `glitch` hanya menggeser posisi dan menyalakan penanda `glitch` (tanpa menyentuh opacity secara berkedip) agar aman dari kedipan berbahaya (WCAG 2.3.1); `shake` mulai dan berakhir dalam keadaan diam.
- Semua acak/noise berasal dari `settings.seed` + hash id elemen: tanpa `Math.random`, `Date.now`, atau timer di engine (ditegakkan lint), sehingga hasil identik di preview, ekspor, dan saat seek mundur.

**Patch (`applyIdPatch`)**
- Setiap operasi diselesaikan terhadap keadaan terkini (boleh merujuk elemen yang baru ditambahkan lewat ID). `move` mengevaluasi tujuan **setelah** sumber dihapus (RFC 6902).
- `replace` pada **kunci objek yang belum ada** diperlakukan sebagai `add` (inverse = `remove`); kesalahan sebenarnya muncul di validasi skema. `/specVersion` dan `/id` dilindungi; segmen `__proto__`/`constructor`/`prototype` ditolak.
- Dokumen hasil patch selalu divalidasi ulang (skema + semantik); bila gagal, dokumen asli tidak berubah.

**Skema untuk LLM**
- Memakai varian non-rekursif `LLMScene` (grup 1 tingkat; `id`, `storyboardId`, `generatedBy`, `validation` diisi sistem). `params`, `palette`, `colorMap`, dan `keyframes` berbentuk objek/array bertipe (bukan `record` bebas) karena structured output tidak mendukung `additionalProperties` selain `false`. Elemen `code` belum ada di v1.

