# Custom Code Scene (elemen `code`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Satu elemen `code` per adegan berisi fungsi JS `draw()` yang ditulis AI, dijalankan di Worker di dalam iframe sandbox, digambar deterministik di preview & ekspor, dikunci sebagai fitur Pro.

**Architecture:** Skema v3 menambah `CodeElement`. Engine punya `<CodeView>` yang meminta hasil frame ke `CodeRunner` (antarmuka di `StageContext`) dan menggambar svg tersanitasi/ImageBitmap di DOM utama, dipandu `ReadinessRegistry`. Aplikasi desktop menyediakan `CodeHost` (implementasi `CodeRunner`): iframe tersembunyi dari `gerak-sandbox://` yang menjalankan Worker per elemen. Pipeline AI mendapat dokumen API, lint sintaks, dan uji asap runtime yang disuntikkan dari main.

**Tech Stack:** TypeScript strict, Zod, React 19 + React Aria (`packages/ui`), Electron 45 (protocol, offscreen window), Vitest, Playwright Electron, `acorn` (MIT) untuk cek sintaks.

**Spec:** `docs/superpowers/specs/2026-11-26-custom-code-scene-design.md` (baca dulu; plan ini berargumen dari sana).

## Global Constraints

- Prasyarat: perubahan T-180 (`SPEC_VERSION` 2) sudah di-commit sebelum Task 2.
- `packages/engine`: tanpa `Math.random`, `Date.now`, `requestAnimationFrame`, `setTimeout`, animasi CSS (lint). Batas waktu hanya lewat `ReadinessClock`/pemanggil.
- `packages/ai` tidak boleh import `electron`; renderer tidak boleh import `packages/ai`/modul Node; IPC hanya lewat `packages/ipc-contract` + Zod.
- Elemen `code`: maks 1 per adegan; `source` maks **8.000** karakter; `props` maks **24**, nama `/^[a-z][a-zA-Z0-9]{0,31}$/`, string maks **200**; `transform.width` & `transform.height` wajib; `a11yLabel` wajib.
- Sandbox: `<iframe sandbox="allow-scripts">` (tanpa `allow-same-origin`) dari `gerak-sandbox://runner/`; CSP runner `default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'`; renderer & render-runtime hanya menambah `frame-src gerak-sandbox:`.
- Determinisme: `Math.random`/`crypto.getRandomValues`/`randomUUID` → PRNG(seed); `Date.now()`/`new Date()` = `2026-01-01T00:00:00Z`; `performance.now()` = `t*1000`; hapus `setTimeout/setInterval/requestAnimationFrame/queueMicrotask/fetch/XMLHttpRequest/WebSocket/EventSource/importScripts/indexedDB/caches/Worker`; `Intl` locale `id-ID`. Lulus = bit-exact di mesin & build yang sama.
- Batas waktu: preview **50 ms** (kirim → terima; 3× berturut-turut → Worker dibuat ulang); ekspor **2.000 ms** per frame → `AppError` `CODE_SCENE_TIMEOUT`. Preview tidak pernah menahan pemutaran; mode render selalu menunggu.
- Anggaran ekspor: ≤ **+30%** waktu untuk adegan dengan satu elemen `code`.
- Fitur **Pro** dikunci di main process (ADR-008). Pengaturan `ai.codeScenes: 'auto' | 'off'` default `auto`.
- Semua teks UI lewat i18n (ID + EN, `pnpm i18n:check`); kontrol dari React Aria lewat `packages/ui`; warna dari token.
- Test AI tanpa biaya: replay/scripted provider, tidak ada API nyata. Dependensi baru hanya MIT/Apache/BSD/ISC dan dicatat di `THIRD_PARTY_NOTICES.md`.
- Commit: `feat(T-130): …` (Conventional Commits) dan hanya bila pengguna meminta commit.

## Review Focus

