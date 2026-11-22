# 05 — Design System "Gerak UI" v2 (Laut Malam)

> Sumber token: `design/tokens.json` (format W3C Design Tokens). Token dikonversi ke CSS variables (`packages/ui/src/tokens.css`) dan preset Tailwind v4 (`@theme`) lewat script `pnpm tokens:build`.
> **Komponen interaktif wajib dibangun di atas React Aria Components** (ADR-006).
> Prototype visual: `design/prototype.html` (buka langsung di browser).

---

## 1. Arah Desain — "Laut Malam"

**Referensi:** suasana UI motionformat.com (langit malam berbintang, kartu "stiker" dengan bayangan tegas, font bulat yang ramah, anotasi tulisan tangan di samping judul, maskot kawaii yang mengintip, ilustrasi benda berwajah). Kita **mengambil rasanya, bukan identitasnya**. Warna, font, maskot, dan bentuk dibuat berbeda:

| Aspek | motionformat.com (referensi) | Gerak Studio (milik kita) |
|-------|------------------------------|---------------------------|
| Latar | Navy malam `#141E42` + glow biru | **Teal laut malam** `#0C2A33` + glow teal `#16404B` di atas |
| Teks & kartu terang | Krem `#FFF3D6` | **Pasir hangat** `#FFF1DE` |
| Aksen utama | Kuning `#FFD45C` (tombol), ungu `#6B4EE6` (kartu unggulan) | **Jingga mangga** `#FF9A52` (tombol), kuning bunga matahari `#FFD166` hanya untuk *highlight marker* |
| Aksen kedua | Mint, coral | **Mint laut** `#6EE7C8` (anotasi), **pink stiker** `#FFA8C3` (tema gelap) (badge) |
| Font | Fredoka · Nunito · Gochi Hand | **Baloo 2** (display) · **Plus Jakarta Sans** (UI) · **Kalam** (anotasi) |
| Maskot | Mi/huruf "e" krem berwajah | **Geri**, bintang jatuh kecil jingga-krem dengan ekor gerak (lambang "gerak"), punya 6 ekspresi |
| Motif | Bintang & sparkle | Bintang + **gelombang laut halus** di tepi bawah layar + kilau air |

**Kenapa gaya ini cocok:** target utama kita kreator konten, guru, dan pemula (persona A & B). UI yang hangat dan playful menurunkan rasa takut "software video itu rumit". Tema gelap laut malam juga membuat preview video menonjol.

**Aturan dosis (agar tetap profesional):**
- Dekorasi (bintang, gelombang, maskot, stiker miring) **hanya** di layar "lobi": Onboarding, Beranda, Pustaka, Galeri Tema, layar kosong, dan sukses ekspor.
- **Studio (editor) tetap tenang:** permukaan polos, tanpa bintang, maskot hanya di status kosong/loading. Font display dipakai untuk judul panel saja.
- Satu *highlight marker* kuning per layar (kata kunci di judul). Satu aksen jingga per area (tombol primer).
- Animasi dekoratif tidak berulang tanpa henti. Bintang statis. Maskot hanya bergerak saat ada event (sapaan, sukses, loading > 2 dtk), dan semuanya mati di reduced-motion.

## 2. Token Warna

Semua pasangan di bawah sudah **dihitung** dengan rumus kontras WCAG 2.x. Sejak T-005 pemeriksaan dijalankan otomatis oleh `pnpm tokens:check` terhadap **semua permukaan** (canvas, surface, raised, overlay) di ketiga tema; dua warna tema gelap (`danger`, `sticker`) dinaikkan terang-nya karena gagal di permukaan overlay.

### 2.1 Laut Malam (gelap, **default**)

