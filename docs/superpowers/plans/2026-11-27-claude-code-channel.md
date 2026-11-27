# Saluran Claude Code (server MCP + skill) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Biner aplikasi yang dijalankan dengan `--mcp` melayani alat MCP (stdio, tanpa jendela) sehingga Claude Code bisa membuat proyek Gerak, menulis adegan tervalidasi, melihat frame, dan merender MP4; plus skill dan pemasangannya dari Pengaturan.

**Architecture:** `main/index.ts` dipecah menjadi `startGui()` dan `startMcp()`. `startMcp()` menyalakan hanya layanan yang dibutuhkan lalu menjalankan `McpServer` (SDK resmi) di stdio. Alat-alat adalah modul kecil di `main/mcp/tools/` yang memanggil kode yang sama dengan pipeline AI (`assembleScene`, `autoFixDocument`, modul simpan bersama hasil ekstraksi), `RenderService` yang sama untuk render, dan `createCriticFrameRenderer` untuk frame. Pemasangan skill = IPC + bagian Pengaturan.

**Tech Stack:** TypeScript strict, Zod, Electron 45 (main), `@modelcontextprotocol/sdk` (MIT), Vitest, Playwright Electron (klien MCP resmi lewat stdio untuk E2E), React Aria + i18n untuk UI.

**Spec:** `docs/superpowers/specs/2026-11-27-claude-code-channel-design.md` (baca dulu; plan ini berargumen dari sana).

## Global Constraints

- **Prasyarat:** T-180 dan T-130 sudah di-commit (Task 1 langkah 1 memeriksanya; bila belum, berhenti dan minta pengguna).
- **stdout hanya JSON-RPC MCP.** Mode `--mcp`: `log.transports.console.level = false` selalu (bukan hanya terpaket), tidak ada `console.log` di jalur ini; diagnostik ke berkas log/stderr.
- Alat (nama persis): `gerak_guide`, `gerak_search_library`, `gerak_list_projects`, `gerak_get_project`, `gerak_create_project`, `gerak_write_scene`, `gerak_edit_scene`, `gerak_delete_scene`, `gerak_reorder_scenes`, `gerak_import_svg`, `gerak_preview_frames`, `gerak_render`.
- Batas masukan: JSON adegan ≤ **200 KB**; `patch` ≤ **200** operasi; `gerak_search_library` `limit` ≤ **30**; `gerak_preview_frames`: ≤ **4** frame, `width` ≤ **720** (bawaan **540**), frame bawaan = **25% / 60% / 95%** (`criticFrameNumbers`); SVG ≤ batas `assetService`.
- Alat menerima **isi**, bukan jalur. Keluaran render hanya ke `renders/` folder proyek. Tidak ada alat: hapus proyek, ubah pengaturan, baca berkas. Satu-satunya penghapusan: `gerak_delete_scene` (snapshot dulu).
- **Tidak ada kode gerbang paket terpisah untuk MCP**: render lewat `RenderService.start` yang sama (entitlements, `codeRunnable`, `PRO_REQUIRED`). Elemen `code` ditolak oleh `gerak_write_scene` bila `!(entitlements.pro && settings.ai.codeScenes === 'auto')`, **sebelum** `assembleScene(..., allowCode: true)`.
- Skill: jalur tujuan `~/.claude/skills/gerak/SKILL.md`, ditulis hanya setelah konfirmasi; perintah yang ditampilkan: `claude mcp add gerak -- "<jalur biner>" --mcp` (aplikasi **tidak** menjalankan `claude` dan tidak menyentuh `~/.claude.json`). `SKILL.md` ada di `apps/desktop/src/main/claudeCode/SKILL.md` dan diimpor `?raw` (header memuat `gerak-skill-version: <n>`).
- Dependensi baru hanya MIT/Apache/BSD/ISC, lolos `minimumReleaseAge` (jangan menambah `minimumReleaseAgeExclude`; pakai versi sebelumnya bila terlalu baru), dicatat di `THIRD_PARTY_NOTICES.md` bila berkas itu sudah ada. Jangan `CI=true pnpm …` (memicu `pnpm install --production` yang menghapus devDependencies).
- Semua teks UI via i18n (ID + EN, `pnpm i18n:check`); edit berkas locale **secara teks** (ada kunci `error.asset` ganda; round-trip JSON membuangnya). Kontrol dari React Aria lewat `packages/ui`; warna dari token.
- Test AI tanpa biaya: tidak ada panggilan model di mode ini sama sekali. `packages/ai` tanpa `electron`.
- Commit: `feat(T-181): …`, **hanya bila pengguna meminta** (CLAUDE.md); langkah "Commit" di bawah dilewati kecuali diminta.

## Review Focus

