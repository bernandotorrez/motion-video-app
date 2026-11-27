# Desain: Saluran Claude Code (server MCP lokal + skill)

Tanggal: 27 Nov 2026 · Status: draf, menunggu persetujuan · Terkait: ADR-002, ADR-003, ADR-008, ADR-012, ADR-013, `11 §1–§5`, T-172

## 1. Maksud & alasan

Pesaing utama menjual kursus + skill Claude Code (`11 §1`): pengguna menjalankan Claude Code di terminal dan model menulis kode animasi bebas. Hasilnya kaya, tetapi pengguna harus mengurus terminal, Node, ffmpeg, dan file, serta tidak ada editor visual.

Gerak Studio bisa menawarkan jalur yang sama tanpa kekurangan itu: **Claude Code menjadi AI-nya** (menulis Scene Spec JSON, SVG, dan elemen `code`), sementara Gerak menyediakan yang tidak dimiliki Claude Code: validasi + perbaikan otomatis + koreografi, pustaka prop & tema, render yang identik dengan aplikasi, dan hasil berupa **proyek Gerak biasa yang bisa dibuka dan diedit di Studio**.

Ini saluran kedua untuk pengguna mahir yang sudah punya Claude Code. Aplikasi tetap produk utama (tanpa langganan Claude). Saluran ini juga corong ke paket Pro karena memakai aturan paket yang sama (§5.5).

Ukuran keberhasilan: dari satu brief di Claude Code, tanpa campur tangan manual, dihasilkan proyek berisi adegan yang lolos `lintSceneQuality` dan MP4 yang lolos `ffprobe`; kualitas adegan setara hasil AI dalam aplikasi karena melewati pipa validasi/koreografi yang sama.

## 2. Tujuan, non-tujuan, anti-tujuan

**Tujuan**
- Server MCP (stdio) yang berjalan dari biner aplikasi tanpa jendela, dengan alat untuk: membaca panduan, mencari pustaka, membuat proyek, menulis/mengubah adegan, mengimpor SVG, melihat frame, dan merender MP4.
- Semua penulisan melewati kode yang sama dengan pipeline AI (`assembleScene`, `autoFixDocument`, `choreographScene`, lint kode), sehingga Claude Code mendapat umpan balik galat yang sama ramahnya dengan REPAIR.
- Claude Code dapat melihat hasilnya (frame PNG) dan memperbaikinya sendiri sebelum render.
- Skill (`SKILL.md`) yang memandu alurnya, dipasang dari Pengaturan aplikasi atas persetujuan pengguna.
- Aturan paket sama dengan aplikasi: gerbang lisensi/persetujuan di main berlaku apa adanya.

**Non-tujuan (fase ini)**
- Narasi suara (TTS), musik, SFX, takarir otomatis (butuh key/audio; fase berikutnya).
- Jembatan ke Studio yang sedang terbuka (pendekatan B) dan server MCP jarak jauh/HTTP.
- Mengubah konfigurasi Claude Code atau Claude Desktop secara otomatis, atau menjalankan perintah `claude` dari aplikasi.
- Panggilan model AI dari aplikasi (tidak ada provider, tidak ada API key di mode ini).
- Menghapus proyek atau mengekspor ke lokasi sembarang lewat MCP (menghapus adegan di dalam proyek diperbolehkan, lihat `gerak_delete_scene`).

**Anti-tujuan (gagal walau "jalan")**
- Apa pun selain JSON-RPC MCP tertulis ke stdout (merusak protokol).
- Agen bisa membaca/menulis berkas di luar folder proyek, atau melewati gerbang Pro/persetujuan.
- Proses Electron tanpa jendela tertinggal setelah sesi Claude Code berakhir.
- Studio yang sedang terbuka rusak, atau proyek hasil MCP kehilangan data karena tabrakan penyimpanan.
- Hasil lebih buruk dari AI dalam aplikasi karena panduan kualitas tidak sampai ke Claude Code.

## 3. Batasan