1. `source` diubah (chat/sunting) saat preview diputar → hasil frame dari kode LAMA tidak boleh tampil setelah kode baru siap (cache dikunci `elementId + sourceHash`). Tes di Task 6.
2. Adegan diduplikasi / dua elemen `code` dengan `source` sama di adegan berbeda → Worker terpisah per `elementId`, tidak saling menimpa hasil. Tes di Task 6.
3. `draw()` mengembalikan string SVG raksasa (mis. 50 MB) atau objek bukan string → galat `phase:'draw'` dengan batas markup **2 MB**, bukan membekukan DOM. Tes di Task 3.
4. Elemen di luar jendela tampil (`from`/`duration`, `hidden`) → tidak ada permintaan frame dan tidak ada readiness tertunda (ekspor tidak menunggu elemen yang tak tampil). Tes di Task 5.
5. `transform.width/height` sangat besar → kanvas dijepit ke maks **4096 px** per sisi (dan ke resolusi keluaran); 0/negatif ditolak skema. Tes di Task 2 (skema) dan Task 3 (jepit).

---

### Task 1: Spike runtime (dibuang setelahnya)

Tujuan: membuktikan arsitektur 5.3 sebelum membangun. Tanpa TDD; berkas spike di `spikes/code-scene/` (dihapus di akhir task), hasil dicatat permanen.

**Files:**
- Create (sementara): `spikes/code-scene/*`
- Create: `docs/superpowers/specs/2026-11-26-code-scene-spike.md`

- [ ] **Step 1:** Buat jendela Electron uji (dev + `pnpm build`) yang memuat iframe `sandbox="allow-scripts"` dari protocol uji `gerak-sandbox://`, membuat `new Worker(URL.createObjectURL(blob))` di dalamnya.
- [ ] **Step 2:** Ukur dan catat: (a) Worker jalan di iframe opaque; (b) `ImageBitmap` dari `OffscreenCanvas.transferToImageBitmap()` bisa ditransfer iframe → induk; (c) `while(true)` di Worker dihentikan `terminate()` dan UI induk tetap responsif (klik tombol < 100 ms); (d) di jendela offscreen, frame `capturePage` memuat hasil yang digambar induk; (e) waktu bolak-balik per frame (median & p95, 300 frame) di jendela offscreen 1080×1920.
- [ ] **Step 3:** Tulis `code-scene-spike.md`: hasil a–e, keputusan **utama** (Worker di iframe) atau **cadangan** (Worker di renderer dari skrip runner dibundel + `worker-src 'self'`), dan apakah sub-frame motion blur muat anggaran +30%.
- [ ] **Step 4:** Hapus `spikes/code-scene/`. Bila cadangan dipilih, sesuaikan Task 4 & 6 sesuai catatan spike sebelum lanjut.

### Task 2: Skema v3, migrasi, dan lint elemen `code`

**Files:**
- Modify: `packages/scene-spec/src/elements.ts` (tambah `CodeElement`, masuk `FlatElement`, `SceneElement`, `LLMGroup`, `LLMSceneElement`, `ELEMENT_TYPES`)
- Modify: `packages/scene-spec/src/primitives.ts` (`SPEC_VERSION = 3`), `packages/scene-spec/src/migrations/index.ts` (`2: (doc) => ({ ...doc, specVersion: 3 })`)
- Create: `packages/scene-spec/src/codeLint.ts`; Modify: `packages/scene-spec/src/validate.ts` (panggil `lintCodeElements` dari `lintDocument`)
- Create: `tests/fixtures/spec-v3.json` (salinan `spec-v2.json` + satu elemen `code` mode svg); arahkan tes "dokumen terkini" ke v3 seperti T-180
- Modify: `packages/scene-spec/package.json` (dependensi `acorn`), `THIRD_PARTY_NOTICES.md`
- Test: `packages/scene-spec/src/codeLint.test.ts`, `schema.test.ts`, `migrations/migrations.test.ts`

**Interfaces:**
- Produces: `CODE_SOURCE_MAX = 8000`, `CODE_PROPS_MAX = 24`, `CODE_MARKUP_MAX_BYTES = 2 * 1024 * 1024`, `CODE_CANVAS_MAX_PX = 4096`; tipe `CodeElementData = z.infer<typeof CodeElement>` (`type: 'code'`, `mode: 'svg' | 'canvas'`, `source: string`, `props?: { name: string; value: number | string | boolean }[]`); `lintCodeElements(doc: ProjectDocumentData): Issue[]`; `codePropsRecord(el: CodeElementData, resolveColor: (c: string) => string): Record<string, number | string | boolean>` (token `$x` → hex).