1. `projectId`/`sceneId`/`assetId` tidak dikenal atau milik proyek lain → galat alat yang jelas (`isError`, pesan ramah-LLM), tidak melempar dan tidak menjatuhkan server. (Task 4–6)
2. `gerak_preview_frames` pada proyek tanpa adegan, `sceneId` tak ada, atau nomor frame di luar `0..durasi−1` → galat yang menyebut rentang sah, bukan gambar kosong. (Task 7)
3. stdin ditutup saat render berjalan → render dibatalkan, ffmpeg tidak tersisa, proses berhenti. (Task 3 dan Task 7)
4. `gerak_render` saat proyek yang sama sedang dirender (Studio atau sesi lain) → galat `busy` yang jelas, tidak menggantung. (Task 7)
5. Jalur biner/skill dengan spasi dan karakter non-ASCII: perintah pemasangan dikutip benar per OS; `SKILL.md` yang sudah ada dan diubah pengguna tidak ditimpa tanpa persetujuan eksplisit. (Task 8)

---

### Task 1: Spike mode `--mcp` (gerbang keras; dibuang setelahnya)

**Files:**
- Create (sementara): `spikes/mcp/*`
- Create: `docs/superpowers/specs/2026-11-27-claude-code-channel-spike.md`

- [ ] **Step 1:** Pastikan `git status` tidak menyisakan perubahan T-180/T-130 yang belum di-commit (berkas `quality.ts`, `choreography.ts`, `code/`, `sandbox/`, `codeGate.ts`). Bila ada: berhenti dan minta pengguna meng-commit dulu.
- [ ] **Step 2:** Tulis skrip main sementara (`electron spikes/mcp/main.js --mcp`): `app.dock?.hide()`, tanpa `requestSingleInstanceLock`, `BrowserWindow` offscreen untuk uji (d), server MCP `@modelcontextprotocol/sdk` lewat stdio dengan satu alat `ping`, keluar saat stdin tertutup. Tulis klien Node (`StdioClientTransport`) yang meluncurkannya.
- [ ] **Step 3:** Ukur dan catat: (a) tanpa jendela dan tanpa ikon Dock; (b) `initialize` + `tools/list` + `tools/call` stabil dan stdout hanya berisi JSON-RPC; (c) berjalan saat build GUI aplikasi (`apps/desktop`, `electron out/main/index.js`) terbuka, memakai `userData` yang sama; (d) `capturePage` jendela offscreen berhasil tanpa jendela utama dan `window-all-closed` tidak mematikan proses; (e) waktu sampai `initialize` dijawab (median 5 kali); (f) berhenti bersih saat stdin ditutup (tanpa proses tersisa). Catat OS yang tidak teruji (Windows/Linux) sebagai belum teruji.
- [ ] **Step 4:** Tulis `…-spike.md` berisi hasil (a)–(f) dan keputusan: **lanjut** bila semuanya lolos; bila tidak, terapkan urutan cadangan spec §7 (pembungkus tipis → `userData` terpisah → berhenti dan lapor ke pemilik) dan sesuaikan Task 3 sebelum lanjut.
- [ ] **Step 5:** Hapus `spikes/mcp/` (dan proses sisa).

### Task 2: Ekstrak konteks adegan + jalur simpan bersama dari `pipelineService`

**Files:**
- Create: `apps/desktop/src/main/scenes/sceneContext.ts`, `apps/desktop/src/main/scenes/persistScene.ts`
- Modify: `apps/desktop/src/main/ai/pipelineService.ts` (pakai modul baru; tetap mengekspor `upsertScene` untuk tes yang ada)
- Test: `apps/desktop/src/main/scenes/persistScene.test.ts`, `sceneContext.test.ts`; tes `pipelineService.test.ts` yang ada menjadi pengaman

**Interfaces:**
- Produces:
  - `buildSceneContext(project: ProjectDocumentData, userItems: readonly LibraryItem[], icons: ReadonlySet<string>): { validation: ValidationContext; library: LibraryIndex | undefined }` (isi sama dengan `buildSceneContext` lama di `pipelineService`; pemanggil menyediakan `userItems` dan `icons` (`iconKeySet()`)).
  - `upsertScene(doc: ProjectDocumentData, scene: SceneData): void` (dipindah apa adanya).
  - `applySceneToProject(doc: ProjectDocumentData, scene: SceneData, opts: { assets: readonly AssetRefData[]; status: 'ready' | 'error'; storyboard?: StoryboardSceneData; position?: number }): void` — mengubah `doc` (salinan segar dari disk): menambah `storyboard` bila baru; `upsertScene` bila `position` kosong, bila `position` ada menyisipkan adegan baru di indeks itu (dijepit) dan **menomori ulang `order` storyboard** agar sama dengan urutan adegan; menautkan ulang `audio.voiceover[].sceneId` dari `storyboardId` ke `scene.id`; menggabungkan `assets` tanpa duplikat id; mengisi `sb.status`.