- Render hanya bisa di proses main Electron (jendela offscreen, ADR-012); fuse `RunAsNode` dimatikan (`02 §8`), jadi mode MCP = biner aplikasi dijalankan dengan argumen `--mcp`.
- Aplikasi memakai kunci instance tunggal (`requestSingleInstanceLock`); mode MCP harus melewatinya agar bisa berjalan bersama Studio.
- Database `gerak.db` sudah WAL + `busy_timeout = 3000` (`db/database.ts`): aman dipakai dua proses. Pengaturan (`settings.json`) dan folder proyek dibagi dengan Studio.
- Paket: `packages/ai` tanpa `electron`; renderer tanpa modul Node; IPC renderer lewat `ipc-contract`. Kode MCP ada di `apps/desktop/src/main/mcp/` (proses main) dan memakai paket yang sudah ada.
- Dependensi baru hanya MIT/Apache/BSD/ISC dan lolos `minimumReleaseAge` pnpm (SDK MCP resmi `@modelcontextprotocol/sdk`, MIT, versi ≥ 1 hari).
- Semua teks UI lewat i18n (ID + EN); kontrol React Aria lewat `packages/ui`.
- Elemen `code` mengikuti ADR-013 (Pro, sandbox, persetujuan) tanpa perubahan.
- **Prasyarat urutan:** pekerjaan T-180 (ritme/koreografi, `SPEC_VERSION` 2) dan T-130 (elemen `code`, `SPEC_VERSION` 3, protocol sandbox, gerbang kode) harus sudah di-commit lebih dulu; fitur ini mengubah berkas yang sama (`main/index.ts`, `render.ipc.ts`, `renderService.ts`) dan bergantung pada gerbang/entitlements dari T-130. Rencana disusun di atas keadaan itu.

## 4. Pendekatan yang dipertimbangkan

| | Pendekatan | Untung | Rugi |
|---|---|---|---|
| **A (dipilih)** | Aplikasi dijalankan dengan `--mcp`: tanpa jendela, MCP lewat stdio, hidup selama sesi Claude Code | Satu biner; seluruh kode render/validasi dipakai ulang; hasil di folder proyek biasa | Start ±1–2 dtk per sesi; perlu penanganan kunci instance dan stdout |
| B | Jembatan lokal ke Studio yang terbuka | Video muncul langsung di Studio | Aplikasi wajib terbuka; membuka port lokal |
| C | CLI Node mandiri + Chromium sendiri | Tanpa aplikasi | Menggandakan pipeline render, tidak lagi "pratinjau = ekspor", pemasangan berat |

Pemilik produk menyetujui aturan paket yang sama dengan aplikasi (27 Nov 2026); pendekatan A adalah saran yang dilanjutkan tanpa keberatan. B tetap terbuka sebagai tambahan.

## 5. Desain (yang sudah diputuskan)

### 5.1 Mode `--mcp`
- `main/index.ts`: bila `process.argv` memuat `--mcp` (dan bukan build terpaket tanpa argumen itu), jalur startup berbeda:
  - tanpa `requestSingleInstanceLock`, tanpa `createMainWindow`, `app.dock?.hide()` di macOS;
  - menginisialisasi hanya layanan yang dibutuhkan: pengaturan, database, proyek, aset, pustaka pengguna, render, entitlements, gerbang kode, protocol aset/sandbox, penjaga keamanan. **Tidak**: rahasia, pipeline AI, suara, jendela utama;
  - memulai server MCP di stdio; selesai (`app.quit()`) saat stdin tertutup atau sinyal berhenti, setelah membatalkan render yang berjalan dan menutup database.
- **stdout hanya untuk JSON-RPC.** Di mode ini `electron-log` hanya menulis ke berkas (konsol dimatikan), dan tidak ada `console.log` di jalur ini (dijaga tes E2E yang mem-parse setiap baris stdout). Diagnostik ke stderr.
- Satu proses MCP = satu sesi; beberapa sesi Claude Code berjalan sebagai proses terpisah (aman berkat WAL + penulisan berkas atomik).

### 5.2 Alat MCP (semua masukan divalidasi Zod; semua keluaran teks JSON ringkas, frame sebagai konten gambar)