| Token | Nilai | Pemakaian | Kontras terendah |
|-------|-------|-----------|------------------|
| `--color-bg-canvas` | `#0C2A33` + gradien radial `#16404B → #0C2A33 → #071A21` | Latar aplikasi | — |
| `--color-bg-surface` | `#12343E` | Panel, sidebar | — |
| `--color-bg-raised` | `#18424D` | Kartu, input | — |
| `--color-bg-overlay` | `#1F5260` | Hover, menu | — |
| `--color-bg-cream` | `#FFF1DE` | Kartu terang (thumbnail, template, tag) | — |
| `--color-border-subtle` | `#24505C` | Garis dekoratif | — |
| `--color-border-strong` | `#7FA3A9` | Batas kontrol | 3.17:1 (overlay) |
| `--color-shadow-hard` | `#061419` | Bayangan stiker (offset 4 px) | — |
| `--color-text-primary` | `#FFF1DE` | Teks utama | 7.76:1 (overlay) |
| `--color-text-secondary` | `#CFE0DD` | Label | 6.31:1 (overlay) |
| `--color-text-muted` | `#ABC6C4` | Metadata | 4.77:1 (overlay) |
| `--color-text-on-cream` | `#0C2A33` | Teks di kartu krem | 13.54:1 |
| `--color-text-muted-on-cream` | `#4F6A70` | Metadata di kartu krem | 5.21:1 |
| `--color-accent` | `#FF9A52` | Tombol primer, playhead, seleksi | 4.11:1 non-teks (overlay) |
| `--color-on-accent` | `#2A1406` | Teks di tombol primer | 8.32:1 |
| `--color-accent-text` | `#FFB37D` | Tautan | 4.93:1 (overlay) |
| `--color-highlight` / `--color-on-highlight` | `#FFD166` / `#0C2A33` | Marker kata kunci | 10.44:1 |
| `--color-annotation` | `#6EE7C8` | Anotasi tulisan tangan | 5.72:1 (overlay) |
| `--color-sticker` | `#FFA8C3` | Badge stiker ("BARU", "GRATIS") | 4.78:1 (overlay) |
| `--color-focus` | `#9BE7FF` | Cincin fokus | 6.27:1 (overlay) |
| `--color-success` / `warning` / `danger` | `#6EE7A0` / `#FFD166` / `#FFA8A0` | Status (selalu + ikon & teks) | ≥ 4.67:1 (overlay) |
| `--color-on-danger` | `#2A0F14` | Teks di tombol bahaya | 7.82:1 |

### 2.2 Pagi (terang)

| Token | Nilai | Kontras terendah |
|-------|-------|------------------|
| `--color-bg-canvas` | `#FFF6EA` | — |
| `--color-bg-surface` / `raised` | `#FFFFFF` (+ border) | — |
| `--color-bg-overlay` | `#FCEBD5` | — |
| `--color-border-strong` | `#648589` | 3.42:1 (overlay) |
| `--color-shadow-hard` | `#0C2A33` | — |
| `--color-text-primary` | `#0C2A33` | 12.89:1 |
| `--color-text-secondary` | `#2F5560` | 6.95:1 |
| `--color-text-muted` | `#4F6F76` | 4.65:1 (overlay) |
| `--color-accent` + `--color-on-accent` | `#FF9A52` + `#0C2A33` | 7.17:1. Tombol selalu memakai border 2 px + bayangan stiker ink, sehingga batasnya ≥ 3:1 |
| `--color-accent-text` | `#A6440F` | 5.20:1 |
| `--color-annotation` | `#0F6E66` | 5.70:1 |
| `--color-focus` | `#0B6E99` | 4.85:1 |
| `--color-success` / `warning` / `danger` | `#13795B` / `#8A5A00` / `#B42318` | ≥ 5.37:1 |

### 2.3 Kontras Tinggi
Sama seperti sebelumnya: hitam/putih, aksen & fokus `#FFD60A`, semua border 2 px putih, tanpa gradien, bintang, atau maskot. Plus dukungan `forced-colors`.

## 3. Tipografi

| Token | Font | Ukuran / LH | Weight | Pemakaian |
|-------|------|-------------|--------|-----------|
| `--text-display` | Baloo 2 | 36 / 40 | 800 | Judul Beranda & onboarding ("Mau bikin video apa hari ini?") |
| `--text-h1` | Baloo 2 | 26 / 32 | 800 | Judul halaman |
| `--text-h2` | Baloo 2 | 20 / 26 | 700 | Judul bagian, dialog |
| `--text-h3` | Baloo 2 | 16 / 22 | 700 | Judul kartu, panel |
| `--text-body` | Plus Jakarta Sans | 14 / 22 | 500 | Teks UI default |
| `--text-body-lg` | Plus Jakarta Sans | 16 / 26 | 500 | Prompt, chat, narasi |
| `--text-label` | Plus Jakarta Sans | 13 / 18 | 600 | Label, tombol |
| `--text-caption` | Plus Jakarta Sans | 12 / 16 | 600 | Metadata, timecode (`tabular-nums`) |
| `--text-annotation` | Kalam | 18 / 20 | 700 | Anotasi di samping judul ("pilih satu aja →"), maks. 1 per bagian, diputar −3°, warna `annotation` |