- [ ] **Step 1: Tes gagal** — `persistScene.test.ts`: `applySceneToProject` (a) adegan baru tanpa `position` masuk menurut `order` storyboard; (b) dengan `position: 0` masuk paling depan dan `order` storyboard menjadi `0..n−1` sesuai urutan adegan; (c) `position` di luar rentang dijepit; (d) mengganti adegan berstoryboard sama mempertahankan indeksnya; (e) `voiceover.sceneId` yang berisi `storyboardId` diganti `scene.id`; (f) aset dengan id sama tidak ganda; (g) `status` terisi. `sceneContext.test.ts`: `libraryIds.illustration` memuat id pustaka tema **dan** id item pengguna; `resolveColor('$ink')` bukan undefined; `library` undefined bila tak ada item.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/scenes` → FAIL (modul belum ada).
- [ ] **Step 3:** Implementasi dua modul; ubah `pipelineService.ts` memakainya (`persist` di dalam `startGenerate` memanggil `applySceneToProject` pada salinan segar; `buildSceneContext` lama menjadi pembungkus tipis yang mengambil `iconKeySet()` dan `deps.userLibrary?.items()`). `upsertScene` diekspor ulang dari `pipelineService`.
- [ ] **Step 4:** `pnpm --filter @gerak/desktop exec vitest run src/main/scenes src/main/ai` → PASS (semua tes pipeline lama tetap hijau).
- [ ] **Step 5: Commit** `refactor(T-181): ekstrak konteks & simpan adegan bersama`.

### Task 3: Mode `--mcp`: pemecahan startup, layanan, server tanpa alat

**Files:**
- Create: `apps/desktop/src/main/mcp/mode.ts`, `apps/desktop/src/main/mcp/services.ts`, `apps/desktop/src/main/mcp/server.ts`, `apps/desktop/src/main/mcp/types.ts`, `apps/desktop/src/main/mcp/start.ts`
- Modify: `apps/desktop/src/main/index.ts` (pecah menjadi `startGui()`/`startMcp()`), `apps/desktop/src/main/logging/logger.ts` (`initLogging(options?: { console?: boolean })`), `apps/desktop/package.json` (devDependency SDK)
- Test: `mcp/mode.test.ts`, `mcp/server.test.ts`, `logging/logger.test.ts` (bila ada); E2E: `tests/e2e/mcp.spec.ts`

**Interfaces:**
- Produces:
  - `isMcpMode(argv: readonly string[]): boolean` (`argv` memuat `--mcp`).
  - `McpContent = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: 'image/png' }`; `McpToolResult = { content: McpContent[]; isError?: boolean }`.
  - `McpToolContext = { services: McpServices; signal: AbortSignal; progress(pct: number, message?: string): void }`.
  - `McpTool<S extends z.ZodType> = { name: string; description: string; input: S; run(input: z.infer<S>, ctx: McpToolContext): Promise<McpToolResult> }`.
  - `McpServices = { projects: ProjectService; assets: AssetService; userLibrary: UserLibrary; settings(): SettingsData; entitlements(): { pro: boolean }; codeGate: CodeGate; render: RenderService; jobs: JobHub; frames: CriticRenderFramesFn; now(): Date; newId(): string }` dengan `JobHub = { wait(jobId: string): Promise<{ ok: true; result: unknown } | { ok: false; error: AppErrorData }> }` (diisi oleh emitter `RenderService` lokal).
  - `createMcpServices(): Promise<McpServices>`; `createMcpServer(tools: readonly McpTool[], services: McpServices): McpServer`; `startMcp(): Promise<void>` (menyambungkan `StdioServerTransport`, menutup saat stdin selesai: batalkan render berjalan, tutup DB, `app.quit()`).
  - `registerTools(): readonly McpTool[]` di `mcp/tools/index.ts` (kosong di task ini; diisi Task 4–7).

- [ ] **Step 1: Tes gagal** — `mode.test.ts`: `isMcpMode(['x','--mcp'])` true; `['x']` false; `['--mcpx']` false. `server.test.ts` (klien SDK `InMemoryTransport`): `tools/list` mencerminkan `tools` yang diberikan (nama, deskripsi, skema JSON dari Zod); memanggil alat dengan masukan salah → respons `isError` berisi pesan validasi (server tidak melempar); alat yang melempar → `isError` dengan pesan umum dan tanpa jejak tumpukan; `ctx.progress` mengirim notifikasi `notifications/progress` bila klien memberi `progressToken`. `logger`: `initLogging({ console: false })` membuat `log.transports.console.level === false` walau build tidak terpaket.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/mcp` → FAIL.
- [ ] **Step 3:** `pnpm add -D @modelcontextprotocol/sdk --filter @gerak/desktop --config.confirmModulesPurge=false` (SDK dibundel; periksa `pnpm --filter @gerak/desktop build` menghasilkan main CJS yang memuatnya). Implementasi modul di atas. `index.ts`: `if (isMcpMode(process.argv)) startMcp() else startGui()` setelah `app.setName`, `registerAssetScheme()`, `initLogging({ console: !isMcpMode(...) && !app.isPackaged })`; `startMcp` TIDAK memanggil `requestSingleInstanceLock`, `createMainWindow`, `registerAppHandlers/LogHandlers` maupun `register*Handlers`; memanggil `app.dock?.hide()` (macOS), `initSettings`, `initDatabase`, `initProjects`, `initAssets`, `initUserLibrary`, `installAssetProtocol`, `installSandboxProtocol`, `installSecurityGuards`; membuat `RenderService` lewat `createRenderService` dengan emitter yang mengisi `JobHub` (tanpa `chooseSavePath`/`notify`, dengan `entitlements: () => currentEntitlements({ packaged: app.isPackaged, env: process.env })` dan `codeRunnable: (id) => codeGate().runnable(id)` seperti `render.ipc.ts`). `createMcpServices` juga mengisi `codeGate` (singleton `codeGate()` dari `projects.ipc`), `frames` (`createCriticFrameRenderer(async (size) => gateRenderWindow(await createRenderWindow(size), codeGate()))`), `settings` (`() => settings().get()`), dan `userLibrary`. `window-all-closed` tidak boleh memanggil `app.quit()` pada mode MCP.
- [ ] **Step 4:** Tes unit → PASS. `pnpm --filter @gerak/desktop build`, lalu E2E `tests/e2e/mcp.spec.ts` (klien SDK `StdioClientTransport` meluncurkan `electron apps/desktop/out/main/index.js --mcp` dengan `userData` sementara): `initialize` berhasil, `tools/list` = `[]`, **setiap baris stdout adalah JSON-RPC valid**, menutup stdin mengakhiri proses dalam ≤ 5 dtk (cek PID tidak ada), dan berjalan bersamaan dengan instance GUI (`launchApp`) yang terbuka.
- [ ] **Step 5: Commit** `feat(T-181): mode --mcp dan server MCP dasar`.

