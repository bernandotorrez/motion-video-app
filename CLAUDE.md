# CLAUDE.md — Gerak Studio

Aplikasi desktop Electron (macOS/Windows/Linux) yang mengubah brief teks menjadi video motion graphic MP4 memakai Claude atau Gemini (BYOK). Dokumen lengkap ada di `docs/`. **Baca dokumen yang relevan sebelum menulis kode.**

## Peta Dokumen
| File | Isi | Baca saat |
|------|-----|-----------|
| `docs/01-PRD.md` | Tujuan, persona, user stories, NFR | Memahami *mengapa* sebuah fitur ada |
| `docs/02-ARCHITECTURE.md` | Struktur repo, proses, IPC, data, render, keamanan, ADR | Setiap task kode |
| `docs/03-SCENE-SPEC.md` | Skema JSON video (kontrak AI ↔ engine) | Menyentuh `scene-spec`, `engine`, `ai` |
| `docs/04-AI-PIPELINE.md` | Provider, stage, prompt, tema, TTS | Menyentuh `ai`, `themes`, TTS |
| `docs/05-DESIGN-SYSTEM.md` | Token, komponen, pola interaksi | Setiap task UI |
| `docs/06-UX-FLOWS.md` | Alur, spesifikasi layar, shortcut, microcopy | Setiap task UI |
| `docs/07-ACCESSIBILITY.md` | Pemetaan WCAG 2.2 AA | Setiap task UI |
| `docs/08-TASKS.md` | Daftar task berurutan + AC | **Mulai di sini** untuk memilih pekerjaan |
| `docs/09-TESTING.md` | Strategi test & quality gate | Menulis test |
| `docs/11-PRODUCT-STRATEGY.md` | Pembeda produk, fitur unggulan (Gaya Gerak, multi-format, dubbing, cek fakta, Akademi), harga & lisensi | Mengerjakan fitur unggulan, layar Paket, lisensi |
| `docs/10-VISUAL-QUALITY.md` | Standar kualitas visual & motion (recipe, depth, ambient, look, ilustrasi, CRITIC) | Menyentuh `engine`, `themes`, prompt AI, aset |
| `design/tokens.json`, `design/prototype.html` | Token desain & prototype visual | Task UI |

## Alur Kerja
1. Ambil task pertama yang belum dicentang di `docs/08-TASKS.md` dan dependensinya sudah selesai (kecuali pengguna menunjuk task lain).
2. Ikuti "Cara Mengerjakan Task" dan "Definition of Done" di file tersebut.
3. Jalankan `pnpm verify` sebelum menyatakan selesai. Untuk UI, jalankan `pnpm dev` dan periksa sendiri (visual, keyboard, 3 tema).
4. Centang task dan tulis catatan bila ada keputusan yang menyimpang dari dokumen. Penyimpangan arsitektur → tulis ADR baru di `02-ARCHITECTURE.md §10`.
5. Commit: `feat(T-0xx): ringkasan` (Conventional Commits). Commit/push hanya bila diminta pengguna.

## Perintah
```bash
pnpm install          # pasang dependensi
pnpm dev              # jalankan app (HMR)
pnpm verify           # typecheck + lint + test — wajib hijau
pnpm test:e2e         # build + E2E Electron (AI replay, tanpa key)
pnpm tokens:build     # design/tokens.json → packages/ui/src/{tokens,theme}.css (jangan edit file hasil generate)
pnpm tokens:check     # kontras WCAG semua pasangan warna, 3 tema × 4 permukaan
pnpm i18n:check       # kunci id.json == en.json
pnpm test:visual      # visual regression engine
pnpm build            # build produksi
pnpm dist             # installer untuk OS saat ini
```