Semua font OFL dan dibundel lokal. Teks anotasi selalu bersifat tambahan; informasinya tidak boleh hanya ada di anotasi (aksesibilitas).

## 4. Bentuk, Bayangan, Spasi

- **Kartu stiker:** radius `lg` 20 px, border 2 px `border-subtle` (gelap) / `shadow-hard` (terang), bayangan `0 4px 0 shadow-hard`. Hover: naik 2 px, bayangan 6 px. Ditekan: turun 3 px, bayangan 1 px (efek "ditekan").
- **Tombol:** radius `md` 14 px, tinggi 40 (md) / 48 (lg) / 32 (sm), bayangan stiker. Primer = jingga mangga. Sekunder = permukaan raised + border krem 2 px. Tersier = garis putus-putus krem (dashed), dipakai untuk aksi alternatif seperti "Lihat contoh".
- **Chip & badge:** pill (`full`). Badge stiker: border 2 px pink, teks pink kapital, diputar −4°, maks. satu per kartu.
- **Thumbnail galeri:** kartu krem dengan padding 8 px, diputar bergantian ±1,5° (lurus saat hover/fokus; tanpa rotasi bila reduced-motion).
- **Highlight marker:** latar `highlight` di belakang kata kunci, radius 6 px, padding 0 6 px, sedikit miring (−1°).
- **Ilustrasi tile:** ikon menu di layar lobi berupa ilustrasi benda berwajah (tiket, kunci API, palet, roket) dalam kotak 56 px radius 16. Di Studio memakai ikon garis Phosphor biasa.
- **Spasi** tetap basis 4 px (lihat skala di `tokens.json`). Layar lobi memakai ruang lebih lega (jarak antar-bagian 40–48 px).
- **Elevasi:** semua kedalaman memakai bayangan keras (offset tanpa blur). Popover & dialog = bayangan keras + bayangan lembut tipis.
- **Z-index** dan **ukuran target** sama seperti sebelumnya (minimal 24×24, kontrol default 40 px).

### 4.1 Maskot "Geri" (desain final, disetujui pemilik produk)
- **Desain sudah final:** bintang jatuh kecil berbentuk bintang membulat krem `#FFD9A8` dengan bayangan jingga `#FF9A52`, mata oval, pipi pink, dan ekor gerak 3 garis. **Jangan didesain ulang**; pakai aset di `design/assets/geri/`.
- **6 ekspresi (SVG, 120×100):** `hello` (menyapa), `thinking` (AI bekerja), `wow` (sukses), `oops` (error), `sleepy` (layar kosong), `point` (menunjuk tombol). File: `design/assets/geri/geri-<ekspresi>.svg`.
- **Bagian bernama** untuk animasi: `part-tail`, `part-body`, `part-body-shadow`, `part-cheeks`, `part-eyes` / `part-mouth` (pada ekspresi yang memilikinya). Kedip dan gerak mulut dibuat engine dari bagian ini.
- Muncul di: onboarding, layar kosong, loading AI > 2 dtk, dialog sukses ekspor, error. **Tidak pernah** menutupi kontrol, dan selalu `aria-hidden` (pesan tetap dalam teks).
- Maskot juga tersedia sebagai karakter di tema `kawaii-explainer`, sehingga pengguna bisa memakainya di videonya (aset sama, dipindahkan ke pustaka tema saat T-107).

### 4.2 Ilustrasi tile lobi (final)
- Lima tile benda berwajah di `design/assets/tiles/`: `tile-key` (API key), `tile-ticket` (lisensi), `tile-rocket` (Pro), `tile-palette` (tema), `tile-book` (Akademi). Dipakai apa adanya. Tile tambahan di masa depan mengikuti gaya yang sama: kotak 48×48, outline 2 px `#0C2A33`, dua mata titik, mulut senyum, pipi pink.

## 5. Layout Aplikasi

### 5.1 Breakpoint jendela (desktop)
| Nama | Lebar jendela | Perilaku Studio |
|------|---------------|-----------------|
| `compact` | < 1100 px | Chat & Inspector menjadi tab dalam satu panel kanan; layer list menjadi drawer |
| `regular` | 1100–1599 px | Chat (kiri, 320) · Preview · Inspector (kanan, 300) |
| `wide` | ≥ 1600 px | + Layer list permanen di samping Inspector |