### Task 4: Alat baca: `gerak_guide`, `gerak_search_library`, `gerak_list_projects`, `gerak_get_project`

**Files:**
- Create: `apps/desktop/src/main/mcp/tools/guide.ts`, `searchLibrary.ts`, `projects.ts`; `mcp/tools/index.ts` (daftarkan)
- Test: `mcp/tools/guide.test.ts`, `searchLibrary.test.ts`, `projects.test.ts`

**Interfaces:**
- Consumes: `McpTool`, `McpServices` (Task 3); `buildSceneSystemBlock`, `promptThemeOf`, `searchIcons`, `createLibraryIndex`, `libraryCandidateLines`, `themeLibraryItemsFor`, `listThemes`, `getTheme`, `ASPECTS`, `canvasUnits` dari paket yang ada; `buildSceneContext` (Task 2).
- Produces: `guideTool`, `searchLibraryTool`, `listProjectsTool`, `getProjectTool: McpTool`; `buildGuideText(themeId: string, aspect: VideoAspect, allowCode: boolean): string`; `allowCodeFor(services: McpServices): boolean` (= `entitlements().pro && settings().ai.codeScenes === 'auto'`; dipakai juga Task 5).

- [ ] **Step 1: Tes gagal** — `guide.test.ts`: tanpa argumen → memuat id semua tema (`THEME_IDS`/`listThemes`) dan semua rasio; dengan `{themeId:'cinematic-story', aspect:'9:16'}` → memuat blok katalog (`ELEMENT CATALOG`), aturan ritme ("BEATS"), nama preset `dash-travel`; **tidak** memuat `api.props` bila `allowCode` false dan memuat bila true (atur lewat `services` palsu); `themeId` tak dikenal → `isError` + daftar id sah. `searchLibrary.test.ts`: kueri "kapal" menghasilkan baris kandidat; `limit: 31` ditolak skema; tanpa hasil → pesan memakai `gerak_import_svg`. `projects.test.ts`: `list` mengembalikan id/judul/jumlah adegan; `get` tanpa `sceneId` = ringkasan, dengan `sceneId` = JSON adegan lengkap; `projectId` tak dikenal → `isError` jelas, `sceneId` tak dikenal → `isError` menyebut id sah (Review Focus 1).
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/mcp/tools` → FAIL.
- [ ] **Step 3:** Implementasi (`gerak_get_project` tanpa `sceneId` memakai bentuk ringkas seperti `projectOutline` dari `@gerak/ai`).
- [ ] **Step 4:** Tes → PASS. Perbarui E2E `mcp.spec.ts`: `tools/list` memuat empat alat ini dan `gerak_guide` tanpa argumen mengembalikan daftar tema.
- [ ] **Step 5: Commit** `feat(T-181): alat baca MCP`.

### Task 5: Alat tulis: `gerak_create_project`, `gerak_import_svg`, `gerak_write_scene`

**Files:**
- Create: `apps/desktop/src/main/mcp/tools/createProject.ts`, `importSvg.ts`, `writeScene.ts`; daftarkan di `tools/index.ts`
- Test: `mcp/tools/createProject.test.ts`, `importSvg.test.ts`, `writeScene.test.ts`

**Interfaces:**
- Consumes: `projects.create/open/save/createSnapshot`, `assets.importBytes`, `assembleScene`, `autoFixDocument`, `applyCodeSmoke`/`sceneHasCode`, `resolveUserLibraryRefs`, `formatIssuesForLLM`, `LLMScene` (skema `scene`), `buildSceneContext`/`applySceneToProject` (Task 2), `allowCodeFor` (Task 4).
- Produces: `createProjectTool`, `importSvgTool`, `writeSceneTool: McpTool`; `ensureSessionSnapshot(services: McpServices, projectId: string): Promise<void>` di `mcp/sessionSnapshot.ts` — membuat satu snapshot per proyek per sesi, hanya bila proyek sudah punya adegan; dipakai semua alat yang menulis (Task 5–6). Masukan `gerak_write_scene`: `{ projectId: string; sceneId?: string; position?: number (int ≥ 0); storyboard: { title: string (1..80); narration: string; onScreenText?: string; visualIntent: string; durationSec: number (1..120) }; scene: unknown }` (`scene` divalidasi dengan `LLMScene`; ukuran JSON ≤ 200 KB). Keluaran sukses (teks JSON): `{ sceneId, durationInFrames, warnings: string[], fixes: number }`.

- [ ] **Step 1: Tes gagal** — `createProject`: membuat proyek di folder proyek, mengembalikan `projectId`, `folder`, `settings.aspect/themeId`; judul kosong/`aspect`/`themeId` tak sah ditolak. `importSvg`: SVG sah → `{assetId, path}`; berisi `<script>`/`onload` ditolak `isError`; `projectId` tak dikenal → `isError`. `writeScene` (layanan palsu in-memory): (a) adegan sah dari fixture `spec-v3` menghasilkan adegan tersimpan dengan `generatedBy.provider === 'claude-code'`, durasi = `round(durationSec×fps)`, dan **koreografi** (fixture "membeku" keluar tanpa peringatan `quality-beats` di `lintSceneQuality`); (b) `sceneId` ada → id dan indeks adegan tetap, isi berganti; tanpa `sceneId` dua kali → dua adegan; (c) `position: 0` menyisipkan di depan; (d) JSON salah skema → `isError` berisi `formatIssuesForLLM` dan **proyek tidak berubah**; (e) elemen `illustration` dengan `source.request` → ditolak dengan petunjuk `gerak_import_svg`/`libraryId`; (f) `assetId` yang tidak ada di proyek → `isError` (Review Focus 1); (g) elemen `code` ditolak dengan pesan "fitur Pro / dimatikan" saat `!allowCodeFor` dan **tidak ada penyimpanan**; dengan Pro + `auto` diterima dan uji asap palsu yang gagal mengembalikan galat runtime tanpa menyimpan; (h) `libraryId` pustaka pengguna di-materialisasi menjadi aset proyek (via `resolveUserLibraryRefs`); (i) `ensureSessionSnapshot`: `createSnapshot` dipanggil tepat sekali per sesi per proyek sebelum penulisan pertama ke proyek yang sudah punya adegan, dan tidak sama sekali untuk proyek kosong; (j) `durationSec: 0` dan `121` ditolak skema; JSON > 200 KB ditolak.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/mcp/tools` → FAIL.
- [ ] **Step 3:** Implementasi. `writeScene`: pra-periksa elemen `code` → `assembleScene({ data: scene, rawText: JSON.stringify(scene), stopReason: 'end_turn', usage: {input:0,output:0}, model: 'mcp', provider: 'claude-code', project, storyboard, frames, validation, sceneId, now, allowCode: true })` → bila `invalid` kembalikan issues → `resolveUserLibraryRefs` → `autoFixDocument` → `applyCodeSmoke` (bila ada elemen code) → buka proyek segar, `applySceneToProject`, `projects.save`. Nama alat + `description` ramah-LLM menyebut urutan penggunaan.
- [ ] **Step 4:** Tes → PASS; tambahkan ke E2E `mcp.spec.ts` alur `create_project → import_svg → write_scene` lewat stdio dan baca `project.json` di folder proyek.
- [ ] **Step 5: Commit** `feat(T-181): alat tulis MCP`.

