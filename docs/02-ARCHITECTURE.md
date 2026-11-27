# 02 — Arsitektur Sistem

> Dokumen ini adalah sumber kebenaran untuk struktur kode, batas modul, kontrak IPC, dan keputusan teknis (ADR). AI Agent **wajib** mengikuti struktur ini. Perubahan arsitektur harus ditulis sebagai ADR baru di §10.

---

## 1. Gambaran Besar

```mermaid
flowchart LR
  subgraph Renderer["Renderer Process (UI · React)"]
    UI[Studio UI<br/>React + React Aria]
    Player[Preview Player<br/>engine runtime]
    Store[(Zustand store<br/>+ undo history)]
  end

  subgraph Preload["Preload (contextBridge)"]
    API[window.gerak<br/>typed API]
  end

  subgraph Main["Main Process (Node)"]
    IPC[IPC Router<br/>zod-validated]
    AI[AI Service<br/>Claude · Gemini]
    TTS[TTS Service<br/>ElevenLabs · Gemini TTS]
    Proj[Project Service<br/>FS + SQLite]
    Keys[Secret Store<br/>safeStorage]
  end

  subgraph Util["Utility Process"]
    RO[Render Orchestrator]
    FF[ffmpeg child processes]
  end

  subgraph Offscreen["Offscreen BrowserWindows (N)"]
    RR[Render Runtime<br/>engine runtime, mode=render]
  end

  UI <--> Store
  UI --> Player
  UI <--> API
  API <--> IPC
  IPC --> AI & TTS & Proj & Keys
  IPC <--> RO
  RO <--> RR
  RO --> FF
  AI -.HTTPS.-> Anthropic[(Anthropic API)]
  AI -.HTTPS.-> Google[(Gemini API)]
  TTS -.HTTPS.-> Eleven[(ElevenLabs API)]
```

**Prinsip utama:**
1. **Satu engine, dua mode.** Paket `@gerak/engine` dipakai di Preview Player (mode `preview`, real-time) dan di Render Runtime (mode `render`, frame-by-frame). Karena kodenya sama, apa yang terlihat di preview identik dengan hasil ekspor.
2. **AI menghasilkan data, bukan kode.** Output AI adalah Scene Spec JSON yang divalidasi Zod (ADR-002). Kode bebas hanya ada di elemen `code`, yang berjalan dalam sandbox (fase 1.x).
3. **Rahasia tinggal di main process.** API key tidak pernah dikirim ke renderer. Semua panggilan HTTP ke AI/TTS dilakukan dari main.
4. **Waktu sebagai fungsi murni.** Semua animasi adalah `f(frame) → state visual`. Tidak boleh ada `requestAnimationFrame`, `Date.now()`, `Math.random()` tanpa seed, atau CSS animation di dalam engine.

## 2. Tech Stack

> Saat setup (task `T-001`), pasang **versi stabil terbaru** dari setiap paket lalu kunci di lockfile. Jangan pakai versi beta.

| Lapisan | Pilihan | Alasan |
|---------|---------|--------|
| Shell | **Electron** (stabil terbaru) | Multi-platform, Chromium bawaan bisa dipakai sebagai renderer video |
| Build | **electron-vite** + Vite | HMR untuk main/preload/renderer, konfigurasi sederhana |
| Bahasa | **TypeScript** `strict: true`, `noUncheckedIndexedAccess: true` | Keamanan tipe untuk agen AI |
| UI | **React 19** | Ekosistem, cocok dengan engine berbasis komponen |
| Komponen aksesibel | **React Aria Components** (Adobe) | Fokus, keyboard, ARIA sudah benar sejak awal → WCAG |
| Styling | **Tailwind CSS v4** + CSS variables dari design tokens | Token-driven, mudah untuk agen |
| State | **Zustand** + **Immer** (patches untuk undo/redo) | Sederhana, patch Immer = basis undo |
| Validasi | **Zod** | Skema Scene Spec, IPC, dan output AI |
| 2D render | DOM + SVG + Canvas 2D (engine sendiri) | Deterministik, tanpa lisensi |
| 3D render | **Three.js** + **@react-three/fiber** + **drei** | MIT, ekosistem besar |
| Lottie | **lottie-web** (`goToAndStop(frame, true)`) | MIT, kontrol per frame |
| Chart | Komponen SVG sendiri (skala dari **d3-scale**, **d3-shape**) | Kontrol penuh atas animasi |
| Ikon | **Phosphor** (UI & konten video) + **Tabler** (konten video tambahan) | MIT, satu gaya visual UI ↔ video |
| AI SDK | **@anthropic-ai/sdk**, **@google/genai** | SDK resmi |
| DB | **better-sqlite3** + **Drizzle ORM** | Cepat, sinkron, cocok untuk main process |
| Video | **ffmpeg** (biner per platform via `ffmpeg-static`/`ffprobe-static`, di-unpack dari asar) | Encoding H.264/VP9/GIF/ProRes |
| Audio waveform | **wavesurfer.js** (UI) / dekode Web Audio | MIT |
| i18n | **i18next** + **react-i18next** | ID & EN |
| Packaging | **electron-builder** + **electron-updater** | DMG/NSIS/AppImage/deb, auto-update |
| Test | **Vitest**, **Testing Library**, **Playwright** (`_electron`), **@axe-core/playwright** | Unit, komponen, E2E, a11y |
| Lint/format | **ESLint** (typescript-eslint, jsx-a11y, react-hooks) + **Prettier** | Konsistensi |
| Monorepo | **pnpm workspaces** + **Turborepo** | Batas paket jelas, cache build |

## 3. Struktur Repository