- [ ] **Step 1: Tes gagal** — `codeLint.test.ts`:
  - `it('dua elemen code dalam satu adegan → galat code-per-scene')` → `rule === 'code-per-scene'`, severity `error`.
  - `it('sintaks rusak → galat code-syntax dengan baris:kolom')` → `source: 'return <g'` menghasilkan `message` yang memuat `1:`.
  - `it.each(['import x from "y"', 'require("fs")', 'fetch("/")', 'new XMLHttpRequest()', 'new WebSocket("x")', 'eval("1")'])('token terlarang %s → code-forbidden')`.
  - `it('tanpa a11yLabel atau tanpa width/height → galat')`.
  - `schema.test.ts`: `source` 8.001 karakter ditolak; `props` 25 item ditolak; `width: 0` ditolak.
  - `migrations.test.ts`: v2 → v3 hanya menaikkan versi (pola tes T-180); `spec-v3.json` lolos apa adanya.
- [ ] **Step 2:** `pnpm --filter @gerak/scene-spec test` → FAIL (`lintCodeElements` belum ada).
- [ ] **Step 3:** Implementasi skema + `lintCodeElements` (acorn `parse('(function(api){' + source + '\n})', { ecmaVersion: 2022 })`, offset baris dikurangi 0; token terlarang dicek pada AST `Identifier`/`ImportExpression`/`ImportDeclaration`, bukan regex teks).
- [ ] **Step 4:** Tes scene-spec + `pnpm typecheck` → PASS.
- [ ] **Step 5: Commit** `feat(T-130): CodeElement, SPEC_VERSION 3, lint kode`.

### Task 3: Runner sandbox (logika murni + halaman)

**Files:**
- Create: `apps/desktop/src/sandbox/runtime.ts` (logika murni, bisa dites di Vitest), `apps/desktop/src/sandbox/worker.ts`, `apps/desktop/src/sandbox/runner.ts`, `apps/desktop/src/sandbox/index.html`
- Create: `apps/desktop/src/sandbox/messages.ts` (skema Zod pesan, dipakai juga CodeHost)
- Modify: `apps/desktop/electron.vite.config.ts` (entri `sandbox`; `cspPlugin` TIDAK menyisipkan meta CSP renderer ke `src/sandbox/**`)
- Test: `apps/desktop/src/sandbox/runtime.test.ts`

**Interfaces:**
- Produces (`messages.ts`): `HostToRunner = { type:'init'; elementId; mode; source; sourceHash } | { type:'frame'; elementId; sourceHash; seq; frame; t; p; fps; w; h; u; seed; props } | { type:'dispose'; elementId }`; `RunnerToHost = { type:'drawn'; elementId; sourceHash; seq; svg?: string; bitmap?: ImageBitmap } | { type:'error'; elementId; sourceHash; seq; phase:'compile'|'draw'|'determinism'|'timeout'; message }`; skema Zod `HostToRunnerSchema`, `RunnerToHostSchema` (tanpa `bitmap`, divalidasi terpisah sebagai `instanceof ImageBitmap`).
- Produces (`runtime.ts`): `DrawApi = { frame: number; t: number; p: number; fps: number; w: number; h: number; u: number; seed: number; props: Readonly<Record<string, number | string | boolean>>; rand: (i: number) => number; ease: { in(x: number): number; out(x: number): number; inOut(x: number): number; spring(x: number): number }; ctx?: OffscreenCanvasRenderingContext2D }` (beku, sesuai spec 5.2); `makePrng(seed: number): (i: number) => number`; `installDeterminism(scope: Record<string, unknown>, opts: { seed: number; t: number }): void`; `compileDraw(source: string): (api: DrawApi) => unknown` (melempar `CodeError{phase:'compile'}`); `runFrame(draw, api, mode): { svg?: string }` (melempar `CodeError{phase:'draw'|'determinism'}`); `clampCanvas(w: number, h: number): { w: number; h: number }` (maks 4096).