## Aturan Wajib (jangan dilanggar)
- **Batas paket** (`02 §3`): `packages/ai` tidak boleh import `electron`; renderer tidak boleh import `packages/ai` atau modul Node; `packages/engine` tidak boleh memakai `Math.random`, `Date.now`, `requestAnimationFrame`, `setTimeout`, atau animasi CSS. Semua visual = fungsi murni dari `frame`.
- **AI menghasilkan Scene Spec JSON tervalidasi Zod**, bukan kode (ADR-002). Setiap output AI melewati `validate → repair → lint/auto-fix`.
- **Kualitas visual adalah fitur inti** (ADR-007, `10-VISUAL-QUALITY.md`). Adegan "ikon + teks + fade" dianggap gagal. Setiap adegan/golden scene/tema harus lolos Thumbnail Test: recipe, ≥ 3 lapis depth, ≥ 2 ambient, kamera drift, ilustrasi utama, look tema, text treatment.
- **API key hanya di main process** (safeStorage). Tidak pernah dikirim ke renderer, tidak pernah ditulis ke log/fixture.
- **IPC** hanya lewat `packages/ipc-contract` dengan skema Zod. Tidak boleh mengekspos `ipcRenderer` mentah.
- **Arah visual UI "Laut Malam"** (`05 §1`): dekorasi (bintang, gelombang, maskot Geri, stiker) hanya di layar lobi; Studio tetap tenang. Jangan meniru identitas motionformat.com (warna navy/kuning, Fredoka, maskot mereka).
- **Link checkout hanya dari `COMMERCE`** (`packages/config/src/commerce.ts`, saat ini link dummy Lynk.id). Jangan menulis URL pembayaran di tempat lain, dan jangan menghapus gerbang `release:check`.
- **Fitur Pro dikunci di main process** (ADR-008), bukan hanya disembunyikan di UI.
- **UI interaktif dibangun dari React Aria Components** lewat `packages/ui`. Dilarang `<div onClick>`. Semua teks lewat i18n (ID + EN). Warna/spasi/radius hanya dari token. Jangan hardcode hex di komponen.
- **Perubahan skema Scene Spec** → naikkan `SPEC_VERSION`, tambah migrasi + fixture + test.
- **Lisensi:** hanya dependensi/aset MIT/Apache/BSD/ISC/OFL/CC0/CC-BY. Catat aset di `THIRD_PARTY_NOTICES.md`. Jangan menambah GSAP atau Remotion (ADR-001).
- **Model AI default:** Claude `claude-sonnet-5-5` (plan/scene/edit) dan `claude-haiku-5-5` (light); Gemini sesuai `packages/ai/src/models.ts` (verifikasi dengan `models.list`). Jangan hardcode ID model di luar `models.ts`.
- **Test AI tanpa biaya:** gunakan `AI_REPLAY=1` dengan fixture. Jangan memanggil API nyata di test otomatis.

## Catatan Lingkungan (jangan diulang-ulang bingung)
- **Versi dikunci sengaja:** TypeScript 6.0.x dan ESLint 9.x (plugin belum mendukung TS 7/ESLint 10), lihat `pnpm-workspace.yaml`. Jangan "upgrade ke terbaru" tanpa memeriksa peer dependency.
- **pnpm 11 punya `minimumReleaseAge`:** paket yang terbit < 1 hari ditolak. Jangan menambah `minimumReleaseAgeExclude`; pakai versi sebelumnya. Bila lockfile/`node_modules/.pnpm/lock.yaml` basi, hapus keduanya lalu `pnpm install`.
- **Skrip pasca-pasang diblokir pnpm** (kecuali `allowBuilds`); binary Electron diunduh oleh `apps/desktop/scripts/ensure-electron.mjs`.
- **Lint i18n punya celah di arrow function** (sudah ditutup `no-restricted-syntax`): tetap tulis teks UI lewat `t()`.
- Main & preload dibuild CJS; paket `@gerak/*` yang dipakai app berada di `devDependencies` agar ikut dibundel.

## Gaya Kode
- TypeScript strict; hindari `any` (pakai `unknown` + Zod). Fungsi kecil dan murni bila memungkinkan.
- Nama file: komponen `PascalCase.tsx`, lainnya `camelCase.ts`. Satu komponen per file.
- Error: lempar/kembalikan `AppError` dengan `code` + kunci i18n `userMessage`.
- Komentar hanya untuk *mengapa*, bukan *apa*.
- Tulis kode & identifier dalam bahasa Inggris. Dokumen & string UI default berbahasa Indonesia.

## Saat Ragu
Pilih opsi yang paling konsisten dengan dokumen, catat keputusan di task, dan lanjutkan. Tanyakan pengguna hanya untuk hal yang benar-benar butuh keputusan mereka (biaya, akun, legal, signing).