```
gerak-studio/
├─ CLAUDE.md                       # instruksi untuk AI Agent
├─ docs/                           # dokumen ini
├─ design/                         # tokens.json, prototype.html
├─ package.json  pnpm-workspace.yaml  turbo.json  tsconfig.base.json
├─ apps/
│  └─ desktop/
│     ├─ electron.vite.config.ts
│     ├─ electron-builder.yml
│     ├─ resources/                # ikon app, entitlements mac
│     └─ src/
│        ├─ main/
│        │  ├─ index.ts            # lifecycle, window creation
│        │  ├─ windows/            # mainWindow.ts, renderWindow.ts
│        │  ├─ ipc/                # router.ts + satu file per domain
│        │  │  ├─ router.ts
│        │  │  ├─ project.ipc.ts
│        │  │  ├─ ai.ipc.ts
│        │  │  ├─ tts.ipc.ts
│        │  │  ├─ render.ipc.ts
│        │  │  └─ settings.ipc.ts
│        │  ├─ services/
│        │  │  ├─ secrets.ts       # safeStorage wrapper
│        │  │  ├─ settings.ts
│        │  │  ├─ projects.ts      # FS + atomic write
│        │  │  ├─ db/              # drizzle schema + migrations
│        │  │  ├─ ai.ts            # memanggil @gerak/ai
│        │  │  ├─ tts/             # elevenlabs.ts, gemini-tts.ts
│        │  │  ├─ assets.ts        # impor, sanitasi SVG, thumbnail
│        │  │  ├─ license.ts       # verifikasi lisensi Ed25519, deviceIdHash, gating fitur Pro (ADR-008)
│        │  │  └─ audio/           # beatDetect.ts (BPM/onset), recorder.ts (rekam suara), transcribe.ts
│        │  ├─ render/
│        │  │  ├─ orchestrator.ts  # berjalan di utilityProcess
│        │  │  ├─ ffmpeg.ts
│        │  │  └─ audioMix.ts
│        │  └─ security/           # csp.ts, navigation guards, protocol
│        ├─ preload/
│        │  ├─ index.ts            # expose window.gerak
│        │  └─ render.ts           # preload khusus offscreen window
│        ├─ renderer/              # UI app
│        │  ├─ index.html
│        │  └─ src/
│        │     ├─ app/             # routes, providers, layout
│        │     ├─ features/
│        │     │  ├─ onboarding/
│        │     │  ├─ library/
│        │     │  ├─ create/
│        │     │  ├─ storyboard/
│        │     │  ├─ studio/       # player, timeline, inspector, chat, layers
│        │     │  ├─ export/
│        │     │  ├─ brand-kit/
│        │     │  └─ settings/
│        │     ├─ stores/          # projectStore.ts, uiStore.ts, historyStore.ts
│        │     ├─ lib/             # api client (window.gerak), hooks, format
│        │     └─ i18n/            # id.json, en.json
│        └─ render-runtime/        # halaman yang dimuat offscreen window
│           ├─ index.html
│           └─ main.tsx
├─ tools/                          # @gerak/tools — skrip build/cek: tokens:build, tokens:check, i18n:check, tes aturan lint
├─ packages/
│  ├─ scene-spec/                  # @gerak/scene-spec — Zod schema, types, migrations, JSON Schema export
│  ├─ engine/                      # @gerak/engine — timeline, interpolate, elements, 3D, transitions
│  ├─ ai/                          # @gerak/ai — providers, prompts, pipeline, patch, repair
│  ├─ themes/                      # @gerak/themes — theme packs (data + aset)
│  ├─ ui/                          # @gerak/ui — komponen design system
│  ├─ ipc-contract/                # @gerak/ipc-contract — definisi channel + zod schema bersama
│  └─ config/                      # tsconfig, eslint, tailwind preset bersama
└─ tests/
   ├─ e2e/                         # Playwright Electron
   └─ fixtures/                    # contoh project.json, respons AI rekaman
```

### Aturan dependensi antar paket (ditegakkan lewat ESLint `import/no-restricted-paths`)

```
scene-spec  ← (tidak bergantung ke paket internal lain)
engine      ← scene-spec, themes
themes      ← scene-spec
ai          ← scene-spec, themes        (TIDAK boleh import electron)
ui          ← (tanpa paket internal; hanya React, React Aria, tokens)
ipc-contract← scene-spec
apps/desktop/main      ← ai, scene-spec, ipc-contract, themes
apps/desktop/renderer  ← engine, ui, scene-spec, ipc-contract, themes  (TIDAK boleh import ai/node)
apps/desktop/render-runtime ← engine, scene-spec, themes
```

## 4. Model Proses

| Proses | Tanggung jawab | Catatan keamanan |
|--------|----------------|------------------|
| **Main** | Lifecycle, jendela, IPC router, AI/TTS HTTP, FS, SQLite, secret | Satu-satunya pemegang API key |
| **Renderer (UI)** | Seluruh UI, preview player, state editor | `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false` |
| **Preload** | Mengekspos `window.gerak` (API bertipe) | Hanya fungsi spesifik; tidak mengekspos `ipcRenderer` mentah |
| **Utility process** (`utilityProcess.fork`) | Orkestrasi render, spawn ffmpeg, mixing audio | Agar encoding berat tidak memblokir main |
| **Offscreen BrowserWindow ×N** | Memuat `render-runtime`, menggambar frame sesuai perintah | `offscreen: true`, `show: false`, tanpa akses jaringan (session terpisah + `webRequest` blok semua kecuali `gerak-asset://`) |
| **Main, mode `--mcp`** (T-181) | Biner yang sama dijalankan dengan `--mcp` oleh Claude Code: tanpa jendela, tanpa ikon Dock, tanpa kunci instance; hanya pengaturan, database, proyek, aset, pustaka, render, entitlements, gerbang kode; server MCP di stdio (`apps/desktop/src/main/mcp/`) | stdout hanya JSON-RPC (log ke `mcp.log`); tanpa rahasia/pipeline AI/suara; berbagi `userData` dan folder proyek dengan Studio. Lihat ADR-014 |