### Task 6: `gerak_edit_scene`, `gerak_delete_scene`, `gerak_reorder_scenes`

**Files:**
- Create: `apps/desktop/src/main/mcp/tools/editScene.ts`, `deleteScene.ts`, `reorderScenes.ts`; daftarkan
- Test: `mcp/tools/editScene.test.ts`, `deleteScene.test.ts`, `reorderScenes.test.ts`

**Interfaces:**
- Consumes: `decodePatch` (`@gerak/ai`), `applyIdPatch` (`@gerak/scene-spec`), `validateDocument`, `autoFixDocument`, `formatIssuesForLLM`, `ensureSessionSnapshot` (Task 5).
- Produces: `editSceneTool`, `deleteSceneTool`, `reorderScenesTool: McpTool`. Masukan: `edit` `{ projectId, sceneId, patch: unknown[] (≤ 200) }`; `delete` `{ projectId, sceneId }` → `{ removed: string; remaining: number }`; `reorder` `{ projectId, order: string[] }`.

- [ ] **Step 1: Tes gagal** — edit: patch sah mengubah hanya elemen sasaran dan lolos validasi + auto-fix; patch yang menyentuh adegan lain ditolak (path harus berawalan `/scenes/@<sceneId>/`); patch yang membuat dokumen tidak valid → `isError` + issues dan proyek tidak berubah; `patch` dengan 201 operasi ditolak skema; edit pertama pada proyek berisi adegan memicu `ensureSessionSnapshot` tepat sekali; ubah `source`/`props`/`mode` elemen `code` tanpa izin ditolak (seperti `writeScene`). delete: adegan dan entri storyboard-nya hilang, `remaining` benar, snapshot dibuat sebelumnya, `sceneId` tak dikenal → `isError`; menghapus adegan terakhir diizinkan. reorder: `order` berisi id yang persis sama dengan himpunan adegan → urutan berubah dan `order` storyboard dinomori ulang; id kurang/lebih/ganda → ditolak tanpa perubahan.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/mcp/tools` → FAIL.
- [ ] **Step 3:** Implementasi; semua penulisan melalui `projects.save` pada salinan segar dari disk.
- [ ] **Step 4:** Tes → PASS; E2E `mcp.spec.ts` (alur ⑨ spec §6): ganti lewat `sceneId` (id & posisi tetap), `position`, hapus, reorder.
- [ ] **Step 5: Commit** `feat(T-181): alat ubah/hapus/urut adegan`.

### Task 7: `gerak_preview_frames` dan `gerak_render`

**Files:**
- Create: `apps/desktop/src/main/mcp/tools/previewFrames.ts`, `render.ts`; daftarkan
- Test: `mcp/tools/previewFrames.test.ts`, `render.test.ts`; E2E di `tests/e2e/mcp.spec.ts`

**Interfaces:**
- Consumes: `services.frames` (= `createCriticFrameRenderer` dengan jendela yang dibungkus `gateRenderWindow(…, codeGate)`), `criticFrameNumbers`, `services.render.start/cancel`, `services.jobs.wait`.
- Produces: `previewFramesTool`, `renderTool: McpTool`. `previewFrames` masukan `{ projectId, sceneId, frames?: number[] (≤ 4), width?: number (16..720) }`, keluaran: satu teks (nomor frame) + satu `image/png` per frame. `render` masukan `{ projectId, preset?: 'draft'|'standard'|'high', stripCode?: boolean }`, keluaran teks JSON `{ path, durationSec, width, height, bytes }` (dari hasil job + `ffprobe`/`estimate`), progres lewat `ctx.progress`, pembatalan lewat `ctx.signal` → `services.render.cancel(jobId)`.

- [ ] **Step 1: Tes gagal** — previewFrames (jendela palsu): bawaan 3 frame di 25/60/95% durasi adegan dan lebar 540; `frames: [0, 9999]` → `isError` menyebut rentang sah `0..<durasi−1>` (Review Focus 2); `frames` > 4 atau `width` 721 ditolak skema; proyek tanpa adegan / `sceneId` tak ada → `isError` jelas; elemen `code` pada proyek belum disetujui tidak dijalankan (dokumen melewati `codeGate`). render (layanan render palsu): sukses mengembalikan `path` di dalam `renders/` proyek dan memancarkan progres; `render.start` melempar `VALIDATION busy` → `isError` "sedang diekspor" tanpa menggantung (Review Focus 4); `PRO_REQUIRED`/`FORBIDDEN` dari `RenderService` diteruskan sebagai `isError` dengan pesan i18n yang diterjemahkan ke teks Indonesia singkat; `ctx.signal` abort → `cancel(jobId)` dipanggil dan alat selesai dengan `isError` "dibatalkan".
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/mcp/tools` → FAIL.
- [ ] **Step 3:** Implementasi; di `startMcp()` cabutkan pembatalan: saat stdin ditutup, `AbortController` sesi membatalkan semua render berjalan (Review Focus 3) sebelum `app.quit()`.
- [ ] **Step 4:** Tes → PASS. E2E (ffmpeg diperlukan; `test.skip` bila tak ada): alur penuh `create → write_scene ×2 → preview_frames (gambar PNG tersaji, lebar 540) → render (draft)` menghasilkan MP4 valid (`ffprobe`: h264, jumlah frame = total adegan); render dibatalkan dengan menutup stdin di tengah jalan → proses berhenti dan tidak ada proses `ffmpeg` tersisa; render saat Studio (instance GUI) mengekspor proyek yang sama → galat `busy`.
- [ ] **Step 5: Commit** `feat(T-181): pratinjau frame dan render MCP`.