- [ ] **Step 1: Tes gagal** — `runtime.test.ts`:
  - `it('makePrng deterministik: seed sama → deret sama; seed beda → beda')`.
  - `it('installDeterminism: Math.random, Date.now, new Date(), performance.now, crypto.getRandomValues tetap; fetch/setTimeout/importScripts/indexedDB undefined')` pada objek scope palsu.
  - `it('compileDraw sintaks rusak → CodeError compile')`; `it('state lokal tidak terbawa antar-frame')` (source `let n = 0; n++; return String(n)` → dua frame sama-sama `"1"`).
  - `it('menulis global (self.x = 1) → CodeError determinism')`.
  - `it('svg > 2 MB atau bukan string → CodeError draw')` (Review Focus 3).
  - `it('clampCanvas(10000, 20) → { w: 4096, h: 20 }')` (Review Focus 5).
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/sandbox` → FAIL.
- [ ] **Step 3:** Implementasi `runtime.ts`; `worker.ts` memakai runtime (canvas: `OffscreenCanvas` + `transferToImageBitmap`); `runner.ts` meneruskan pesan host↔Worker, satu Worker per `elementId`, `terminate()` saat `dispose`/timeout dari host.
- [ ] **Step 4:** Tes → PASS; `pnpm --filter @gerak/desktop build` menghasilkan halaman sandbox tanpa meta CSP renderer (cek isi HTML hasil build).
- [ ] **Step 5: Commit** `feat(T-130): runner sandbox deterministik`.

### Task 4: Protocol `gerak-sandbox://`, CSP, dan kebijakan jendela

**Files:**
- Create: `apps/desktop/src/main/protocol/sandboxProtocol.ts` (+ tes)
- Modify: `apps/desktop/src/main/index.ts` (registrasi scheme sebelum `ready`, handler setelah), `apps/desktop/src/shared/csp.ts` (`frame-src gerak-sandbox:`), `apps/desktop/src/main/windows/renderPolicy.ts`, `apps/desktop/src/main/security/guards.ts`
- Test: `sandboxProtocol.test.ts`, `renderPolicy.test.ts`, `policy.test.ts`, tes CSP yang ada

**Interfaces:**
- Produces: `SANDBOX_SCHEME = 'gerak-sandbox'`; `resolveSandboxFile(url: string, root: string): string | undefined` (hanya `runner/index.html`, `runner/*.js`; selain itu `undefined` → 404); header respons memuat CSP runner persis seperti Global Constraints.

- [ ] **Step 1: Tes gagal** — `resolveSandboxFile` menolak `../`, path absolut, `runner/../../main/index.js`, dan scheme lain; `buildCsp({dev:false})` memuat `frame-src gerak-sandbox:` dan tidak memuat `'unsafe-eval'`; `isAllowedRenderRequest('gerak-sandbox://runner/index.html')` true, `gerak-sandbox://lain/x` false.
- [ ] **Step 2:** Jalankan tes desktop terkait → FAIL.
- [ ] **Step 3:** Implementasi (pola `assetProtocol.ts`: `registerSchemesAsPrivileged` dengan `standard: true, secure: true`, tanpa `corsEnabled`/`supportFetchAPI`).
- [ ] **Step 4:** Tes → PASS.
- [ ] **Step 5: Commit** `feat(T-130): protocol sandbox + CSP frame-src`.

### Task 5: Engine `<CodeView>` dan antarmuka `CodeRunner`

**Files:**
- Create: `packages/engine/src/code/types.ts`, `packages/engine/src/code/CodeView.tsx`, `packages/engine/src/code/index.ts`
- Modify: `packages/engine/src/stage/context.ts` (opsi `codeRunner?: CodeRunner`), `packages/engine/src/elements/ElementView.tsx` (`case 'code'`), `packages/engine/src/index.ts`
- Test: `packages/engine/src/code/CodeView.test.tsx`