## 5. Kontrak IPC

Semua channel didefinisikan di `packages/ipc-contract/src/channels.ts` dengan skema Zod untuk input dan output. Router di main memvalidasi input sebelum memanggil handler.

```ts
// packages/ipc-contract/src/channels.ts (contoh bentuk)
export const channels = {
  'project:list':      { input: z.object({ query: z.string().optional() }), output: z.array(ProjectSummary) },
  'project:open':      { input: z.object({ id: z.string() }), output: ProjectDocument },
  'project:save':      { input: z.object({ id: z.string(), doc: ProjectDocument }), output: z.object({ savedAt: z.string() }) },
  'project:create':    { input: CreateProjectInput, output: ProjectDocument },
  'asset:import':      { input: z.object({ projectId: z.string(), paths: z.array(z.string()) }), output: z.array(AssetRef) },
  'ai:plan':           { input: PlanRequest, output: z.object({ jobId: z.string() }) },      // hasil lewat event
  'ai:generateScenes': { input: GenerateScenesRequest, output: z.object({ jobId: z.string() }) },
  'ai:chatEdit':       { input: ChatEditRequest, output: z.object({ jobId: z.string() }) },
  'ai:cancel':         { input: z.object({ jobId: z.string() }), output: z.void() },
  'tts:synthesize':    { input: TtsRequest, output: z.object({ jobId: z.string() }) },
  'render:start':      { input: RenderRequest, output: z.object({ jobId: z.string() }) },
  'render:cancel':     { input: z.object({ jobId: z.string() }), output: z.void() },
  'settings:get':      { input: z.void(), output: Settings },
  'settings:set':      { input: SettingsPatch, output: Settings },
  'secrets:set':       { input: z.object({ provider: ProviderId, key: z.string().min(8) }), output: z.object({ ok: z.boolean() }) },
  'secrets:test':      { input: z.object({ provider: ProviderId }), output: TestResult },
  'ai:probeProfile':   { input: z.object({ profileId: z.string() }), output: ProviderCapabilities },   // uji kemampuan penyedia kustom
  'ai:listModels':     { input: z.object({ profileId: z.string() }), output: z.array(ModelInfo) },
  'secrets:has':       { input: z.object({ provider: ProviderId }), output: z.boolean() },   // tidak pernah mengembalikan key
  'dialog:openFile':   { input: OpenFileOptions, output: z.array(z.string()) },
  'shell:reveal':      { input: z.object({ path: z.string() }), output: z.void() },
} as const;

// Event satu arah main → renderer
export const events = {
  'job:progress': JobProgress,   // { jobId, stage, pct, message }
  'job:delta':    JobDelta,      // streaming token / scene selesai
  'job:done':     JobDone,       // { jobId, result }
  'job:error':    JobError,      // { jobId, code, userMessage, retryable }
} as const;
```

**Pola job:** operasi panjang (AI, TTS, render) langsung mengembalikan `jobId`. Progres dikirim lewat event. Renderer memakai hook `useJob(jobId)`.

**Error:** semua error dipetakan ke `AppError { code: ErrorCode; userMessage: string (i18n key); retryable: boolean; detail?: string }`. Kode error: `VALIDATION`, `FORBIDDEN`, `AUTH_INVALID`, `QUOTA_EXCEEDED`, `RATE_LIMITED`, `NETWORK_OFFLINE`, `SPEC_INVALID`, `RENDER_FAILED`, `FFMPEG_MISSING`, `DISK_FULL`, `CANCELLED`, `UNKNOWN`.

## 6. Model Data

### 6.1 Struktur folder proyek

```
~/Documents/Gerak Studio/Projects/<slug>-<id>/
├─ project.json          # ProjectDocument (lihat 03-SCENE-SPEC.md)
├─ assets/               # gambar, svg, lottie, model 3d (nama = sha256 + ekstensi)
├─ audio/
│  ├─ vo/scene-<id>.mp3  # narasi per adegan
│  └─ music/
├─ thumbs/               # poster.jpg + per adegan
├─ history/              # snapshot-<timestamp>.json (maks. 50, rotasi)
└─ renders/              # hasil ekspor + .partial chunk
```

- **Atomic write:** tulis ke `project.json.tmp`, `fsync`, lalu `rename`.
- **Protokol aset:** renderer memuat aset lewat protokol kustom `gerak-asset://<projectId>/<path>` (didaftarkan dengan `protocol.handle`). Handler memvalidasi path agar tidak keluar dari folder proyek (cegah path traversal).

### 6.2 SQLite (`userData/gerak.db`)

```ts
projects   { id TEXT PK, title, path, aspect, durationSec, themeId, thumbPath, createdAt, updatedAt, lastOpenedAt }
usage      { id PK, projectId, provider, model, inputTokens, outputTokens, cachedTokens, costUsdEstimate, createdAt, task }
renders    { id PK, projectId, preset, status, outputPath, startedAt, finishedAt, error }
brandKits  { id PK, name, json, createdAt }
templates  { id PK, name, sourceProjectId, json, createdAt }
```

### 6.3 Settings (`userData/settings.json`, divalidasi Zod)
```ts
{
  locale: 'id' | 'en',
  appearance: { theme: 'system'|'light'|'dark'|'high-contrast', reducedMotion: 'system'|'on'|'off', uiScale: 0.9..1.5 },
  ai: { provider: 'anthropic'|'google'|'custom', activeProfileId?: string /* untuk 'custom' */, profiles: AIProfile[] /* 04 §1.4 */, models: { plan: string, scene: string, edit: string, light: string }, maxParallel: 1..8 },
  tts: { provider: 'none'|'elevenlabs'|'gemini', voiceId?: string, speed: 0.7..1.3 },
  render: { workers: 1..8, defaultPreset: PresetId, outputDir: string, hwAccel: boolean },
  projectsDir: string,
  telemetry: { enabled: false }
}
```