Lebar jendela minimum: **960 × 640**. Panel bisa diubah ukurannya (splitter dengan keyboard: fokus lalu ←/→) dan bisa disembunyikan (⌘/Ctrl + `\`).

### 5.2 Anatomi Studio

```
┌──────────────────────────────────────────────────────────────────────────────┐
│ Title bar: ◀ Pustaka · "Kerajaan Sriwijaya" ✎ · Tersimpan ✓   [↶][↷] [Ekspor] │
├────────────┬────────────────────────────────────────────┬────────────────────┤
│ CHAT AI    │                PREVIEW                     │ INSPECTOR          │
│ (riwayat,  │        ┌──────────────┐                    │ [Adegan|Elemen|Gaya]│
│  saran     │        │   9:16 frame │                    │ properti terpilih  │
│  cepat,    │        │              │                    │                    │
│  input)    │        └──────────────┘                    │                    │
│            │  ⏮ ▶ ⏭  00:04.12 / 00:30.00  🔁  100% ▾   │                    │
├────────────┴────────────────────────────────────────────┴────────────────────┤
│ TIMELINE: [Adegan 1][Adegan 2][Adegan 3 ⚠][Adegan 4] [+ Adegan]             │
│           VO   ▁▃▅▇▅▃▁   ▁▃▅▇▅▃▁                                             │
│           Musik ───────────────────────────────                              │
│           Subtitle [Tahukah kamu?][Dulu ada kerajaan...]                     │
└──────────────────────────────────────────────────────────────────────────────┘
```

Landmark: `header` (title bar), `nav` (pustaka/rail), `main` (preview), `aside aria-label="Chat AI"`, `aside aria-label="Inspector"`, `region aria-label="Timeline"`.

## 6. Komponen

Setiap komponen di `packages/ui/src/components/<Name>/` berisi `<Name>.tsx`, `<Name>.test.tsx` (termasuk axe), dan `<Name>.stories.tsx` (Ladle/Storybook). Kolom "Dasar RAC" = komponen React Aria Components yang dipakai.

| Komponen | Dasar RAC | Varian / ukuran | State wajib | Catatan a11y |
|----------|-----------|-----------------|-------------|--------------|
| `Button` | `Button` | primary, secondary, tertiary (dashed), ghost, danger · sm 32 / md 40 / lg 48, gaya stiker (§4) | default, hover, pressed, focus-visible, disabled, loading | Loading: `aria-busy`, label tetap terbaca ("Membuat…") |
| `IconButton` | `Button` | ghost, secondary · 32 | + toggled (`aria-pressed`) | `aria-label` wajib; tooltip menampilkan label + shortcut |
| `ToggleButton` / `ToggleGroup` | `ToggleButton`, `ToggleButtonGroup` | — | selected | Untuk rasio, align teks |
| `TextField` / `TextArea` | `TextField` | md, lg | focus, invalid, disabled, read-only | Label terlihat, error lewat `FieldError` + `aria-describedby` |
| `PromptBox` | `TextField` + toolbar | — | idle, typing, submitting, error | Enter = kirim, Shift+Enter = baris baru; hitung karakter dibacakan secara sopan |
| `Select` / `ComboBox` | `Select`, `ComboBox` | — | open, focus, invalid | Pemilih model, suara, font |
| `Slider` | `Slider` | single, range | drag, focus | Nilai tampil + bisa diketik (pasangan `NumberField`) |
| `NumberField` | `NumberField` | dengan unit (px, dtk, %) | — | ↑/↓ ±1, Shift ±10 |
| `ColorPicker` | `ColorPicker`, `ColorArea`, `ColorSlider`, `ColorSwatchPicker` | swatch token tema + kustom | — | Menampilkan rasio kontras langsung vs latar adegan |
| `Tabs` | `Tabs` | line, segmented | — | ←/→ pindah tab |
| `Dialog` / `AlertDialog` | `Modal`, `Dialog` | sm 400 / md 560 / lg 800 | — | Fokus terkunci, Esc menutup, fokus kembali ke pemicu |
| `Popover`, `Menu` | `Popover`, `Menu` | — | — | Navigasi panah, typeahead |
| `Tooltip` | `Tooltip` | — | — | Muncul saat hover **dan** fokus; delay 500 ms |
| `Toast` | `UNSTABLE_Toast` / live region | info, success, error | — | `role="status"`/`alert`; tidak hilang otomatis bila berisi aksi |
| `ProgressBar` | `ProgressBar`, `Meter` | linear, ring | indeterminate | Label teks ("Merender 42%, sisa ±1 menit") |
| `Card` | — (atau `GridList` item) | sticker (gelap), cream (thumbnail/template), featured | hover (naik), pressed (turun), focus, selected | Seluruh kartu satu target; aksi sekunder di menu |
| `SceneCard` (storyboard) | `GridList` item + drag | draft, generating, ready, error, warning | — | Reorder dengan keyboard (Alt+↑/↓) + `useDragAndDrop` |
| `Timeline` | `GridList` (adegan) + kustom (track) | — | playhead, selection, trim | Lihat §7 |
| `LayerList` | `Tree` | — | selected, hidden, locked | Toggle visibility = `IconButton` dengan `aria-pressed` |
| `ChatMessage` | — | user, assistant, system, applied-change | streaming | Region `aria-live="polite"` hanya untuk pesan final, bukan per token |
| `ChangeChip` | `Button` | — | — | "Diterapkan: Perbesar judul · Batalkan" |
| `EmptyState` | — | dengan maskot Geri | — | Selalu: penyebab + satu aksi; maskot `aria-hidden` |
| `SectionHeader` | — | dengan anotasi Kalam opsional | — | Anotasi bersifat tambahan, bukan satu-satunya informasi |
| `Highlight` | — | — | — | `<mark>` dengan token highlight |
| `StickerBadge` | — | pink, mint | — | Teks tetap terbaca screen reader; rotasi hanya visual |
| `Kbd` | — | — | — | Menampilkan ⌘ di macOS dan Ctrl di Windows/Linux |
| `Splitter` | kustom (`role="separator"` `aria-valuenow`) | — | — | Keyboard ←/→ |
| `ThemePreviewCard` | `GridList` item | — | — | Video preview tema **tidak autoplay** bila reduced motion; play saat hover/fokus |

### 6.1 Contoh API komponen (pola wajib)

```tsx
// packages/ui/src/components/Button/Button.tsx
import { Button as RACButton, type ButtonProps as RACProps } from 'react-aria-components';
import { tv } from 'tailwind-variants';

const button = tv({
  base: 'inline-flex items-center justify-center gap-2 rounded-[--radius-md] font-semibold text-label cursor-pointer ' +
        'border-2 border-[--color-shadow-hard] shadow-[0_4px_0_var(--color-shadow-hard)] data-[pressed]:translate-y-[3px] data-[pressed]:shadow-[0_1px_0_var(--color-shadow-hard)] ' +
        'outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-[--color-focus] data-[focus-visible]:ring-offset-2 ' +
        'data-[focus-visible]:ring-offset-[--color-bg-surface] data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 ' +
        'transition-colors duration-[--motion-fast]',
  variants: {
    variant: {
      primary:   'bg-[--color-accent] text-[--color-on-accent] data-[hovered]:bg-[--color-accent-hover]',
      secondary: 'bg-[--color-bg-raised] text-[--color-text-primary] border border-[--color-border-strong] data-[hovered]:bg-[--color-bg-overlay]',
      ghost:     'text-[--color-text-primary] data-[hovered]:bg-[--color-bg-overlay]',
      danger:    'bg-[--color-danger] text-[--color-on-danger]',
    },
    size: { sm: 'h-8 px-3', md: 'h-10 px-4', lg: 'h-12 px-6 text-body' },
  },
  defaultVariants: { variant: 'secondary', size: 'md' },
});

export interface ButtonProps extends RACProps { variant?: 'primary'|'secondary'|'ghost'|'danger'; size?: 'sm'|'md'|'lg'; isLoading?: boolean; }
export function Button({ variant, size, isLoading, children, ...rest }: ButtonProps) {
  return (
    <RACButton {...rest} isDisabled={rest.isDisabled || isLoading} aria-busy={isLoading || undefined}
      className={button({ variant, size })}>
      {isLoading && <Spinner aria-hidden />}{children}
    </RACButton>
  );
}
```

## 7. Pola Interaksi Kunci

### 7.1 Timeline
- Adegan = `GridList` horizontal; ←/→ pindah adegan, Enter membuka adegan di preview, Delete menghapus (dengan undo toast), Alt+←/→ mengubah urutan.
- **Trim durasi:** seret tepi kanan kartu adegan, atau fokus kartu lalu tekan `[`/`]` (±1 dtk) dan Shift (±0,1 dtk). Alternatif tanpa seret wajib ada (WCAG 2.5.7).
- Playhead: `Slider` ber-`aria-label="Posisi pemutaran"`, `aria-valuetext="4,1 detik dari 30 detik"`.
- Track audio: waveform dekoratif (`aria-hidden`) + label teks dan tombol mute/solo.

### 7.2 Edit di preview
- Klik elemen di preview → terpilih (outline aksen 2 px + handle). Tab di dalam preview (saat fokus di kanvas) berpindah antar elemen sesuai z-order. Panah menggeser 1 unit, Shift+panah 10 unit.
- Seleksi tersinkron dengan LayerList dan Inspector.
- Double-click teks → edit inline (contenteditable yang dibatasi teks polos).

### 7.3 Chat AI
- Saran cepat (chip) kontekstual: tanpa seleksi → "Percepat tempo", "Ganti warna latar", "Tambah subtitle". Dengan elemen terpilih → "Perbesar", "Animasi lebih memantul", "Ganti ikon".
- Setiap perubahan AI muncul sebagai `ChangeChip` di bawah balasan, dengan tombol **Batalkan** (satu klik = undo tepat perubahan itu) dan **Lihat** (lompat ke adegan/elemen).
- Saat AI bekerja: tombol kirim berubah menjadi **Hentikan**, preview tetap bisa dipakai.

### 7.4 Status & feedback
- Autosave: label "Tersimpan" / "Menyimpan…" di title bar (`role="status"`).
- Job panjang (generate, TTS, render): panel progres non-modal dengan tahap bernama ("Menulis naskah → Membuat suara 3/6 → Menganimasikan adegan 2/6"), bisa dibatalkan.
- Error selalu: apa yang terjadi + apa yang bisa dilakukan + tombol aksi ("API key ditolak. Periksa key di Pengaturan. [Buka Pengaturan]").

## 8. Gerak UI (bukan gerak video)

| Token | Nilai | Pemakaian |
|-------|-------|-----------|
| `--motion-fast` | 120ms | Hover, warna |
| `--motion-base` | 180ms | Popover, toggle |
| `--motion-slow` | 240ms | Dialog, panel |
| `--ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default |
| `--ease-exit` | `cubic-bezier(0.3, 0, 1, 1)` | Keluar |

Di bawah `prefers-reduced-motion: reduce` (atau setting aplikasi "Kurangi gerak: Aktif"): semua transisi UI menjadi ≤ 1 ms kecuali perubahan opasitas, preview tema tidak autoplay, dan Studio menampilkan banner "Pratinjau tidak diputar otomatis" dengan tombol Putar.

## 9. Konten & Copy (UX writing)

- Bahasa default **Indonesia**, sapaan "kamu", kalimat aktif, singkat. Hindari jargon teknis ("render" → tetap dipakai karena umum, tetapi tooltip menjelaskan "membuat file video").
- Tombol = kata kerja + objek: "Buat storyboard", "Ekspor video", "Simpan key". Jangan "OK"/"Submit".
- Placeholder bukan label. Contoh placeholder prompt: *"Contoh: Video 30 detik tentang siklus air untuk anak SD, gaya kartun ceria."*
- Angka & waktu memakai format lokal (`Intl.NumberFormat`, `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`): "2 menit lalu", "1.080 × 1.920".
- Kunci i18n berbentuk `area.komponen.makna` (mis. `studio.chat.stop`). Tidak ada string hardcode di JSX (ESLint `i18next/no-literal-string`).

## 10. Ikon

- Studio & kontrol: `@phosphor-icons/react`, weight `bold` (lebih cocok dengan font bulat), ukuran 16 / 20 / 24.
- Layar lobi (Beranda, onboarding, pengaturan utama): **ilustrasi tile** benda berwajah (§4.2, aset final di `design/assets/tiles/`).
- Ikon dekoratif: `aria-hidden="true"`. Ikon bermakna tanpa teks: wajib `aria-label` pada kontrol induk.
- Ikon status selalu dipasangkan dengan teks: ✓ Siap, ⚠ 2 peringatan, ✕ Gagal.
- Ikon AI: tidak memakai sparkle. Aksi AI memakai ikon sesuai aksinya (pensil untuk ubah, film untuk buat video, gelombang untuk suara).