| Alat | Masukan | Keluaran |
|---|---|---|
| `gerak_guide` | `themeId?`, `aspect?` | Tanpa argumen: daftar tema (id, nama, gaya), rasio, dan cara kerja. Dengan `themeId`+`aspect`: **panduan penulisan adegan lengkap** = `buildSceneSystemBlock(canvas, theme, allowCode)` (katalog elemen, preset, easing, recipe, aturan kualitas/ritme, dokumen elemen `code` hanya bila diizinkan) |
| `gerak_search_library` | `query`, `themeId?`, `limit≤30` | Kandidat prop/scene kit (`libraryCandidateLines`) dan ikon; tanpa hasil → petunjuk memakai `gerak_import_svg` |
| `gerak_list_projects` | – | Daftar proyek (id, judul, jumlah adegan, diubah) |
| `gerak_create_project` | `title`, `aspect`, `themeId`, `brief?`, `language?` | `{projectId, folder, settings}`; folder di folder proyek pengguna |
| `gerak_get_project` | `projectId`, `sceneId?` | Ringkasan proyek (outline seperti `projectOutline`) atau satu adegan lengkap |
| `gerak_write_scene` | `projectId`, `sceneId?` (ada = ganti adegan itu; kosong = adegan baru), `position?` (indeks sisip, bawaan: di akhir), `storyboard {title, narration, onScreenText?, visualIntent, durationSec}`, `scene` (bentuk `LLMScene`) | Sukses: `{sceneId, warnings, fixes, motionScore}`; gagal: daftar `Issue` (`formatIssuesForLLM`), **tidak ada yang disimpan** |
| `gerak_edit_scene` | `projectId`, `sceneId`, `patch[]` (RFC 6902 ber-ID, format `decodePatch`) | Seperti di atas, memakai `applyIdPatch` + validasi |
| `gerak_delete_scene` | `projectId`, `sceneId` | `{removed, remaining}`; snapshot dibuat dulu sehingga bisa dipulihkan di Studio |
| `gerak_reorder_scenes` | `projectId`, `order[]` (semua id adegan, urutan baru) | Urutan baru; ditolak bila id tidak persis sama dengan himpunan adegan |
| `gerak_import_svg` | `projectId`, `name`, `svg` (string) | `{assetId, path}` lewat `assetService.importBytes` (DOMPurify, hash, dedupe); ditolak bila tidak aman |
| `gerak_preview_frames` | `projectId`, `sceneId`, `frames?` (≤ 4, default 25%/60%/95%), `width?` (≤ 720, default 540) | Teks (nomor frame) + gambar PNG per frame |
| `gerak_render` | `projectId`, `preset?` (`draft`\|`standard`\|`high`), `stripCode?` | Menunggu selesai; mengirim notifikasi progres MCP; hasil `{path, durationSec, bytes, width, height}`; dapat dibatalkan lewat pembatalan MCP |

Catatan:
- `gerak_write_scene` memakai jalur yang sama dengan tahap ANIMATE **dan jalur simpan yang sama dengan `pipelineService`**: `assembleScene` (id, `durationInFrames` dari `durationSec`, validasi skema + semantik + lint kode, koreografi), `autoFixDocument`, lalu penyimpanan lengkap: `upsertScene` (urutan menurut `order`/`position`), status storyboard, penautan ulang `audio.voiceover[].sceneId`, materialisasi aset dari `libraryId` dan pustaka pengguna (`resolveUserLibraryRefs` + `importSvg`), dan `validation`. Bagian simpan itu **diekstrak dari `pipelineService` menjadi modul bersama** (`persistScene`) yang dipakai kedua jalur; tes pipeline yang ada menjadi pengaman refaktor.
- Penggantian adegan lewat `sceneId` mempertahankan id dan posisinya; tanpa `sceneId` selalu menambah adegan baru (pemanggil bertanggung jawab memakai `sceneId` saat mengulang). Elemen yang tidak bisa dipenuhi tanpa model — `illustration` ber-`source.request` — **ditolak dengan pesan** "buat SVG-nya lalu `gerak_import_svg` dan rujuk `assetId`, atau pakai `libraryId`".
- Elemen `code`: diterima hanya bila `currentEntitlements().pro` dan `ai.codeScenes === 'auto'` (aturan yang sama dengan `allowCodeFor`). **Tanpa izin, `gerak_write_scene` MENOLAK dengan galat jelas** ("elemen code adalah fitur Pro / dimatikan di Pengaturan") dan tidak menyimpan apa pun; berbeda dari pipeline dalam aplikasi yang menggantinya dengan ilustrasi, karena agen perlu tahu agar memilih cara lain. Pemeriksaan dilakukan sebelum `assembleScene(..., allowCode: true)`. Dengan izin, `gerak_write_scene` menjalankan uji asap (`applyCodeSmoke`) dan **mengembalikan galatnya ke Claude Code** (ia memperbaikinya sendiri; tidak ada penggantian otomatis).
- Jalur Pro `code` diimplementasikan dan diuji penuh (di pengembangan lewat `GERAK_DEV_PRO=1`). Selama T-172 belum ada, build terpaket selalu Gratis, sehingga `gerak_guide` tidak memuat dokumen `code` dan alat menolaknya.
- Proyek buatan MCP dianggap tepercaya untuk kode (sama seperti hasil AI dalam aplikasi); batas keamanannya sandbox ADR-013.