**Interfaces:**
- Produces (`types.ts`):
  ```ts
  export interface CodeDrawRequest { elementId: string; mode: 'svg' | 'canvas'; source: string; sourceHash: string; frame: number; t: number; p: number; fps: number; w: number; h: number; u: number; seed: number; props: Record<string, number | string | boolean> }
  export type CodeDrawResult = { kind: 'svg'; markup: string } | { kind: 'bitmap'; bitmap: ImageBitmap } | { kind: 'error'; phase: 'compile' | 'draw' | 'determinism' | 'timeout'; message: string };
  export interface CodeRunner {
    /** Hasil untuk permintaan persis ini bila sudah ada; bila belum, memulai permintaan dan memanggil `done` sekali saat selesai. */
    draw(req: CodeDrawRequest, done: () => void): CodeDrawResult | undefined;
    /** Hasil terakhir yang berhasil untuk elemen + sourceHash (preview menampilkannya selama menunggu). */
    last(elementId: string, sourceHash: string): CodeDrawResult | undefined;
    subscribe(listener: () => void): () => void;
  }
  export function codeSourceHash(source: string): string; // hash string murni & deterministik (mis. FNV-1a 64-bit hex)
  ```
- Consumes: `CodeElementData`, `codePropsRecord`, `CODE_CANVAS_MAX_PX` (Task 2); `ReadinessRegistry.register(key)` yang ada.

- [ ] **Step 1: Tes gagal** — `CodeView.test.tsx` dengan `CodeRunner` palsu:
  - `it('mode render: mendaftar readiness sampai done dipanggil, lalu menggambar svg tersanitasi')` (pakai `sanitizeSvg` palsu yang menandai markup).
  - `it('preview: selama menunggu menampilkan last(); tanpa last tidak menggambar apa pun')`.
  - `it('di luar jendela tampil (from/duration/hidden) → draw tidak dipanggil, tidak ada readiness tertunda')` (Review Focus 4).
  - `it('hasil error → elemen kosong + data-gk-code-error berisi phase')`.
  - `it('tanpa codeRunner di context → Missing (render: null, preview: kotak putus-putus)')`.
- [ ] **Step 2:** `pnpm --filter @gerak/engine test` → FAIL.
- [ ] **Step 3:** Implementasi `CodeView` (`useSyncExternalStore(runner.subscribe, …)`; bitmap digambar ke `<canvas>` milik view lewat `ref` di effect yang tergantung `result` saja — bukan timer). Elemen hidup untuk koreografi: tambah `'code'` ke `LIVING_TYPES` di `packages/scene-spec/src/quality.ts` dan anggap `hasContinuousMotion` true untuk `code`.
- [ ] **Step 4:** Tes engine + scene-spec → PASS; `pnpm lint` (aturan larangan timer engine) lulus.
- [ ] **Step 5: Commit** `feat(T-130): CodeView engine + kontrak CodeRunner`.

### Task 6: `CodeHost` (implementasi `CodeRunner` di renderer & render-runtime)

**Files:**
- Create: `apps/desktop/src/sandbox-host/CodeHost.ts` (+ `CodeHost.test.ts`)
- Modify: `apps/desktop/src/renderer/src/app/studio/preview/PreviewPanel.tsx` dan `apps/desktop/src/render-runtime/main.tsx` (buat satu `CodeHost` per dokumen, teruskan sebagai `codeRunner`)

**Interfaces:**
- Produces: `class CodeHost implements CodeRunner { constructor(opts: { mode: 'preview' | 'render'; clock: ReadinessClock; createFrame?: () => SandboxFrame; onError?: (elementId: string, r: Extract<CodeDrawResult, {kind:'error'}>) => void }); dispose(): void }`; `SandboxFrame = { post(msg: HostToRunner, transfer?: Transferable[]): void; onMessage(cb: (data: unknown, source: unknown) => void): () => void; isSource(source: unknown): boolean; destroy(): void }` (implementasi bawaan = iframe tersembunyi `sandbox="allow-scripts"`).
- Consumes: `HostToRunner`/`RunnerToHost` + skema (Task 3), `CodeRunner` (Task 5).