## 7. Engine & Render Pipeline

### 7.1 Engine (`@gerak/engine`)

```
engine/src/
├─ time/            interpolate.ts, easing.ts (20+ kurva), spring.ts (deterministik), noise.ts (seeded)
├─ timeline/        resolveTimeline.ts  → menghitung adegan aktif & waktu lokal dari frame global
├─ animate/         keyframes.ts, presets/ (fadeIn, slideUp, pop, typewriter, drawOn, ...)
├─ elements/        Illustration.tsx (SVG ber-part + partMotion), Face.tsx, Ornament.tsx, Route.tsx,
│                   Text.tsx (+ treatments/), Shape.tsx, Image.tsx, Svg.tsx, Icon.tsx, Lottie.tsx, Chart.tsx,
│                   Group.tsx, Model3D.tsx, Particles.tsx, Character.tsx, Caption.tsx, CodeScene.tsx
├─ depth/           parallax.ts, atmosphere.ts (campur warna kabut per depth), sceneKit.tsx (layer latar)
├─ ambient/         waves, waterShimmer, clouds, sway, bob, breathe/blink, godRays, birds, particles/*
├─ recipes/         resolver recipe → layout per rasio + kamera + ambient default
├─ motionStyle/     map.ts (vibe → parameter), presets.ts, merge.ts (proyek → adegan → elemen)
├─ look/            LookPass.tsx (WebGL: grain, texture, vignette, grade/LUT, bloom, lightLeak, DoF, chromatic),
│                   svgFallback.ts, motionBlur.ts (sub-frame sampling saat render)
├─ three/           Stage3D.tsx, cameras.ts, lights presets, materials presets
├─ transitions/     crossfade, wipe, slide, zoom, circleReveal, glitch
├─ backgrounds/     solid, gradient, pattern, noise, paper texture
├─ composition/     Composition.tsx (root), Scene.tsx, layout helpers (safe area per rasio)
├─ readiness/       delayRender-like registry: font, image, lottie, three → Promise "frame siap"
└─ index.ts         export { Composition, renderFrameState, useFrame, ... }
```

**API inti:**
```ts
<Composition spec={doc.spec} frame={frame} mode="preview" | "render" theme={theme} />
useFrame(): { frame, fps, sceneFrame, sceneProgress }   // di dalam elemen
interpolate(frame, [0, 30], [0, 1], { easing: 'easeOutCubic', clamp: true })
spring({ frame, fps, stiffness, damping, mass })         // closed-form, bukan simulasi stateful
waitUntilReady(): Promise<void>                           // dipakai mode render
```

**Preview:** `PlayerController` memakai satu `requestAnimationFrame` **di luar** engine untuk memajukan `frame` sesuai jam audio (`AudioContext.currentTime`), sehingga audio dan video tetap sinkron. Engine sendiri tetap murni.

### 7.2 Render ekspor

```mermaid
sequenceDiagram
  participant UI as Renderer UI
  participant M as Main
  participant O as Orchestrator (utility)
  participant W as Offscreen Window ×N
  participant F as ffmpeg

  UI->>M: render:start(projectId, preset)
  M->>O: start(job)
  O->>O: bagi frame menjadi chunk (mis. 4 × 225 frame)
  par per worker
    O->>W: load render-runtime + spec
    loop setiap frame dalam chunk
      O->>W: seek(frame)
      W->>W: render + waitUntilReady()
      W-->>O: frameReady
      O->>W: webContents.capturePage() / paint event bitmap
      O->>F: tulis raw RGBA ke stdin chunk-k
    end
    F-->>O: chunk-k.mp4 (tanpa audio)
  end
  O->>F: mix audio (VO + musik + ducking) → audio.m4a
  O->>F: concat chunk + mux audio → output.mp4
  O-->>M: progress/done
  M-->>UI: job:progress / job:done
```

- **Capture:** gunakan event `paint` pada offscreen window (`webContents.on('paint', (e, dirty, image) => …)`) dengan `setFrameRate` dan `invalidate()`, atau `capturePage()` sebagai fallback. Frame yang diambil harus berukuran persis sama dengan resolusi target (atur `setZoomFactor(1)` dan `deviceScaleFactor` lewat `enableDeviceEmulation` agar tidak terpengaruh HiDPI).
- **Encoding:** `ffmpeg -f rawvideo -pix_fmt bgra -s WxH -r FPS -i - -c:v libx264 -pix_fmt yuv420p -crf 18 -preset medium -movflags +faststart`.
- **Audio mix:** `filter_complex` dengan `adelay` per adegan, `sidechaincompress` atau `volume` berbasis ekspresi untuk ducking, `loudnorm` ke −14 LUFS.
- **Resume:** chunk yang selesai dicatat di `renders/<jobId>/manifest.json`.
- **Determinism test:** render frame acak 2× lalu bandingkan hash piksel (task `T-092`).

## 8. Keamanan