### Task 8: Skill + pemasangan (backend)

**Files:**
- Create: `apps/desktop/src/main/claudeCode/SKILL.md`, `skill.ts`, `command.ts`, `claudeCode.ipc.ts`
- Modify: `packages/ipc-contract/src/channels.ts` (`claudeCode:status`, `claudeCode:installSkill`), `packages/ipc-contract/src/names.ts` (tambahkan kedua nama), `apps/desktop/src/main/index.ts` (daftarkan handler di `startGui()`)
- Test: `claudeCode/skill.test.ts`, `command.test.ts`, `packages/ipc-contract/src/names.test.ts` (yang ada)

**Interfaces:**
- Produces:
  - `skillTargetPath(home: string): string` = `<home>/.claude/skills/gerak/SKILL.md`.
  - `skillVersion(text: string): number | undefined` (membaca `gerak-skill-version: <n>` dari header).
  - `skillStatus(fs: SkillFs, home: string, bundled: string): { installed: boolean; version: number | undefined; bundledVersion: number; state: 'missing' | 'current' | 'outdated' | 'modified' }` (`modified` = isi berbeda dari versi dibundel DAN versi sama/lebih baru atau tanpa header).
  - `installSkill(fs: SkillFs, home: string, bundled: string, opts: { overwrite: boolean }): { written: boolean; reason?: 'exists-modified'; backupPath?: string }` — menulis hanya bila `missing`/`outdated`, atau bila `overwrite: true`; `modified` tanpa `overwrite` → `written: false, reason: 'exists-modified'`. Setiap kali berkas yang sudah ada dengan isi berbeda ditimpa (termasuk `outdated`, yang mungkin sudah diubah pengguna), salinannya disimpan dulu sebagai `SKILL.md.bak` di folder yang sama dan `backupPath` dikembalikan.
  - `mcpAddCommand(exePath: string, platform: NodeJS.Platform): string` — `claude mcp add gerak -- "<exe>" --mcp`; kutip ganda di macOS/Linux/Windows; jalur dengan `"` ditolak (lempar).
  - IPC: `claudeCode:status` → `{ state; version; bundledVersion; targetPath; command }`; `claudeCode:installSkill` input `{ overwrite?: boolean }` → `{ written; reason? }`. Jalur tujuan ditentukan main (`os.homedir()`), bukan renderer.

