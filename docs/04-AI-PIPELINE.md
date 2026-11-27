# 04 — AI Pipeline, Prompt & Theme Pack

> Implementasi ada di `packages/ai` (murni TypeScript, tanpa Electron, sehingga bisa dites di Node). Main process hanya menyuntikkan API key dan meneruskan event ke renderer.

---

## 1. Abstraksi Provider

```ts
// packages/ai/src/providers/types.ts
export type ProviderId = 'anthropic' | 'google' | 'openai-compat';   // id adapter (protokol); profil kustom: lihat §1.4

export interface LLMProvider {
  id: ProviderId;
  listModels(): Promise<ModelInfo[]>;
  /** Teks bebas dengan streaming (chat, penjelasan). */
  stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<StreamChunk>;
  /** Output terstruktur yang divalidasi terhadap JSON Schema. */
  structured<T>(req: StructuredRequest<T>, signal: AbortSignal): Promise<StructuredResult<T>>;
  testKey(): Promise<TestResult>;
  /** Kemampuan yang diketahui/diuji. Adapter bawaan mengembalikan konstanta; adapter kustom memakai hasil probe (§1.4). */
  readonly capabilities: ProviderCapabilities;
  probe?(signal: AbortSignal): Promise<ProviderCapabilities>;
}

export interface ProviderCapabilities {
  streaming: boolean;
  structured: 'json_schema' | 'json_object' | 'prompt_only';   // urutan terbaik → terburuk
  vision: boolean;
  webSearch: boolean;          // dipakai Cek Fakta
  promptCaching: boolean;
  contextTokens?: number;      // dari /models atau isian pengguna
  pricing?: { inputPerMTok: number; outputPerMTok: number; currency: 'USD' };
}

export interface StructuredRequest<T> {
  model: string;
  system: SystemBlock[];          // blok system, boleh ditandai cacheable
  messages: Message[];
  schema: z.ZodType<T>;           // dikonversi ke JSON Schema oleh adapter
  schemaName: string;
  maxTokens: number;
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';   // pengganti temperature (lihat §1.1)
}

export interface StructuredResult<T> {
  data: unknown;                  // BELUM divalidasi; validasi di pipeline agar bisa di-repair
  usage: { input: number; output: number; cacheRead?: number; cacheWrite?: number };
  stopReason: string;
}
```

### 1.1 Adapter Anthropic (`providers/anthropic.ts`)
- SDK `@anthropic-ai/sdk`, endpoint Messages API.
- **Batas skema (terverifikasi di dokumentasi skill claude-api):** tanpa skema rekursif, tanpa constraint angka/string/array (`minimum`, `maxLength`, `minItems`, …), `additionalProperties: false` wajib, `$ref`/`$defs` boleh. Karena itu keluaran adegan memakai **`LLMScene`** (grup hanya satu tingkat, tanpa record bebas) dan `toLLMJsonSchema(schema, 'anthropic')` memindahkan constraint ke `description`; validasi penuh tetap oleh Zod + REPAIR. Ukuran skema `LLMScene` ±35 KB.
- **Output terstruktur:** gunakan **structured outputs** lewat `output_config: { format: { type: 'json_schema', … } }` (atau helper SDK `client.messages.parse()` bila tersedia di versi SDK). **Jangan** memakai forced `tool_choice: { type: 'tool' | 'any' }`: model Sonnet 5.5 / Opus 5.5 menolaknya dengan 400. Parameter `output_format` lama sudah deprecated.
- **Parameter yang tidak boleh dikirim:** `temperature`, `top_p`, `top_k` (ditolak 400 di model terbaru dan di API version `2026-10-21`), serta `thinking: { type: 'disabled' }` dan `budget_tokens`. Thinking adaptif (default); kedalaman diatur lewat `output_config.effort`. Rekomendasi awal: PLAN `medium`, ANIMATE/ILLUSTRATE `high`, EDIT `low`, CRITIC `medium`, light `low`. Validasi dengan eval (T-084).
- **Refusal:** selalu cek `stop_reason === 'refusal'` sebelum membaca konten. Aktifkan server-side fallback (`betas: ['server-side-fallback-2026-07-01']`, `fallbacks: 'default'`) dan beri tahu pengguna dengan pesan ramah bila tetap ditolak.
- **Streaming** untuk semua permintaan besar (ANIMATE/ILLUSTRATE) memakai `stream.finalMessage()`. Default `max_tokens` ±64K untuk streaming dan ±16K untuk non-streaming.
- **Vision:** CRITIC mengirim PNG frame sebagai blok `image` (base64). Didukung model Claude saat ini.
- **Prompt caching:** blok system statis (aturan umum + katalog elemen + theme pack) diberi `cache_control: { type: 'ephemeral' }` agar generasi adegan paralel memakai cache yang sama. Catat `cache_read_input_tokens` di usage.
- **Mode kualitas** (pilihan pengguna, lihat `11-PRODUCT-STRATEGY.md §5.1`):
  - **Seimbang** (default produk, demi biaya terjangkau): `claude-sonnet-5-5` untuk plan/scene/edit/illustrate, dan `claude-haiku-5-5` untuk light.
  - **Hemat**: `claude-haiku-5-5` untuk semua tahap.
  - **Maksimal**: `claude-opus-5-5` untuk scene/illustrate/critic.
  - Harga per 1 juta token (cache Nov 2026): Sonnet 5.5 $2/$10 (cache read $0,10), Haiku 5.5 $0,10/$0,50, Opus 5.5 $4/$20 (cache read $0,20).