| Area | Kontrol |
|------|---------|
| BrowserWindow | `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false`, `webSecurity: true`, `allowRunningInsecureContent: false` |
| CSP renderer | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: gerak-asset:; media-src 'self' blob: gerak-asset:; font-src 'self' gerak-asset:; connect-src 'self' gerak-asset:` (`gerak-asset:` dibutuhkan untuk `fetch` JSON Lottie/glTF; renderer **tidak** boleh memanggil API eksternal) |
| Navigasi | Blokir `will-navigate`, `setWindowOpenHandler` → buka link eksternal hanya via `shell.openExternal` dengan allowlist `https:` |
| IPC | Validasi Zod untuk setiap input; cek `event.senderFrame.url` berasal dari app |
| Penyedia AI kustom | `baseUrl` wajib https (kecuali localhost), konfirmasi host sebelum simpan, `Authorization` tidak diikuti ke host lain saat redirect, key per profil di safeStorage (`04 §1.4`) |
| Secret | `safeStorage.encryptString` → file `secrets.bin`; di Linux tanpa keyring, tampilkan peringatan dan minta persetujuan sebelum fallback |
| Saluran Claude Code (MCP, T-181) | Server stdio lokal, tanpa port dan tanpa jaringan keluar. Alat menerima **isi** (JSON adegan ≤ 200 KB, SVG ≤ 500 KB markup sebelum sanitasi, `patch` ≤ 200 operasi, ≤ 4 frame × lebar 720), bukan jalur; proyek lewat `projectId` yang divalidasi. Semua masukan tidak tepercaya: skema Zod + `autoFixDocument` + DOMPurify untuk SVG + sandbox ADR-013 untuk kode; `code` hanya bila Pro dan `ai.codeScenes==='auto'`. Satu-satunya penghapusan: `gerak_delete_scene` (snapshot dulu). Satu ekspor per proyek lintas proses lewat `renders/.render.lock`. Pemasang skill menulis satu berkas di `~/.claude/skills/gerak/SKILL.md` hanya setelah persetujuan (cadangan `.bak`); aplikasi tidak menjalankan `claude` dan tidak menyentuh `~/.claude.json` |
| SVG impor/AI | Disanitasi dengan **DOMPurify** (profil SVG, tanpa `<script>`, `on*`, `foreignObject`, `href` eksternal) |
| Custom Code Scene (elemen `code`, Pro) | iframe tersembunyi `sandbox="allow-scripts"` (origin opaque) memuat runner dari protocol `gerak-sandbox://runner/` (CSP sendiri `default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:`; scheme `corsEnabled` untuk skrip modulnya); kode berjalan di **Worker klasik** per elemen di dalam iframe itu, dengan shim determinisme dan tanpa jaringan/timer/penyimpanan. Batas waktu dipegang `CodeHost` di induk (pratinjau 50 ms, ekspor 2.000 ms) lalu `terminate`. Hasil svg disanitasi DOMPurify sebelum masuk DOM utama. CSP renderer hanya menambah `frame-src gerak-sandbox:`. Kode dari `.gerak` orang lain tidak dijalankan sebelum disetujui (`project-local.json`). Lihat ADR-013 |
| Path | Semua path dari renderer dinormalisasi dan dicek berada di dalam folder yang diizinkan |
| Fuses | `@electron/fuses`: matikan `RunAsNode`, `EnableNodeOptionsEnvironmentVariable`, `EnableNodeCliInspectArguments`; aktifkan `EnableEmbeddedAsarIntegrityValidation`, `OnlyLoadAppFromAsar` |
| Update | electron-updater dengan verifikasi tanda tangan; macOS notarized; Windows code-signed |

## 9. Observability & Logging
- **electron-log** ke `userData/logs/` dengan rotasi 5 × 5 MB. API key dan isi prompt **tidak** dicatat (redaction filter).
- Menu *Help → Export Diagnostics*: zip berisi log, settings (tanpa secret), versi, dan info GPU.
- Crash: `crashReporter` lokal, hanya diunggah bila pengguna memilih opt-in.

## 10. Architecture Decision Records

### ADR-001 — Engine render sendiri, bukan Remotion/GSAP
- **Konteks:** Remotion sangat cocok (React, frame-based), tetapi perusahaan dengan lebih dari 3 karyawan wajib membeli company license, dan `@remotion/bundler` (webpack saat runtime) rumit di Electron yang sudah dipaketkan. Lisensi GSAP (gratis sejak 2025) memuat batasan untuk tool yang bersaing dengan visual builder Webflow, sehingga berisiko untuk produk ini.
- **Keputusan:** Bangun engine kecil sendiri dengan model mental mirip Remotion (`frame → UI`, `interpolate`, `spring`) di atas React + Three.js + lottie-web (semuanya MIT). Render ekspor memakai Chromium bawaan Electron (offscreen) + ffmpeg.
- **Konsekuensi:** (+) Tanpa biaya lisensi, kontrol penuh, preview = ekspor. (−) Lebih banyak kode yang harus dibangun (±3–4 minggu untuk engine inti). **Alternatif yang tetap terbuka:** jika tim membeli lisensi Remotion, `Composition` bisa dibungkus sebagai komposisi Remotion karena API-nya sengaja dibuat mirip.

### ADR-002 — AI menghasilkan Scene Spec JSON, bukan kode TSX
- **Konteks:** Membiarkan LLM menulis kode React bebas (seperti alur Claude Code) memberi fleksibilitas maksimal, tetapi sering gagal compile, tidak aman, sulit diedit lewat UI, dan perlu bundler saat runtime.
- **Keputusan:** Output AI = JSON yang divalidasi skema Zod (diekspor ke JSON Schema untuk structured output). Untuk efek yang tidak tercakup, ada elemen `code` (sandbox) di fase 1.x.
- **Konsekuensi:** (+) Selalu bisa dirender, bisa diedit lewat UI, perubahan berupa patch kecil yang hemat token, undo mudah. (−) Ekspresivitas dibatasi katalog elemen, sehingga katalog elemen & preset harus kaya.

### ADR-003 — LLM dipanggil dari main process
- **Keputusan:** Semua HTTP ke provider dari main; renderer hanya menerima stream lewat event.
- **Konsekuensi:** Key aman, CSP renderer bisa memblokir semua koneksi keluar. Streaming melewati IPC (overhead kecil, dapat diterima).

