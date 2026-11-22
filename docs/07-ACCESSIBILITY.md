# 07 — Aksesibilitas (WCAG 2.2 AA)

> Target: **WCAG 2.2 level AA** untuk seluruh UI aplikasi. Konten video yang dihasilkan juga diberi pengaman (subtitle, anti-kedip, kontras) karena pengguna akan mempublikasikannya.
> Skor Lighthouse/axe saja **tidak** cukup sebagai bukti kepatuhan. Wajib ada uji keyboard manual dan screen reader (§5).

---

## 1. Pemetaan Kriteria → Implementasi

| SC | Kriteria | Implementasi di Gerak Studio |
|----|----------|------------------------------|
| 1.1.1 | Konten non-teks | Ikon bermakna punya label. Thumbnail proyek `alt` = judul proyek. Waveform `aria-hidden` + label track |
| 1.2.2 / 1.2.5 | Teks & deskripsi media | Subtitle otomatis untuk video hasil. Ekspor transkrip `.txt` yang memuat `a11yLabel` elemen (audio description sederhana) |
| 1.3.1 | Info & relasi | Landmark (`header`, `nav`, `main`, `aside`, `region`), heading berurutan, `label` terhubung ke field, `Tree`/`GridList` dengan ARIA dari React Aria |
| 1.3.2 | Urutan bermakna | Urutan DOM = urutan visual: rail → chat → preview → inspector → timeline |
| 1.4.1 | Penggunaan warna | Status selalu ikon + teks. Track timeline berlabel teks |
| 1.4.3 | Kontras teks | Semua token terverifikasi ≥ 4.5:1 (lihat 05 §2) |
| 1.4.4 / 1.4.10 | Resize & reflow | Skala UI 90–150% + zoom Chromium 200%. Layout `compact` di jendela sempit, tanpa teks terpotong |
| 1.4.11 | Kontras non-teks | Border kontrol ≥ 3:1, cincin fokus ≥ 3:1, handle seleksi preview memakai outline ganda (aksen + gelap) agar terlihat di atas video apa pun |
| 1.4.12 | Spasi teks | Tidak ada tinggi tetap pada wadah teks |
| 1.4.13 | Konten hover/fokus | Tooltip bisa ditutup (Esc), bisa di-hover, dan tetap tampil |
| 2.1.1 / 2.1.2 | Keyboard, tanpa jebakan | Semua fitur bisa diakses keyboard, termasuk edit elemen di kanvas (Tab + panah). Dialog fokus-terkunci dengan Esc |
| 2.1.4 | Shortcut karakter | Shortcut huruf tunggal hanya aktif saat fokus di preview/timeline, dan bisa dimatikan |
| 2.2.2 | Jeda, berhenti, sembunyikan | Preview tema tidak autoplay. Video bisa dijeda. Tidak ada animasi UI yang berulang tanpa batas |
| 2.3.1 | Tiga kilatan | Linter Scene Spec membatasi kedip > 3/dtk pada video hasil. UI tidak berkedip |
| 2.4.1 | Lewati blok | Skip link "Lewati ke preview" dan "Lewati ke chat" (tampil saat fokus) |
| 2.4.3 | Urutan fokus | Logis. Membuka dialog → fokus ke elemen pertama. Menutup → kembali ke pemicu |
| 2.4.6 | Heading & label | Label deskriptif ("Durasi adegan (detik)") |
| 2.4.7 / 2.4.11 | Fokus terlihat & tidak tertutup | Cincin 2 px + offset 2 px (`--color-focus`). Panel sticky tidak menutupi elemen fokus (`scroll-padding`) |
| 2.5.3 | Label dalam nama | `aria-label` diawali teks yang terlihat |
| 2.5.7 | Gerakan seret | Semua drag (reorder adegan, trim, geser elemen, splitter) punya alternatif keyboard/tombol |
| 2.5.8 | Ukuran target | Minimal 24×24 px |
| 3.1.1 / 3.1.2 | Bahasa | `<html lang>` mengikuti locale UI. Teks konten dengan bahasa berbeda diberi `lang` |
| 3.2.1 / 3.2.2 | Prediktabel | Memilih opsi tidak memicu generate otomatis. Generate hanya dari tombol |
| 3.3.1 / 3.3.3 | Identifikasi & saran error | Error field berupa teks + saran ("Key Anthropic biasanya diawali `sk-ant-`") |
| 3.3.7 | Entri redundan | Opsi terakhir (tema, suara, rasio) diingat |
| 3.3.8 | Autentikasi aksesibel | Tempel key diizinkan (tidak memblokir paste). Tidak ada CAPTCHA |
| 4.1.2 | Nama, peran, nilai | Komponen React Aria. Dilarang `<div onClick>` (ESLint `jsx-a11y`) |
| 4.1.3 | Pesan status | Live region untuk: autosave, progres job (di-throttle setiap 10%), selesai/gagal, perubahan AI diterapkan |