### 5.3 Panduan & skill
- `gerak_guide` adalah sumber kebenaran kualitas (bukan salinan di skill): skill hanya memuat alur dan memerintahkan Claude Code memanggilnya, sehingga panduan selalu mengikuti versi aplikasi.
- `SKILL.md` (dibundel di `resources/claude-code/SKILL.md`, berisi nomor versi di header) memuat alur: ① tanya/ringkas brief; ② usulkan 3 konsep dan minta pilihan; ③ `gerak_guide` + `gerak_create_project`; ④ per adegan: cari pustaka, impor SVG bila perlu, `gerak_write_scene`, `gerak_preview_frames`, nilai sendiri (komposisi, kedalaman, keterbacaan, gerak) dan `gerak_edit_scene` bila kurang; ⑤ `gerak_render`; ⑥ beri tahu lokasi MP4 dan bahwa proyek bisa dibuka di Gerak Studio. Aturan tegas: jangan menulis ke luar alat, jangan menjanjikan suara.

### 5.4 Pemasangan (Pengaturan → bagian "Claude Code")
- Menampilkan status: skill terpasang/versinya, jalur biner, dan perintah pemasangan MCP.
- **Pasang skill**: dialog konfirmasi menyebut jalur tujuan (`~/.claude/skills/gerak/SKILL.md`); menulis berkas hanya setelah pengguna setuju; bila sudah ada dengan isi berbeda → tawarkan "Perbarui".
- **Perintah MCP**: aplikasi hanya *menampilkan* `claude mcp add --scope user gerak -- "<jalur biner>" --mcp` (`--scope user` karena skill berlaku di mana saja; tanpa itu server hanya terdaftar untuk satu folder) dengan tombol Salin (kutip jalur dengan benar per OS). Aplikasi **tidak** menjalankan `claude` dan tidak menyentuh `~/.claude.json`.
- Kanal IPC baru: `claudeCode:status`, `claudeCode:installSkill` (Zod; jalur tujuan ditentukan main, bukan renderer).

### 5.5 Aturan paket (keputusan pemilik: sama dengan aplikasi)
- `gerak_render` memanggil `RenderService.start` yang sama dengan aplikasi; semua gerbang di sana berlaku apa adanya (`entitlements`, `codeRunnable`, `PRO_REQUIRED`, dan nanti batas 720p + watermark tier Gratis serta fitur Pro dari T-172). **Tidak ada kode gerbang terpisah untuk MCP.**
- Sampai T-172 ada, perilaku mengikuti aplikasi saat ini (build terpaket tanpa lisensi dianggap Gratis; elemen `code` terkunci).

### 5.6 Keamanan
- Server stdio lokal; tidak membuka port, tidak ada jaringan keluar.
- Alat menerima **isi**, bukan jalur: SVG sebagai string, proyek lewat `projectId` yang divalidasi terhadap indeks. Keluaran render hanya ke `renders/` folder proyek; jalur hasil dikembalikan, tidak ada alat yang menerima jalur tulis.
- Batas masukan: JSON adegan ≤ 200 KB, SVG ≤ batas `assetService` (8 KB markup / batas impor yang ada), `patch` ≤ 200 operasi, gambar pratinjau ≤ 4 frame × lebar 720.
- Isi dari Claude Code diperlakukan sebagai tidak tepercaya (bisa dipengaruhi konten web): validasi skema + sanitasi SVG + sandbox kode berlaku; tidak ada alat penghapus proyek, pengubah pengaturan, atau pembaca berkas; satu-satunya penghapusan adalah `gerak_delete_scene` (hanya adegan di dalam proyek, snapshot dibuat dulu).
- Penulis skill hanya menulis satu berkas di jalur tetap setelah konfirmasi.

### 5.7 Berbagi dengan Studio
- Proyek MCP muncul di Beranda Studio lewat `project:rescan`; Beranda memanggilnya saat jendela mendapat fokus (perubahan kecil, murah).
- Tabrakan penyimpanan (Studio dan MCP mengedit proyek yang sama): penulisan atomik, `last writer wins`; `projectService.save` sudah membuat snapshot berkala dan MCP membuat satu snapshot (`createSnapshot`) sebelum penulisan pertama per sesi pada proyek yang sudah ada adegannya, sehingga pengguna bisa memulihkan. Tidak ada penguncian di fase ini.