### ADR-004 — Proyek berbasis folder + indeks SQLite
- **Keputusan:** `project.json` tetap bisa dibaca manusia, mudah di-backup/di-diff, dan aset berupa file biasa. SQLite hanya untuk indeks & statistik.
- **Konsekuensi:** Bila SQLite rusak, indeks bisa dibangun ulang dengan memindai folder proyek (`T-034`).

### ADR-005 — ffmpeg sebagai biner terpisah
- **Keputusan:** Sertakan biner ffmpeg/ffprobe per platform di `extraResources` (bukan di asar), dipanggil sebagai proses terpisah. Sertakan lisensi dan tautan sumber di `THIRD_PARTY_NOTICES.md`. Utamakan build LGPL. Jika memakai build GPL (libx264), pastikan kepatuhan *mere aggregation* dan tawaran kode sumber. **Perlu review legal sebelum rilis 1.0.**
- **Alternatif:** encoder bawaan OS (VideoToolbox/Media Foundation) via `-c:v h264_videotoolbox` / `h264_mf` dengan build LGPL. Opsi ini bisa diaktifkan lewat `render.hwAccel`.

### ADR-007 — Kualitas visual lewat recipe + ilustrasi ber-part + look pipeline
- **Konteks:** ADR-002 (JSON, bukan kode) berisiko menghasilkan video generik "ikon + teks". Referensi (motionformat.com) dibuat dengan Claude yang menulis kode visual bebas, sehingga ilustrasinya kaya dan sinematik.
- **Keputusan:** Ekspresivitas dipindahkan ke **data visual yang kaya**, bukan kode bebas:
  1. *Shot recipe* buatan desainer sebagai kerangka komposisi.
  2. Elemen `illustration` (SVG dengan bagian bernama + `partMotion`), dari pustaka atau **AI Illustrator** (LLM menggambar SVG tersanitasi, yang tetap berupa data, bukan skrip).
  3. Sistem kedalaman 2.5D (parallax, atmospheric perspective, DoF).
  4. Ambient prosedural.
  5. **Look pipeline WebGL** (grain, tekstur, grade, bloom, vignette, motion blur).
  6. Stage CRITIC multimodal sebagai pengendali mutu.
- **Konsekuensi:** (+) Kualitas tinggi tetap aman, deterministik, dan bisa diedit. (+) Prop hasil AI bisa dipakai ulang. (−) Butuh investasi desain aset (pustaka prop, scene kit, golden scene) dan WebGL pass. (−) Biaya token naik untuk ILLUSTRATE & CRITIC, sehingga keduanya di-cache dan bisa diatur modenya.
- Render: motion blur memakai sub-frame sampling (4–8 sampel per frame dirata-rata) hanya saat ekspor kualitas Tinggi/Maksimal.

### ADR-008 — Server lisensi minimal + pembayaran lewat web
- **Konteks:** model bisnis (tier Gratis + Pro sekali bayar, `11-PRODUCT-STRATEGY.md §5`) butuh aktivasi lisensi, tetapi aplikasi harus tetap offline-first dan tidak menyimpan data pribadi berlebih.
- **Keputusan:**
  - **Pembayaran lewat adapter** `CheckoutProvider` (`packages/config/src/commerce.ts`). Penyedia awal: **Lynk.id** dengan link checkout **dummy** (`COMMERCE.checkoutUrl`, flag `checkoutUrlIsPlaceholder: true`). Aplikasi hanya membuka URL itu dengan `shell.openExternal`; host-nya otomatis masuk allowlist https. Tidak ada kode pembayaran atau data kartu di aplikasi.
  - **Tahap bertahap** (rincian di `11-PRODUCT-STRATEGY.md §5.3`): **A** (tanpa server) kunci lisensi diterbitkan manual dengan CLI offline dan dikirim ke pembeli; **B** webhook order Lynk.id → server lisensi menerbitkan kunci otomatis, **hanya bila** payload & verifikasi webhook terkonfirmasi (`§5.4`); **C** ganti gateway lewat adapter bila perlu. Server lisensi (mis. Cloudflare Workers + D1) baru dibangun pada Tahap B.
  - **Tahap A:** kunci lisensi = file lisensi yang sama (JSON bertanda tangan Ed25519, dikodekan base64url) dengan `deviceIdHash: null`; diverifikasi offline. **Daftar cabut** = satu file JSON bertanda tangan di hosting statis, diunduh aplikasi saat online (gagal unduh tidak mengunci pengguna).
  - Aplikasi mengirim `{licenseKey, deviceIdHash, appVersion}` → server membalas **file lisensi** JSON bertanda tangan Ed25519 (`{plan, devices, updatesUntil, issuedAt, nextCheckAt}`). Public key ditanam di aplikasi.
  - Verifikasi dilakukan di main process. Fitur Pro (resolusi > 720p, tanpa watermark, tema Pro, multi-format, dubbing, batch) dicek di main/render orchestrator, bukan hanya di UI.
  - Validasi ulang online setiap 30 hari, masa tenggang 14 hari. Gagal validasi → turun ke Gratis tanpa kehilangan proyek.
  - `deviceIdHash` = SHA-256 dari ID mesin + salt aplikasi. Tidak ada email/nama di aplikasi selain yang pengguna ketik untuk aktivasi.
- **Risiko Tahap A:** batas 2 perangkat belum ditegakkan dan kunci bisa dibagikan. Diterima sementara demi bisa mulai menjual; ditutup di Tahap B.
- **Konsekuensi:** (+) Model bisnis berjalan, aplikasi tetap offline, dan bisa mulai menjual tanpa backend. (−) Mulai Tahap B ada satu layanan backend yang harus dioperasikan (uptime, rotasi kunci, kebijakan privasi, syarat layanan). Server lisensi berada di repo terpisah `gerak-license-server` (di luar cakupan monorepo ini, tetapi kontraknya didefinisikan di `packages/ipc-contract/src/license.ts`).