- Saat implementasi, **muat skill `claude-api`** dan cek dokumentasi resmi Anthropic untuk bentuk parameter terbaru. Jangan menebak nama fungsi SDK.

### 1.2 Adapter Google (`providers/google.ts`)
- SDK `@google/genai`.
- **Output terstruktur:** pakai **`config.responseJsonSchema`** (JSON Schema penuh, `$defs`/`$ref` didukung sejak akhir 2025), bukan `responseSchema` (subset OpenAPI) bersama `config.responseMimeType = 'application/json'`. Skema berasal dari `toLLMJsonSchema(LLMScene, 'google')` (±35 KB dengan `$ref`). **Jangan meng-inline `$ref`**: hasilnya 425 KB. Batas kompleksitas Gemini tidak dipublikasikan dan ada laporan galat 400 "too many states for serving" pada skema besar; bila terjadi, adapter menurunkan ke `json_object` + REPAIR (tabel degradasi §1.4) dan mencatat profil sebagai 'Terbatas'. **Wajib diverifikasi dengan endpoint nyata di T-051.** Sumber riset: [diskusi komunitas Gemini tentang `responseJsonSchema`](https://discuss.ai.google.dev/t/responsejsonschema-expands-json-schema-making-token-size-reach-100x-its-normal-size/97650).
- **Caching:** gunakan *context caching* Gemini untuk blok system besar bila ukurannya memenuhi minimum. Bila tidak, kirim biasa.
- ID model default disimpan di `packages/ai/src/models.ts`. **Verifikasi ID model Gemini terbaru dengan `models.list` saat implementasi.** Jangan hardcode tanpa fallback.

### 1.3 Ketahanan
- Retry: 429/500/502/503/529 → backoff 1 dtk, 3 dtk, 9 dtk + jitter. Hormati header `retry-after`.
- Timeout: 120 dtk per permintaan structured; stream tanpa token selama 30 dtk dianggap mati.
- Pemetaan error → `AppError` (lihat ARCHITECTURE §5).
- Semua permintaan dan respons bisa direkam ke fixture (`AI_RECORD=1`) dan diputar ulang (`AI_REPLAY=1`) untuk test tanpa biaya.

### 1.4 Penyedia Kustom (endpoint buatan pengguna)
Pengguna bisa menambahkan endpoint AI sendiri: **OpenRouter**, gateway/reseller lain, atau model lokal (LM Studio, Ollama). Tersedia untuk semua paket, termasuk Gratis. Ini juga jalan bagi pengguna yang ingin menekan biaya dengan model lebih murah (mode **Hemat**, `11 §5.1`).

**Protokol yang didukung** (`AIProfile.protocol`):

| Protokol | Endpoint | Contoh |
|----------|----------|--------|
| `openai-chat` (OpenAI-compatible) | `POST {baseUrl}/chat/completions`, `GET {baseUrl}/models` | OpenRouter `https://openrouter.ai/api/v1`; model lokal `http://localhost:1234/v1` (LM Studio), `http://localhost:11434/v1` (Ollama); gateway lain seperti ai.sumopod.com **bila** mereka menyediakan endpoint OpenAI-compatible (belum diverifikasi, pengguna mengisi URL sesuai dokumentasi penyedia) |
| `anthropic-messages` | `POST {baseUrl}/v1/messages` | Proxy/gateway yang meniru format Anthropic |

Gemini tetap lewat adapter native. Kami **tidak** menjanjikan kompatibilitas dengan penyedia tertentu sebelum diuji; daftar "sudah kami uji" dikelola di `packages/ai/src/tested-models.json` (dengan tanggal uji) dan ditampilkan sebagai lencana teks "Teruji".

```ts
// settings.ai.profiles[] — API key TIDAK ada di sini (disimpan di safeStorage per profil)
interface AIProfile {
  id: string;
  name: string;                                   // "OpenRouter saya"
  protocol: 'openai-chat' | 'anthropic-messages';
  baseUrl: string;                                // https:// (atau http://localhost / 127.0.0.1 / [::1])
  models: { plan: string; scene: string; edit: string; light: string; vision?: string };   // nama model bebas sesuai penyedia
  extraHeaders?: Record<string, string>;          // allowlist nama; mis. HTTP-Referer, X-Title
  capabilities?: ProviderCapabilities;            // hasil probe terakhir + isian manual (konteks, harga)
  probedAt?: string;
}
```

**Uji kemampuan (probe)** dijalankan saat menyimpan profil dan bisa diulang. Probe adalah beberapa permintaan kecil (biaya sangat kecil): (1) streaming; (2) output terstruktur, mencoba `json_schema` strict → `json_object` → prompt biasa; (3) membaca gambar (kirim gambar 64 px, minta warna dominan); (4) `GET /models` untuk daftar model, konteks, dan harga bila tersedia (OpenRouter menyediakannya; bila tidak, pengguna bisa mengisi manual); (5) pencarian web hanya dianggap ada bila penyedia mengumumkannya, bukan ditebak.

**Degradasi otomatis** (pipeline tidak boleh rusak karena endpoint kurang lengkap):

| Kemampuan tidak ada | Perilaku |
|---------------------|----------|
| `json_schema` | Pakai `json_object` atau prompt-only + validasi Zod + REPAIR (Stage 4); tampil peringatan "output sering perlu diperbaiki, hasil bisa lebih lambat" dan skor valid-after-repair dicatat |
| Vision | Stage CRITIC dimatikan (tetap ada lint deterministik); thumbnail memakai heuristik |
| Streaming | Storyboard muncul sekaligus, bukan bertahap |
| Prompt caching | Estimasi biaya memakai harga penuh |
| Pencarian web | Cek Fakta dinonaktifkan dengan penjelasan |
| Konteks < 32K token | Model ditolak untuk tahap ANIMATE/ILLUSTRATE (system prompt tema ±12K) dengan pesan jelas |

**Perbedaan permintaan:** untuk `openai-chat`, adapter **tidak** mengirim parameter khusus Claude (`thinking`, `effort`, `cache_control`, fallback server-side) dan tidak mengirim `temperature`/`top_p` kecuali profil mengaktifkannya. Variasi adegan tetap lewat instruksi kreatif berbeda.

**Keamanan & privasi (wajib):**
- `baseUrl` harus `https://`; `http://` hanya untuk `localhost`, `127.0.0.1`, `[::1]` (model lokal). Skema lain ditolak.
- Sebelum menyimpan, dialog konfirmasi menyebut host dengan jelas: "Brief, naskah, dan gambar frame video (jika penilai visual aktif) akan dikirim ke **{host}**. Key hanya dikirim ke host ini." Kebijakan data penyedia itu berlaku, bukan milik kami.
- `Authorization` hanya dikirim ke host asal. **Redirect ke host lain tidak diikuti** (cegah kebocoran key).
- API key disimpan di `safeStorage` per profil, tidak pernah ke renderer, dan ditangani redaction log (pola `Bearer …`, `sk-…`, `sk-or-…`). Untuk model lokal, key boleh kosong.
- `extraHeaders` hanya menerima nama dari allowlist (`HTTP-Referer`, `X-Title`) dan nilainya tidak boleh berisi data proyek.
- Semua panggilan tetap dari main process; CSP renderer tidak berubah (ADR-003).

**Kualitas:** pipeline dirancang dan dievaluasi dengan Claude Sonnet 5.5. Model lain bisa menghasilkan JSON atau komposisi yang lebih lemah. UI menampilkan **Kompatibilitas: Baik / Cukup / Terbatas** (dari hasil probe + uji mini satu adegan yang dilint), bukan janji kualitas. `pnpm eval:ai --profile <id>` menjalankan evaluasi `§7` terhadap profil kustom.

## 2. Tahapan Pipeline

```mermaid
flowchart TD
  A[Brief + opsi<br/>aspect, durasi, tema, bahasa, audiens] --> B{Naskah sendiri?}
  B -- tidak --> C[Stage 1 · PLAN<br/>LLM → Storyboard JSON]
  B -- ya --> C2[Stage 1b · SEGMENT<br/>LLM memecah naskah → Storyboard]
  C --> D[Review Storyboard<br/>pengguna edit/approve]
  C2 --> D
  D --> E{TTS aktif?}
  E -- ya --> F[Stage 2 · VOICE<br/>TTS per adegan → durasi + word timing]
  E -- tidak --> G[Durasi = targetDurationSec<br/>atau estimasi 2.6 kata/dtk]
  F --> H[Stage 3 · ANIMATE<br/>LLM per adegan paralel → Scene JSON]
  G --> H
  H --> I[Validate Zod + Lint]
  I -- error --> J[Stage 4 · REPAIR<br/>maks. 2x]
  J --> I
  H -. prop tidak ada di pustaka .-> IL[Stage 3a · ILLUSTRATE<br/>LLM → SVG prop bergaya tema]
  IL -.-> H
  I -- ok/warning --> K[Auto-fix deterministik<br/>clamp, kontras, safe area, kualitas]
  K --> CR[Stage 6 · CRITIC<br/>render 3 frame → model multimodal → patch]
  CR --> L[Preview di Studio]
  L --> M[Stage 5 · EDIT via chat<br/>LLM → JSON Patch]
  M --> I
```

### Stage 1 — PLAN
- **Input:** brief, aspect, durasi target, tema, bahasa, audiens, Brand Kit (nama brand, nada bicara).
- **Output skema `PlanOutput`:** `{ title, logline, scenes: StoryboardSceneDraft[], musicMood, voiceStyle }`.
- **Aturan:** jumlah adegan = `round(durasi / 5)` ± 2. Kecepatan narasi 2,4–2,8 kata/dtk (Bahasa Indonesia) dan 2,3–2,6 kata/dtk (Inggris). Adegan pertama berisi *hook* ≤ 3 detik. Adegan terakhir berisi CTA/penutup bila relevan.
- Streaming: kartu storyboard muncul satu per satu begitu objeknya selesai di-parse (gunakan parser JSON parsial).

### Stage 2 — VOICE
- Per adegan → `tts.synthesize({ text, voiceId, speed, language })` → simpan ke `audio/vo/scene-<id>.mp3`.
- Ukur durasi dengan `ffprobe`, lalu `durationInFrames = ceil((audioSec + 0.4) * fps)`.
- **ElevenLabs:** endpoint *text-to-speech with timestamps* → konversi alignment karakter menjadi kata.
- **Gemini TTS:** tidak ada timestamp, jadi pakai alignment proporsional (bobot = jumlah suku kata per kata).
- Berjalan paralel (maks. 3) dan bisa dilanjutkan bila sebagian gagal.

### Stage 3 — ANIMATE
- Satu panggilan LLM per adegan, paralel (default 4), memakai blok system ter-cache yang sama.
- **Input per adegan:** storyboard adegan ini, ringkasan adegan sebelum & sesudah (untuk kontinuitas), durasi (frame), word timing (agar elemen muncul tepat saat kata diucapkan), token tema, daftar aset tersedia (ikon relevan hasil pencarian lokal, Lottie, karakter), dan ukuran kanvas.
- **Output:** `Scene` (tanpa `id`, ID diisi otomatis).
- **Recipe dulu, detail kemudian:** prompt meminta LLM memilih `recipe` dari daftar recipe tema (`10-VISUAL-QUALITY.md §2`), lalu mengisi slot recipe. Engine menurunkan layout per rasio, kamera default, dan ambient default dari recipe, sehingga LLM cukup memberi isi dan penyesuaian.
- **Katalog visual:** prompt menyertakan daftar prop & scene kit tema yang relevan (hasil pencarian lokal atas `visualIntent`, maks. 40 item, dengan deskripsi singkat dan nama bagian yang bisa digerakkan). Bila tidak ada prop yang cocok, LLM menulis `{"source": {"request": "kapal jong Sriwijaya dengan dua layar anyaman"}}`, yang memicu Stage 3a.
- **Pencarian ikon lokal:** sebelum memanggil LLM, ekstrak kata kunci dari `visualIntent` dan cari 30 ikon teratas di indeks ikon (fuse.js atas nama + tag ID/EN). Kirim hanya nama ikon tersebut ke prompt agar LLM tidak mengarang nama ikon.

### Stage 3a — ILLUSTRATE
- Dipicu oleh `source.request` di elemen `illustration`. Berjalan paralel (maks. 3) dan di-cache berdasarkan hash (tema + deskripsi), sehingga prop yang sama tidak digambar dua kali.
- **Model:** model `scene` (default Sonnet). Opsi "Kualitas ilustrasi maksimum" memakai Opus.
- **Input:** deskripsi prop, *style guide* tema (`themes/<id>/style-guide.md` + 2 contoh SVG prop golden), palet sebagai variabel CSS, bagian yang harus bernama (diturunkan dari `partMotion` yang diminta), rasio bounding box.
- **Output skema:** `{ svg: string, parts: { id, pivot:[x,y], description }[], viewBox }`.
- **Validasi:** sanitasi → parse → ≤ 40 KB & ≤ 1.500 node → semua `part-*` yang diminta ada → render thumbnail 256 px → (opsional) CRITIC ringan "apakah ini terlihat seperti <deskripsi> dan sesuai gaya?" → maks. 1 kali gambar ulang.
- Gagal → fallback ke prop pustaka terdekat (pencarian semantik) dan beri warning.

### Stage 4 — REPAIR
- Prompt repair berisi: JSON asli, daftar error (path, pesan, nilai yang diizinkan), dan instruksi "kembalikan JSON lengkap yang sudah diperbaiki, jangan ubah bagian yang valid".
- Gagal 2× → `fallbackScene(storyboard)` (latar tema + judul + teks narasi) dan status `error` dengan tombol "Coba lagi".
- **Elemen code (Pro, T-130):** dokumen API (`prompts/code.system.md`) dan baris `code:` di katalog hanya disertakan bila `allowCode` (lisensi Pro + `ai.codeScenes = auto`, diputuskan main). Tanpa izin, elemen code dari model diganti ilustrasi `source.request` di `assembleScene`. Dengan izin, setelah adegan valid main menjalankan **uji asap runtime** (`CodeSmokeTester`: frame awal/tengah/akhir di jendela render tersembunyi); gagal → satu putaran REPAIR khusus berisi galat runtime (di luar anggaran 2× di atas); gagal lagi → elemen diganti ilustrasi + peringatan. EDIT hanya mengirim `source` lengkap bila elemen code itu yang dipilih.

### Stage 5 — EDIT via chat
- **Input:** pesan pengguna, **konteks terfokus** (adegan aktif + elemen terpilih dalam JSON lengkap; adegan lain hanya ringkasan ID+nama+elemen), riwayat chat 10 pesan terakhir.
- **Output skema `EditOutput`:** `{ reply: string, patch: IdJsonPatchOp[], scope: 'element'|'scene'|'project', needsRegenerate?: { sceneIds: string[], reason } }`.
- Bila permintaan terlalu besar untuk patch ("ubah total jadi tema 3D"), LLM mengembalikan `needsRegenerate`, lalu UI meminta konfirmasi sebelum regenerasi adegan.
- Patch diterapkan → validasi → bila gagal, satu kali repair → bila tetap gagal, tampilkan pesan dan jangan ubah dokumen.

### Stage 6 — CRITIC (evaluasi visual)
- Spesifikasi lengkap ada di `10-VISUAL-QUALITY.md §10`. Render frame dilakukan oleh render runtime (offscreen) dan dikirim sebagai gambar ke model multimodal.
- **Output skema `CriticOutput`:** `{ scores: { composition, depth, readability, themeFit, premiumFeel }, verdict: 'pass'|'improve', issues: string[], patch: IdJsonPatchOp[] }`.
- Patch dari CRITIC melewati validasi yang sama. Bila tidak menaikkan skor (dicek dengan render ulang pada mode Penuh), patch dibatalkan.

### Fitur pendukung
- **"Perbaiki prompt saya"** (light model): memperjelas brief dan mengusulkan audiens/durasi/tema.
- **Variasi:** "Buat 3 variasi adegan ini" → 3 panggilan paralel dengan **instruksi arah kreatif berbeda** (mis. recipe lain, Gaya Gerak lain, komposisi kiri/tengah/kanan), bukan lewat `temperature`. Pengguna memilih satu.
- **Judul & thumbnail text** (light model).
- **Estimasi biaya:** hitung token input dengan endpoint *count tokens* bila tersedia, atau heuristik 4 karakter/token. Kalikan dengan tabel harga di `packages/ai/src/pricing.ts` (perlu diperbarui manual dan ditandai "perkiraan").

## 3. Draf System Prompt

Prompt disimpan sebagai file di `packages/ai/src/prompts/*.md` dengan placeholder `{{...}}` dan dirakit oleh `buildPrompt()`. Tulis prompt dalam **bahasa Inggris** (performa model lebih stabil), tetapi output teks untuk penonton mengikuti `{{language}}`.

### 3.1 `plan.system.md`
```md
You are a senior motion-graphics director and scriptwriter. You turn a short brief into a
storyboard for a {{durationSec}}-second {{aspect}} motion-graphic video.

Audience: {{audience}}. Spoken & on-screen language: {{languageName}}. Theme: {{theme.name}} — {{theme.directorNotes}}.

Rules:
- Produce {{minScenes}}–{{maxScenes}} scenes. Scene 1 is a hook that lands within 3 seconds.
- Narration pace: {{wordsPerSec}} words per second. A scene's narration word count must fit its targetDurationSec.
- onScreenText is short (≤ 7 words), never a copy of the full narration.
- visualIntent describes concrete, animatable visuals (shapes, icons, characters, charts, camera moves) that fit
  the theme's vocabulary: {{theme.visualVocabulary}}. Avoid things the engine cannot draw (photoreal people, live footage).
- Vary layoutHint across scenes; do not repeat the same layout more than twice in a row.
- For children's audiences: simple words, short sentences, positive tone, no scary imagery.
- Facts must be accurate. If unsure about a fact, phrase it cautiously.
Return only the structured object.
```

### 3.2 `scene.system.md` (blok ter-cache)
```md
You are a motion designer who writes scenes for a deterministic animation engine as JSON.

CANVAS: {{width}}×{{height}} px, {{fps}} fps. Coordinates use a 0–1000 unit space relative to the
canvas short side, origin at center. Visible x range: ±{{halfW}}, y range: ±{{halfH}}.
Safe area: keep text within x ±{{safeHalfW}}, y between {{safeTop}} and {{safeBottom}}.

ELEMENT CATALOG:
{{elementCatalogDoc}}       <!-- dihasilkan dari skema Zod + deskripsi -->

ANIMATION PRESETS & EASINGS:
{{presetCatalogDoc}}

THEME "{{theme.name}}":
- Palette tokens: {{theme.paletteDoc}}     (refer to colors as "$token")
- Fonts: $display = {{theme.fonts.display}}, $body = {{theme.fonts.body}}
- Motion personality: {{theme.motion.description}}; preferred easings: {{theme.motion.easings}};
  typical enter duration {{theme.motion.enterFrames}} frames; stagger {{theme.motion.stagger}} frames.
- Available library assets: {{theme.libraryDoc}}
- Do: {{theme.do}}
- Don't: {{theme.dont}}

QUALITY BAR (non-negotiable — scenes that look like "icons + text" are failures):
- Pick a recipe from RECIPES, then fill its slots. Build depth: at least 3 distinct depth values
  (far backdrop / scene kit, mid layer, hero illustration / text in front).
- The hero visual is an illustration (library prop, scene kit, or an illustration request), never just an icon.
- Add at least 2 ambient presets (particles, waves, sway, bob, clouds, god-rays...) and a gentle camera drift.
- Use the theme's text treatment; emphasize exactly one keyword per headline with ==keyword==.
- Use named parts for follow-through (sails, flags, tails, leaves) via partMotion.
- Never use linear easing on entrances. Stagger simultaneous entrances by {{theme.motion.stagger}} frames.
RECIPES: {{theme.recipesDoc}}
VISUAL LIBRARY (props & scene kits with movable parts): {{libraryCandidates}}

COMPOSITION RULES:
1. One clear focal point per scene; max 3 text blocks.
2. Time element entrances to the narration: if a word timing list is provided, an element that
   illustrates a word should enter 3–6 frames before that word starts.
3. Every element that enters must stay readable for ≥ 1.2 s before the scene ends or it exits.
4. Exit animations in the last {{exitWindow}} frames only when the next transition is "cut".
5. Text size: headline ≥ {{minHeadline}}, body ≥ {{minBody}} units. Ensure contrast ≥ 4.5:1 against the background.
6. Never flash or strobe more than 3 times per second.
7. Use only icon names from AVAILABLE_ICONS and library ids from the theme.

EXAMPLES:
{{theme.fewShotScenes}}     <!-- 2–3 contoh adegan bagus per tema -->

Return only the structured Scene object.
```

### 3.3 `scene.user.md`
```md
SCENE {{index}}/{{total}} — "{{sb.title}}"
Duration: {{durationInFrames}} frames ({{durationSec}} s). Layout hint: {{sb.layoutHint}}.
Narration: "{{sb.narration}}"
Word timings (frame): {{wordTimings}}
On-screen text: "{{sb.onScreenText}}"
Visual intent: {{sb.visualIntent}}
Previous scene summary: {{prevSummary}}   Next scene summary: {{nextSummary}}
Transition into this scene should fit: {{theme.transitions}}
AVAILABLE_ICONS: {{iconCandidates}}
USER_ASSETS: {{userAssets}}
```

### 3.4 `edit.system.md`
```md
You edit an existing motion-graphics project by returning a JSON Patch (RFC 6902) whose paths use
ID selectors: /scenes/@<sceneId>/elements/@<elementId>/<prop>. Change only what the user asked.
Keep IDs stable. If the request needs a full redesign of one or more scenes, return an empty patch and
set needsRegenerate. Reply to the user in {{uiLanguageName}} in one or two friendly sentences describing
what you changed. The same element catalog, presets, and theme rules apply:
{{sharedCatalogRef}}
```

## 4. Lint & Auto-fix Deterministik (`packages/ai/src/lint`)

Dijalankan setelah validasi Zod, sebelum ditampilkan:

| Aturan | Aksi otomatis |
|--------|---------------|
| Teks keluar safe area | Geser/ubah `maxWidth` agar masuk |
| Kontras < ambang | Tambahkan `stroke`/`shadow`, atau ganti warna ke token kontras tema |
| Elemen tumpang tindih teks (bounding box > 30%) | Warning + saran |
| Elemen masuk setelah frame `duration - 36` | Majukan `from` |
| Semua elemen masuk di frame 0 | Terapkan stagger tema |
| Durasi preset > durasi elemen | Potong |
| Kedip berbahaya | Turunkan frekuensi `shake`/`glitch` |

Linter mengembalikan `warnings[]` yang tampil sebagai badge kuning di kartu adegan.

## 5. Text-to-Speech

```ts
interface TtsProvider {
  id: 'elevenlabs' | 'gemini';
  listVoices(lang?: string): Promise<Voice[]>;   // { id, name, language, gender?, previewUrl? }
  synthesize(req: { text: string; voiceId: string; speed: number; language: string }, signal): Promise<{
    audio: Buffer; mime: 'audio/mpeg' | 'audio/wav'; words?: WordTiming[];
  }>;
  testKey(): Promise<TestResult>;
}
```
- Normalisasi teks sebelum TTS: angka → kata sesuai bahasa ("1945" → "seribu sembilan ratus empat puluh lima" bila konteksnya tahun), singkatan umum, dan hapus markup `**`.
- Pratinjau suara di Settings dan di wizard (sampel 1 kalimat, di-cache).

## 6. Theme Pack

Setiap tema adalah folder di `packages/themes/src/<themeId>/`:

```
kids-cartoon/
├─ theme.ts            # ThemeDefinition (di bawah)
├─ prompt.md           # directorNotes, visualVocabulary, do/don't
├─ style-guide.md      # aturan gambar prop (garis, shading, rim light, tekstur) untuk AI Illustrator
├─ look.ts             # look default (grain, tekstur, vignette, grade, bloom)
├─ recipes.ts          # recipe yang didukung + override gaya per recipe
├─ examples/           # 6–10 golden scene JSON (few-shot + baseline visual)
├─ library/            # props/ (SVG ber-part), kits/ (scene kit berlapis), ornaments/, lottie/, characters/, textures/, luts/
├─ fonts/              # .woff2 (OFL)
└─ preview.mp4         # klip 5 dtk untuk galeri tema (dirender dari examples)
```

```ts
interface ThemeDefinition {
  id: ThemeId;
  name: { id: string; en: string };
  description: { id: string; en: string };
  category: '2d' | '3d' | 'kids' | 'typography' | 'data' | 'business' | 'artistic';
  tokens: {
    palette: Record<string, string>;          // bg, surface, ink, primary, accent, accent2, sky, sea, ...
    fonts: { display: FontRef; body: FontRef; mono?: FontRef };
    radius: number; strokeWidth: number;
  };
  motion: {
    description: string;                       // "bouncy, playful, overshoot"
    easings: EasingName[];
    enterFrames: number; exitFrames: number; stagger: number;
    transitions: Transition['type'][];
  };
  captionPreset: CaptionStyle['preset'];
  musicMoods: string[];                        // untuk memilih musik bawaan
  defaultVoiceStyle: string;
  requires3d: boolean;
  look: LookOverride;                          // look default (03 §3.6)
  textTreatments: { headline: TextTreatment; body: TextTreatment; emphasis: TextTreatment };
  recipes: RecipeId[];                         // recipe yang didukung tema
  styleGuide: string;                          // isi style-guide.md untuk AI Illustrator
  library: { props: PropDef[]; kits: SceneKitDef[]; ornaments: LibItem[]; svg: LibItem[]; lottie: LibItem[];
             characters: CharacterDef[]; textures: LibItem[]; luts: LibItem[] };
  // PropDef = { id, tags: {id: string[], en: string[]}, description, parts: { id, pivot, motionHint }[], aspect }
}
```

### Ringkasan arah kreatif per tema

| Tema | Palet (contoh token) | Gerak | Font (OFL) | Aset khas |
|------|----------------------|-------|------------|-----------|
| `cinematic-story` ★ | navy malam + emas, terakota + krem, ungu senja + jingga (per adegan); grain + vignette + bloom | easeOutExpo/Quart, kamera push-in, partikel debu/abu/bintang, transisi dip/ornament-wipe | Cinzel / Playfair Display + Plus Jakarta Sans | Scene kit laut malam, pelabuhan, gunung berapi, kota kuno; kapal, kuil, peta perkamen, ornamen art-deco, mahkota, cap lilin |
| `kawaii-explainer` ★ | langit cerah/malam + krem, aksen jingga & kuning; grain halus | easeOutBack, bounce, face rig berkedip & bicara, poster-shadow title | Lilita One / Baloo 2 + Plus Jakarta Sans | Bulan, matahari, bumi, planet, hewan, makanan, benda sehari-hari berwajah; tag label, peta flat |
| `flat-2d` | navy, coral, mint, kuning lembut | easeOutCubic, slide + scale halus, stagger 4 | Plus Jakarta Sans / Inter | Ikon, blob, ilustrasi objek |
| `kinetic-type` | hitam/putih + 1 aksen neon | word-by-word, mask-reveal, cepat, beat | Archivo Black / Space Grotesk | Garis, bentuk aksen |
| `kids-cartoon` | primer cerah, outline tebal gelap | spring-bouncy, pop, wiggle, elastic | Baloo 2 / Fredoka | Maskot (3 karakter), awan, matahari, kapal, hewan |
| `isometric-3d` | pastel, bayangan lembut | kamera ortografik, blok naik dari lantai | Manrope | Kubus, kota, server, laptop |
| `lowpoly-3d` | gradien senja | orbit kamera lambat, objek mengapung | Outfit | Bumi, pohon, gunung, roket |
| `infographic` | netral + 4 warna data aman buta warna | count-up, bar tumbuh, garis tergambar | IBM Plex Sans | Chart, panah, peta sederhana |
| `corporate` | warna brand / biru-abu | slide, wipe, cepat dan rapi | Plus Jakarta Sans | Kartu, grid, logo slot |
| `whiteboard` | putih, tinta hitam, 1 aksen | draw-on, tangan menggambar | Patrick Hand / Caveat | Doodle SVG berbasis path |
| `retro-neon` | ungu gelap, magenta, cyan | glow pulse, glitch (aman), grid bergerak | Monoton / Space Mono | Grid synthwave, matahari |
| `paper-history` | perkamen, sepia, merah cap | page-turn, draw-on peta, Ken Burns | Cormorant / Lora | Peta, gulungan, cap, kapal kuno |

★ = tema prioritas Alpha (paling dekat dengan gaya referensi). Setiap tema wajib punya `style-guide.md`, `look` default, daftar recipe yang didukung, dan 6–10 golden scene (`10-VISUAL-QUALITY.md §11`).

> Seluruh palet konten video tetap wajib lolos linter kontras (§4). Palet UI aplikasi adalah hal terpisah (lihat `05-DESIGN-SYSTEM.md`).

## 7. Evaluasi Kualitas AI (`packages/ai/eval`)
- 30 brief uji (10 anak, 10 edukasi umum, 10 bisnis) dalam ID & EN.
- Metrik otomatis: % valid tanpa repair, % valid setelah repair, jumlah warning lint, rata-rata token, waktu.
- Metrik visual: render frame tengah tiap adegan → *LLM-as-judge* (rubrik 1–5: keterbacaan, kesesuaian tema, komposisi), dijalankan manual sebelum rilis (biaya).
- Perintah: `pnpm eval:ai --provider anthropic --model claude-sonnet-5-5 --set kids`.