- [ ] **Step 1: Tes gagal** — `skill.test.ts` (FS palsu): `missing` → `installSkill` menulis berkas dan membuat folder; `outdated` (header versi lebih kecil) → tertimpa; `modified` (versi sama, isi diubah pengguna) → tidak tertulis tanpa `overwrite`, tertulis dengan `overwrite: true` (Review Focus 5); menimpa berkas berbeda (`outdated` maupun `modified`) selalu menyimpan `SKILL.md.bak` berisi isi lama, dan berkas yang sama persis tidak membuat cadangan; isi `SKILL.md` dibundel memuat header versi bilangan bulat dan menyebut `gerak_guide`, `gerak_write_scene`, `gerak_preview_frames`, `gerak_render`, serta larangan menjanjikan suara. `command.test.ts`: jalur dengan spasi dan non-ASCII (`/Applications/Gerak Studio.app/Contents/MacOS/Gerak Studio`, `C:\Program Files\Gerak Studio\Gerak Studio.exe`, `/home/aku/Aplikasi Ñandú/gerak`) dikutip persis; jalur berisi `"` ditolak.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/main/claudeCode` → FAIL.
- [ ] **Step 3:** Implementasi + tulis `SKILL.md` mengikuti alur spec §5.3 (header `gerak-skill-version: 1`, ringkas, Indonesia/Inggris sesuai bahasa pengguna). Daftarkan kanal di `channels.ts` + `names.ts` (tes `names.test.ts` yang ada memastikan sinkron).
- [ ] **Step 4:** `pnpm --filter @gerak/desktop exec vitest run src/main/claudeCode` dan `pnpm --filter @gerak/ipc-contract test` → PASS.
- [ ] **Step 5: Commit** `feat(T-181): skill dan pemasang Claude Code`.

### Task 9: Pengaturan "Claude Code" + muat ulang Beranda saat fokus

**Files:**
- Create: `apps/desktop/src/renderer/src/app/settings/ClaudeCodeSection.tsx` (+ test)
- Modify: `apps/desktop/src/renderer/src/app/settings/SettingsScreen.tsx` (bagian baru), `apps/desktop/src/renderer/src/app/home/HomeScreen.tsx` (panggil `project:rescan` saat jendela mendapat fokus, dengan jeda minimal 2 dtk), `locales/id.json` dan `en.json` (secara teks)
- Test: `ClaudeCodeSection.test.tsx`, tambahan di `SettingsScreen.test.tsx` dan `HomeScreen.test.tsx`

**Interfaces:**
- Consumes: kanal `claudeCode:status`, `claudeCode:installSkill` (Task 8), `project:rescan`.

- [ ] **Step 1: Tes gagal** — `ClaudeCodeSection.test.tsx` (jembatan palsu): menampilkan status (belum terpasang / versi / perlu diperbarui / diubah pengguna) sebagai teks, jalur tujuan, dan perintah pemasangan dengan tombol Salin (menyalin persis string `command` dari status); "Pasang skill" membuka dialog konfirmasi yang **menyebut jalur tujuan**, dan hanya setelah "Setuju" memanggil `claudeCode:installSkill` `{ overwrite: false }`; status `modified` menampilkan peringatan dan menawarkan "Timpa" yang memanggil `{ overwrite: true }`; axe tanpa pelanggaran di 3 tema. `SettingsScreen.test.tsx`: bagian "Claude Code" muncul di navigasi. `HomeScreen.test.tsx`: event `focus` jendela memicu `project:rescan` paling banyak sekali per 2 dtk dan memuat ulang daftar.
- [ ] **Step 2:** `pnpm --filter @gerak/desktop exec vitest run src/renderer/src/app/settings src/renderer/src/app/home` → FAIL.
- [ ] **Step 3:** Implementasi dengan React Aria (`Dialog`/`Button` dari `@gerak/ui`), semua teks via i18n; sisipkan kunci locale secara teks lalu `pnpm i18n:check`.
- [ ] **Step 4:** Tes desktop + `pnpm i18n:check` → PASS; `pnpm lint` bersih.
- [ ] **Step 5: Commit** `feat(T-181): bagian Claude Code di Pengaturan`.

### Task 10: E2E menyeluruh, dokumentasi, verifikasi

**Files:**
- Modify: `tests/e2e/mcp.spec.ts` (lengkapi skenario spec §6), `docs/02-ARCHITECTURE.md` (ADR-014 dari spec §9; §4 model proses: mode `--mcp`; §8 keamanan: baris MCP), `docs/08-TASKS.md` (T-181 dicentang + catatan), `docs/11-PRODUCT-STRATEGY.md` (§1/§6: saluran Claude Code sebagai corong ke Pro), `docs/03-SCENE-SPEC.md` tidak berubah
- Test: seluruh suite

- [ ] **Step 1: Tes E2E** (semua lewat klien MCP resmi, stdio): ① `tools/list` memuat 12 alat bernama persis; ② alur penuh menghasilkan MP4 valid; ③ tiap baris stdout JSON-RPC; ④ proses berhenti saat stdin ditutup dan tak ada Electron/ffmpeg tersisa; ⑤ berjalan bersamaan dengan Studio terbuka dan proyek muncul di Beranda setelah fokus; ⑥ tanpa Pro: `write_scene` berisi `code` → `isError` dan `render` proyek berisi `code` → `isError` PRO_REQUIRED; dengan `GERAK_DEV_PRO=1`: `code` diterima; ⑦ SVG berbahaya ditolak; ⑧ pembatalan render; ⑨ ganti/`position`/hapus/reorder; ⑩ adegan hasil fixture "membeku" keluar berkoreografi (0 peringatan `quality-beats`).
- [ ] **Step 2:** Tulis dokumen (ADR-014, model proses, keamanan, T-181, strategi).
- [ ] **Step 3:** Verifikasi penuh: `pnpm verify` (hijau), `pnpm test:visual` (tidak berubah), `pnpm --filter @gerak/desktop build` lalu seluruh E2E (`npx playwright test` dibagi tiga kelompok bila perlu) — semuanya lulus.
- [ ] **Step 4: Commit** `feat(T-181): saluran Claude Code — E2E dan dokumentasi`.