### ADR-009 — Migrasi SQLite ditulis tangan, bukan `drizzle-kit`
- **Konteks:** `electron-vite` membundel main menjadi satu berkas; folder migrasi `drizzle-kit` (`meta/_journal.json`) harus dikirim terpisah dan dicari lewat path saat runtime, rawan salah di app terpaket 3 OS. Skema hanya 5 tabel indeks yang bisa dibangun ulang (ADR-004).
- **Keputusan:** Drizzle ORM (`drizzle-orm/better-sqlite3`) tetap dipakai untuk skema bertipe dan kueri. Migrasi berupa larik SQL berurutan di `apps/desktop/src/main/db/migrations.ts` (versi = `PRAGMA user_version`, tiap migrasi satu transaksi). Tes `db.test.ts` membandingkan skema Drizzle dengan hasil migrasi sehingga keduanya tidak bisa menyimpang. `better-sqlite3` 13 membawa prebuild N-API untuk macOS/Windows/Linux (x64+arm64), jadi tidak ada rebuild per-ABI Electron (diverifikasi memuat di Electron 45).
- **Konsekuensi:** (+) tanpa berkas migrasi di luar bundel, tanpa `drizzle-kit`/esbuild di dependensi. (−) SQL migrasi ditulis manual; migrasi yang sudah dirilis tidak boleh diubah.

### ADR-010 — Look pipeline berbasis DOM/SVG (bukan WebGL) di tahap ini
- **Konteks:** engine merender komposisi sebagai DOM/CSS (ADR-001); WebGL tidak bisa menyampel DOM sebagai tekstur, jadi pass WebGL hanya mungkin di atas bitmap hasil tangkapan (render ekspor), tidak di preview. Dua implementasi berbeda (WebGL ekspor vs CSS preview) berisiko menghasilkan look yang tidak identik.
- **Keputusan:** semua efek look (grain, tekstur, vignette, colorGrade, bloom, lightLeak, dustScratches, chromatic) diimplementasikan sebagai filter SVG + overlay DOM di dalam komposisi (`packages/engine/src/look`). Karena preview dan render ekspor menangkap DOM yang SAMA, look identik secara konstruksi (diuji: markup preview ≡ render). Bloom/chromatic/DoF mahal sehingga kualitas preview "Hemat" mematikannya.
- **Konsekuensi:** (+) tanpa jalur ganda, deterministik, dan lolos uji visual yang sama. (−) LUT 3D `.cube` hanya didekati lewat kurva sumbu abu-abu (tanpa pencampuran antar kanal); bloom berbasis filter SVG lebih kasar daripada multi-pass Gaussian. **Jalan keluar:** bila kualitas LUT/bloom dinilai kurang, tambahkan pass WebGL HANYA di render runtime (di atas bitmap tangkapan) dan nonaktifkan jalur SVG untuk efek itu saat ekspor; preview tetap SVG (selisih tekstur halus dapat diterima).

### ADR-011 — Galeri komponen buatan sendiri (Vite) menggantikan Ladle/Storybook di tahap ini
- **Konteks:** docs/05 §6 meminta `<Name>.stories.tsx` (Ladle/Storybook). Yang sebenarnya dibutuhkan: (1) melihat tiap komponen di 3 tema, (2) baseline visual per tema, (3) axe di BROWSER NYATA dengan `color-contrast` (jsdom tidak punya layout). Alat story pihak ketiga menambah dependensi besar dan versi Vite sendiri tetapi tidak memberi ketiganya.
- **Keputusan:** story = modul React biasa dengan format Ladle (`export default { title }` + ekspor bernama berupa komponen). `packages/ui/gallery` (Vite, port 5180, `pnpm --filter @gerak/ui gallery:serve`) memuat semua `*.stories.tsx` lewat `import.meta.glob`, memilih tema lewat `?theme=dark|light|hc` dan komponen lewat `?story=<Judul>`, dibungkus `I18nProvider locale="id-ID"`. `tests/visual/ui.spec.ts` memotret tiap komponen × tema dan menjalankan axe (WCAG 2.2 AA, termasuk kontras) per tema.
- **Konsekuensi:** (+) satu sumber kebenaran, tanpa dependensi baru; axe browser menemukan bug nyata (tailwind-merge membuang warna teks tombol `lg`). (−) tidak ada panel kontrol/prop interaktif ala Storybook. **Jalan keluar:** format story kompatibel, sehingga `@ladle/react` bisa ditambahkan tanpa mengubah berkas story.

### ADR-012 — Orkestrasi render di proses main, bukan `utilityProcess` (T-088)
- **Konteks:** docs/02 §4 menempatkan orkestrasi render di `utilityProcess`. Namun `BrowserWindow` offscreen (capture) hanya bisa dibuat/dikendalikan dari proses main, dan frame mentah (1080p ≈ 8 MB) tidak bisa dipindah ke proses lain tanpa disalin (`MessagePortMain` hanya memindahkan port, bukan `ArrayBuffer`).
- **Keputusan:** orkestrator (`apps/desktop/src/main/render/renderJob.ts`) berjalan di main. Setiap pekerja memegang satu jendela offscreen dan satu proses ffmpeg per potongan; frame ditulis ke `stdin` ffmpeg dengan backpressure (`write` menunggu `drain`). Semua pekerjaan berat berada di proses lain (renderer offscreen dan ffmpeg); main hanya menyalin bitmap dan menyalurkan I/O asinkron, sehingga tidak memblokir UI.
- **Konsekuensi:** (+) tanpa salinan frame antar-proses, kode lebih sederhana dan bisa diuji dengan ffmpeg nyata + jendela tiruan. (−) bila nanti profil menunjukkan main terbebani (mis. 4K, banyak pekerja), pindahkan hanya bagian pipa ffmpeg ke `utilityProcess` dengan jendela yang menulis langsung ke berkas/`stdio` (tanpa lewat main). `utilityProcess` tetap dipakai untuk mixing audio (T-104). Terukur: 900 frame 1920×1080 @30 dengan 4 pekerja selesai ±21 dtk (≈ 44 fps) di mesin pengembangan, jauh di bawah batas 90 dtk.