## 2. Pola Khusus Aplikasi Video

### 2.1 Preview kanvas yang aksesibel
- Kanvas punya `role="application"` hanya di sub-area editing, dengan instruksi `aria-describedby`: "Tab untuk memilih elemen, panah untuk menggeser, Enter untuk mengedit teks, Esc untuk keluar."
- Di luar mode edit, preview adalah `region` dengan label "Pratinjau video, adegan 2 dari 6: Pembuka".
- Saat elemen terpilih, umumkan: "Judul, teks, terpilih. Posisi x 0, y −300."
- Daftar elemen yang sama selalu tersedia di LayerList (alternatif non-visual).

### 2.2 Streaming AI
- Jangan umumkan setiap token. Umumkan "AI sedang menulis…" sekali, lalu pesan final, lalu ringkasan perubahan.
- Tombol Hentikan selalu bisa dijangkau dan diumumkan.

### 2.3 Gerak & reduced motion
- Hormati `prefers-reduced-motion` **dan** setting aplikasi (bisa menimpa sistem).
- Saat aktif: tidak autoplay, transisi UI instan, preview thumbnail statis (frame poster).

### 2.4 Kontras di konten video
- ColorPicker menampilkan rasio kontras langsung terhadap latar adegan dengan label lulus/gagal (teks, bukan hanya warna).
- Linter memberi saran perbaikan sekali klik.

### 2.5 Dekorasi gaya "Laut Malam"
- Maskot, bintang, gelombang, dan ilustrasi tile bersifat dekoratif: `aria-hidden="true"`, tidak bisa difokus, dan tidak pernah menjadi satu-satunya pembawa pesan.
- Anotasi tulisan tangan (Kalam) dan badge stiker miring: isinya juga tersedia di teks biasa terdekat. Teks miring maksimal ±4° dan ukuran ≥ 16 px agar tetap terbaca.
- Highlight marker memakai `<mark>` dengan kontras 10.44:1. Screen reader tidak perlu tahu ada penekanan visual.
- Bayangan "stiker" bukan batas kontrol satu-satunya. Setiap kontrol tetap punya border ≥ 3:1.
- Mode Kontras Tinggi & `forced-colors`: semua dekorasi disembunyikan, rotasi dihapus.

## 3. Konten Video yang Inklusif (fitur produk)
- Subtitle aktif secara default. Preset "Mudah dibaca": ukuran besar, latar kotak semi-solid, maks. 32 karakter per baris.
- Opsi "Kecepatan narasi lambat" untuk audiens anak.
- Ekspor SRT/VTT terpisah.
- Peringatan bila teks di layar tampil < 1,2 dtk atau terlalu kecil untuk rasio target.

## 4. Pengujian Otomatis
- **Unit/komponen:** `vitest-axe` (atau `jest-axe`) untuk setiap komponen `packages/ui`. Gagal bila ada pelanggaran.
- **E2E:** `@axe-core/playwright` di setiap layar utama (Onboarding, Beranda, Storyboard, Studio, Ekspor, Pengaturan) dalam tema terang, gelap, dan HC. Tag `wcag2a`, `wcag2aa`, `wcag21aa`, `wcag22aa`.
- **Keyboard E2E:** skenario "buat video tanpa mouse" (task `T-118`): onboarding → prompt → storyboard → studio (ubah teks elemen) → ekspor, hanya dengan `keyboard.press`.
- **Lint:** `eslint-plugin-jsx-a11y` (strict), `i18next/no-literal-string`.
- **Token:** script `pnpm tokens:check` menghitung ulang semua pasangan kontras di `tokens.json` dan gagal bila < ambang.

## 5. Pengujian Manual (sebelum Beta & 1.0)
| Uji | Alat | Lulus bila |
|-----|------|------------|
| Screen reader macOS | VoiceOver + Electron | Alur utama selesai, semua kontrol diumumkan dengan benar |
| Screen reader Windows | NVDA | Sama |
| Zoom 200% | Ctrl/⌘ + | Tidak ada konten terpotong / scroll dua arah di panel |
| Kontras tinggi Windows | Forced colors | Fokus, seleksi, dan tombol tetap terlihat |
| Hanya keyboard | — | Alur T-118 selesai < 2× waktu dengan mouse |
| Buta warna | Simulasi deuteranopia/protanopia di DevTools | Status & track tetap bisa dibedakan |