## 6. Pengujian (ringkas, rinci di rencana)
- Unit: tiap alat dengan layanan palsu (validasi masukan, galat ramah-LLM, `request` ditolak, batas ukuran, aturan elemen `code`), pembangun panduan, pembuat perintah pemasangan per OS (kutip jalur), pemasang skill (konfirmasi, tidak menimpa tanpa setuju).
- E2E (Electron nyata, klien MCP resmi lewat stdio): ① `tools/list` lengkap (termasuk `gerak_delete_scene`, `gerak_reorder_scenes`); ② alur penuh `create → write_scene (×2) → preview_frames → render` menghasilkan MP4 valid (ffprobe); ③ **setiap baris stdout adalah JSON-RPC** (tidak ada log nyasar); ④ proses berhenti saat stdin ditutup dan tidak ada proses Electron tersisa; ⑤ berjalan bersamaan dengan Studio yang terbuka (instance GUI hidup); ⑥ tanpa Pro: `gerak_write_scene` berisi elemen `code` mengembalikan galat (tidak ada yang tersimpan) dan render proyek berisi `code` ditolak `PRO_REQUIRED`; dengan `GERAK_DEV_PRO=1`: elemen `code` diterima dan uji asap melaporkan galat runtime; ⑦ SVG berbahaya ditolak; ⑧ pembatalan render; ⑨ ganti adegan lewat `sceneId` (id & posisi tetap), `position`, hapus adegan (snapshot ada, `remaining` benar), dan reorder (id tidak cocok ditolak).
- Tes terukur kualitas: adegan hasil `gerak_write_scene` dari fixture "membeku" keluar dengan ritme yang dikoreografi (0 peringatan `quality-beats`).

## 7. Spike pertama (sebelum fitur)
Buktikan di Electron 45 pada macOS (dan Windows/Linux bila tersedia di CI) bahwa: (a) biner dengan `--mcp` berjalan tanpa jendela dan tanpa ikon Dock; (b) stdio MCP berfungsi stabil (stdout bersih, tanpa buffering macet); (c) melewati kunci instance saat Studio terbuka; (d) jendela render offscreen tetap bekerja tanpa `BrowserWindow` utama (`window-all-closed` tidak mematikan app); (e) waktu start sampai `initialize` terjawab; (f) berhenti bersih saat stdin tertutup. Hasil dicatat permanen. **Spike adalah gerbang keras:** tugas setelahnya baru dikerjakan bila (a)–(f) lolos. Rencana kegagalan, berurutan: (b) stdio gagal di suatu OS → pembungkus tipis (skrip Node kecil di `resources/` yang menjalankan biner dengan pipa dan meneruskan stdio); (c)/(d) bentrok dengan Studio (kunci instance, `userData` bersama) → mode MCP memakai `userData` terpisah (subfolder `mcp/`) dengan folder proyek tetap bersama, karena folder proyek adalah sumber kebenaran (ADR-004) dan indeks bisa dibangun ulang; bila masih gagal → **berhenti dan laporkan ke pemilik** (pendekatan C merusak jaminan "pratinjau = ekspor" dan B butuh keputusan baru, jadi tidak otomatis dijadikan cadangan).

## 8. Diserahkan ke pembangun
- Versi SDK MCP dan cara menyusun alat (`McpServer` tingkat tinggi vs rendah); susunan modul di `apps/desktop/src/main/mcp/`.
- Redaksi persis deskripsi alat dan `SKILL.md` (dengan tetap memegang alur §5.3).
- Penyesuaian batas ukuran §5.6 bila ternyata terlalu ketat/longgar.
- Cara kutip perintah pemasangan di Windows/PowerShell/zsh.
- Format notifikasi progres render.

## 9. Draf ADR (ditambahkan ke `02 §10` saat implementasi)
**ADR-014 — Saluran Claude Code: server MCP stdio dari biner aplikasi.** Konteks: pesaing berbasis Claude Code; kita ingin kualitas setara dengan hasil bisa diedit di Studio. Keputusan: biner aplikasi dengan `--mcp` berjalan tanpa jendela dan melayani alat MCP; Claude Code menulis Scene Spec/SVG/kode, Gerak memvalidasi (pipa yang sama dengan AI dalam aplikasi), menampilkan frame, dan merender lewat `RenderService` yang sama (gerbang paket tidak diduplikasi). Skill dan perintah pemasangan disediakan dari Pengaturan; aplikasi tidak menjalankan `claude` maupun mengubah konfigurasinya. Konsekuensi: (+) satu mesin render/validasi, proyek bisa diedit visual, tanpa API key di mode ini; (−) proses Electron tambahan per sesi, kebutuhan menjaga stdout bersih, risiko tabrakan penyimpanan dengan Studio (dimitigasi snapshot), dan pengguna wajib punya Claude Code.