### ADR-013 — Elemen `code` di sandbox protocol sendiri (T-130)
- **Konteks:** ADR-002 menunda kode bebas; pesaing berbasis Claude Code menghasilkan visual "mekanisme" yang lebih kaya karena model menulis kode. Desain: `docs/superpowers/specs/2026-11-26-custom-code-scene-design.md`, hasil spike: `…/2026-11-26-code-scene-spike.md`.
- **Keputusan:** satu elemen `code` per adegan (`SPEC_VERSION` 3) berisi badan fungsi `draw(api)`. Engine (`<CodeView>`) meminta hasil per frame lewat antarmuka `CodeRunner` di `StageContext` dan menggambar svg tersanitasi/ImageBitmap di DOM utama, dipandu `ReadinessRegistry`. Aplikasi menyediakan `CodeHost`: iframe opaque dari `gerak-sandbox://` (runner dibundel `vite.sandbox.config.ts` → `out/sandbox`) dengan Worker **klasik** per elemen (module worker dari blob gagal di origin opaque). Timer di iframe kecil diperlambat Chromium (~850 ms untuk 50 ms), jadi semua batas waktu ada di induk. AI wajib lolos lint sintaks (acorn) + uji asap runtime (3 frame di jendela render tersembunyi, disuntik dari main) atau elemennya diganti ilustrasi. Fitur **Pro**, dikunci di main (prompt, validasi EDIT, ekspor `PRO_REQUIRED`).
- **Konsekuensi:** (+) plafon ekspresi naik tanpa mengorbankan editabilitas adegan; deterministik (bit-exact di mesin yang sama, diuji E2E). (−) permukaan keamanan baru (protocol + `unsafe-eval` di origin opaque); biaya token dokumen API (hanya bila diizinkan); uji asap menambah waktu generate.

### ADR-014 — Saluran Claude Code: server MCP stdio dari biner aplikasi (T-181)
- **Konteks:** pesaing berbasis Claude Code (kursus + skill); kita ingin kualitas setara, hasil tetap bisa diedit di Studio, dan tanpa API key di jalur ini. Desain: `docs/superpowers/specs/2026-11-27-claude-code-channel-design.md`; spike: `…-spike.md`; rencana: `docs/superpowers/plans/2026-11-27-claude-code-channel.md`.
- **Keputusan:** biner aplikasi dengan `--mcp` berjalan tanpa jendela dan melayani 12 alat MCP (`gerak_guide`, `search_library`, `list_projects`, `create_project`, `get_project`, `write_scene`, `edit_scene`, `delete_scene`, `reorder_scenes`, `import_svg`, `preview_frames`, `render`). Claude Code menulis Scene Spec/SVG/kode; Gerak memvalidasi lewat pipa yang sama dengan AI dalam aplikasi (`assembleScene` → `autoFixDocument` → koreografi → jalur simpan bersama `scenes/persistScene.ts`), menampilkan frame PNG, dan merender lewat `RenderService` yang sama (gerbang paket tidak diduplikasi; `codeGate`/entitlements apa adanya). Skill (`SKILL.md`, dibundel lewat `?raw`) dan perintah `claude mcp add --scope user gerak -- "<exe>" --mcp` disediakan dari Pengaturan → Claude Code; aplikasi tidak menjalankan `claude` maupun mengubah konfigurasinya.
- **Dua penyesuaian saat implementasi:** (1) ekspor satu-per-proyek kini berlaku **lintas proses** lewat kunci `renders/.render.lock` (pemegang mati/berkas rusak = basi, diambil alih), karena Studio dan sesi MCP berbagi `renders/.work-*`; ini berlaku juga untuk ekspor Studio. (2) Penulisan MCP ke proyek yang sudah berisi adegan didahului satu snapshot per sesi, dan penulisan ditolak bila adegan berubah di disk selagi disiapkan (Studio mengedit bersamaan).
- **Konsekuensi:** (+) satu mesin render/validasi, proyek bisa diedit visual, tanpa API key di mode ini; (−) proses Electron tambahan per sesi, stdout wajib bersih (dijaga E2E), risiko tabrakan penyimpanan dengan Studio (dimitigasi snapshot + penolakan konflik), pengguna wajib punya Claude Code. **Belum diverifikasi:** Windows/Linux dan build terpaket (spike hanya macOS); jalur Pro di build terpaket tetap Gratis sampai T-172.

### ADR-006 — React Aria Components untuk primitif UI
- **Keputusan:** Semua kontrol interaktif (Button, Dialog, Menu, Select, Slider, Tabs, ListBox, GridList untuk timeline/layers) dibangun di atas React Aria Components lalu diberi style dengan token.
- **Konsekuensi:** Kepatuhan keyboard/ARIA terjamin. Agen **dilarang** membuat kontrol interaktif dari `<div onClick>`.

## 11. Performa
- Preview memakai resolusi adaptif: render ke ukuran tampilan, bukan 1080p penuh. Mode "Kualitas preview: Otomatis/Penuh/Hemat".
- Thumbnail adegan dibuat dengan render runtime di background (antrean prioritas rendah).
- Three.js: satu `WebGLRenderer` bersama per adegan 3D. Saat adegan keluar, dispose geometry/material/texture untuk mencegah memory leak.
- Daftar besar (pustaka, layer) memakai virtualisasi (`@tanstack/react-virtual`).
- Lazy load fitur berat (3D, Lottie, chart) dengan `React.lazy`.