- [ ] **Step 1: Tes gagal** — `CodeHost.test.ts` dengan `SandboxFrame` palsu dan jam palsu:
  - `it('pesan dari source lain atau bentuk tidak valid diabaikan')`.
  - `it('seq lama diabaikan; hanya frame terbaru yang ditunggu saat scrubbing (coalesce)')`.
  - `it('source berubah → hasil sourceHash lama tidak pernah dikembalikan oleh draw/last')` (Review Focus 1).
  - `it('dua elemen dengan source sama → init terpisah per elementId, hasil tidak tertukar')` (Review Focus 2).
  - `it('preview: 50 ms tanpa balasan → done dipanggil, last() tetap; 3× berturut-turut → dispose + init ulang')`.
  - `it('render: 2000 ms tanpa balasan → hasil error phase timeout dan onError dipanggil')`.
  - `it('svg balasan disimpan apa adanya; sanitasi tetap di CodeView')`.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/sandbox-host` → FAIL.
- [ ] **Step 3:** Implementasi. Cache kunci `elementId + sourceHash + frame`; batasi cache 120 entri per elemen.
- [ ] **Step 4:** Tes → PASS.
- [ ] **Step 5: Commit** `feat(T-130): CodeHost`.

### Task 7: Kunci Pro & ekspor

**Files:**
- Create: `apps/desktop/src/main/license/entitlements.ts` (+ tes) — **bila T-172 belum ada**; bila sudah ada, pakai API T-172 dan lewati pembuatan berkas ini
- Modify: `apps/desktop/src/main/render/renderService.ts`, `renderPlan.ts`, `render.ipc.ts`; `packages/ipc-contract/src/render.ts` (opsi `stripCode?: boolean`, galat `CODE_SCENE_PRO`, `CODE_SCENE_TIMEOUT`)
- Modify: `apps/desktop/src/render-runtime/main.tsx` (galat CodeHost render → laporkan `CODE_SCENE_TIMEOUT`/`CODE_SCENE_ERROR` ke orkestrator)
- Test: `entitlements.test.ts`, `renderService.test.ts`, `renderPlan.test.ts`

**Interfaces:**
- Produces: `currentEntitlements(env: { packaged: boolean; env: Record<string, string | undefined> }): { pro: boolean }` — terpaket: `false` sampai T-172 menyediakan verifikasi; tidak terpaket: `GERAK_DEV_PRO === '1'`. `stripCodeElements(doc: ProjectDocumentData): ProjectDocumentData` (elemen `code` → `shape` rect transparan dengan `name` sama, untuk ekspor tanpa kode).
- Consumes: `CodeElementData` (Task 2).

- [ ] **Step 1: Tes gagal** — render dokumen berisi `code` tanpa Pro → `AppError` `CODE_SCENE_PRO` (pesan i18n `error.render.codeScenePro`); dengan `stripCode: true` → ekspor jalan dan dokumen yang dikirim ke runtime tanpa elemen `code`; dengan Pro → elemen dipertahankan; build terpaket tanpa T-172 → `pro: false` walau env diset.
- [ ] **Step 2:** Tes desktop → FAIL.
- [ ] **Step 3:** Implementasi; kunci dicek di `renderService` (main), bukan di renderer.
- [ ] **Step 4:** Tes → PASS.
- [ ] **Step 5: Commit** `feat(T-130): kunci Pro elemen code di ekspor`.

### Task 8: Pipeline AI — prompt, lint, uji asap, fallback

**Files:**
- Create: `packages/ai/src/prompts/code.system.md` (dokumen API 5.2, kapan memakai/tidak, 3 contoh few-shot: hamburan cahaya, gelombang merambat, orbit berjejak)
- Modify: `packages/ai/src/prompts/build.ts` (sisipkan `code.system.md` ke system SCENE & EDIT hanya bila `allowCode`), `packages/ai/src/stages/animate.ts` (`AnimateInput.allowCode?: boolean`, `AnimateInput.codeSmoke?: CodeSmokeTester`), `packages/ai/src/stages/repair.ts`, `packages/ai/src/stages/edit.ts`
- Create: `packages/ai/src/stages/codeSmoke.ts` (+ tes)
- Test: `codeSmoke.test.ts`, `animate.test.ts`, `prompts.test.ts` (snapshot), fixture replay baru

**Interfaces:**
- Produces: `type CodeSmokeTester = (scene: SceneData, element: CodeElementData, fps: number) => Promise<{ ok: true } | { ok: false; phase: 'compile' | 'draw' | 'determinism' | 'timeout'; message: string }>`; `applyCodeSmoke(scene: SceneData, tester: CodeSmokeTester | undefined, fps: number): Promise<{ scene: SceneData; failure?: { elementId: string; phase: string; message: string } }>`; `replaceCodeWithIllustration(scene: SceneData, elementId: string): SceneData` (→ `illustration` dengan `source: { request: el.a11yLabel }`, `transform/from/duration/depth` dipertahankan).
- Consumes: `lintCodeElements` (Task 2, sudah ikut `validateDocument` → REPAIR otomatis), `choreographScene` (T-180).

- [ ] **Step 1: Tes gagal**:
  - `prompts.test.ts`: `allowCode: false` → system SCENE tidak memuat `draw(`; `true` → memuat (snapshot diperbarui sengaja).
  - `animate.test.ts` (provider scripted): keluaran dengan `code` saat `allowCode: false` → elemen diganti ilustrasi `request` dan peringatan di `scene.validation.warnings`.
  - `codeSmoke.test.ts`: tester gagal sekali → satu putaran REPAIR dengan pesan runtime (cek isi pesan user ke provider memuat `phase` dan `message`), lalu lolos; gagal dua kali → `replaceCodeWithIllustration` + peringatan; tester `undefined` → adegan apa adanya.
  - EDIT: konteks memuat `source` lengkap hanya bila elemen `code` dipilih (`selection.elementId`) — selain itu hanya `a11yLabel` + `props`.
- [ ] **Step 2:** `pnpm --filter @gerak/ai test` → FAIL.
- [ ] **Step 3:** Implementasi; putaran REPAIR uji asap terpisah dari `maxRepairRounds`.
- [ ] **Step 4:** Tes ai → PASS (fixture replay yang hanya berubah system prompt: `AI_REKEY=1`, lalu hapus sumber lama yang tak terpakai; pesan user yang berubah butuh fixture sintetis baru bertanda `synthetic: true`).
- [ ] **Step 5: Commit** `feat(T-130): pipeline AI elemen code`.

### Task 9: Penguji asap di main + kabel pipeline

**Files:**
- Create: `apps/desktop/src/main/ai/codeSmokeTester.ts` (+ tes dengan jendela tiruan)
- Modify: `apps/desktop/src/main/ai/pipelineService.ts` (isi `allowCode` = `currentEntitlements().pro && settings.ai.codeScenes === 'auto'`; isi `codeSmoke`), `packages/ipc-contract/src/settings.ts` (`ai.codeScenes: z.enum(['auto','off']).default('auto')`)

**Interfaces:**
- Produces: `createCodeSmokeTester(deps: { openHiddenRuntime: () => Promise<RuntimeHandle> }): CodeSmokeTester & { close(): Promise<void> }` — satu jendela tersembunyi dipakai ulang selama satu generate, frame uji = pertama, tengah, terakhir umur elemen.
- Consumes: `CodeSmokeTester` (Task 8), `currentEntitlements` (Task 7), render-runtime + `CodeHost` (Task 6).

- [ ] **Step 1: Tes gagal** — tester memakai satu runtime untuk tiga adegan berurutan; galat runtime diterjemahkan ke `{ok:false, phase, message}`; `close()` menutup jendela; settings lama tanpa `codeScenes` terbaca `auto`.
- [ ] **Step 2–4:** FAIL → implementasi → PASS.
- [ ] **Step 5: Commit** `feat(T-130): uji asap kode di main`.

### Task 10: Studio — inspector, panel kode, pengaturan, kepercayaan

**Files:**
- Create: `apps/desktop/src/renderer/src/app/studio/inspector/CodePropsFields.tsx`, `CodeEditorDialog.tsx`, `CodeErrorBadge.tsx` (+ tes RTL & axe)
- Modify: `apps/desktop/src/renderer/src/app/studio/inspector/InspectorPanel.tsx`, `inspectorOps.ts` (patch `props`/`source`), layar Pengaturan AI (`ai.codeScenes`), `packages/ui` hanya bila komponen dasar belum ada
- Modify: `apps/desktop/src/main/projects/templateService.ts` dan `projectService.ts` (impor dari luar berisi `code` → `project-local.json` `{ codeTrusted: false }` di folder proyek, tidak ikut ekspor `.gerak`); IPC `project:trustCode` di `packages/ipc-contract`
- Modify: `apps/desktop/src/renderer/src/locales/{id,en}.json` (semua teks baru)
- Test: komponen di atas, `inspectorOps.test.ts`, tes service impor

**Interfaces:**
- Consumes: `CodeElementData`, `codePropsRecord` (Task 2); `CodeHost.onError` (Task 6); `currentEntitlements` lewat IPC info lisensi yang ada/T-172 (UI hanya menampilkan kunci; penegakan di main).
- Produces: IPC `project:trustCode({ id }) → { ok: true }`; `CodeHost` tidak mengirim `init` untuk proyek dengan `codeTrusted: false` (elemen tampil sebagai kotak + tombol "Jalankan kode").

- [ ] **Step 1: Tes gagal** — props angka/warna/boolean/string tampil sebagai kontrol React Aria bertipe dan menghasilkan patch `props` yang benar; dialog "Sunting kode" menolak simpan bila `lintCodeElements` galat (pesan baris:kolom), Simpan menghasilkan satu patch `replace` (undo mengembalikan); lencana galat + tombol "Minta AI memperbaiki" mengirim EDIT dengan konteks galat; pengguna Gratis melihat lencana "Pro" dan kontrol terkunci; axe tanpa pelanggaran di 3 tema; impor templat berisi `code` → `codeTrusted:false`, `project:trustCode` → `true`.
- [ ] **Step 2–4:** FAIL → implementasi → PASS; `pnpm i18n:check` lulus.
- [ ] **Step 5: Commit** `feat(T-130): UI elemen code di Studio`.

### Task 11: E2E keamanan, determinisme, ekspor + dokumen

**Files:**
- Create: `tests/e2e/code-scene.spec.ts`; fixture `tests/fixtures/code/` (kode baik, jahat, macet)
- Modify: `docs/02-ARCHITECTURE.md` (ADR-013 dari spec §9; §8 baris Custom Code Scene diperbarui; §7.1 `code/`), `docs/03-SCENE-SPEC.md` (§3.1 `code`, §2 `SPEC_VERSION` 3, §7), `docs/04-AI-PIPELINE.md` (uji asap), `docs/11-PRODUCT-STRATEGY.md` §5.2 (fitur Pro), `docs/08-TASKS.md` (T-130 dicentang + catatan)

- [ ] **Step 1: Tes E2E** (`GERAK_DEV_PRO=1`, AI replay):
  - `test('frame sama dirender 2× → hash piksel identik, juga setelah seek mundur')`.
  - `test('kode jahat (parent.document, document.cookie, fetch, top.location, window.gerak) tidak berefek; tidak ada permintaan jaringan')` — pantau `session.webRequest` di jendela uji.
  - `test('while(true): Studio tetap responsif (klik tombol < 500 ms), lencana galat tampil; ekspor gagal dengan CODE_SCENE_TIMEOUT')`.
  - `test('MP4 ekspor dengan elemen code: frame 30 sama dengan pratinjau frame 30 (selisih piksel ≤ 0,2%)')` dan `test('waktu ekspor adegan ber-code ≤ 1,3× adegan sama tanpa code')`.
  - `test('tanpa Pro: ekspor ditolak dengan pilihan tingkatkan / ekspor tanpa kode')`.
  - `test('impor templat berisi code: tidak jalan sampai Jalankan kode diklik')`.
- [ ] **Step 2:** `pnpm test:e2e` → semua lulus; `pnpm verify` hijau; `pnpm test:visual` lulus (baseline diperbarui hanya bila ada perubahan visual yang disengaja, diff diperiksa).
- [ ] **Step 3:** Perbarui dokumen di atas.
- [ ] **Step 4: Commit** `feat(T-130): E2E elemen code + dokumentasi`.
