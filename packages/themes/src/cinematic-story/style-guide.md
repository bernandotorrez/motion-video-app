# Style Guide — Cinematic Story (`cinematic-story`)

Panduan menggambar aset & adegan untuk tema **Cerita Sinematik** (sejarah, epik, dokumenter naratif).

## 1. Garis & Siluet
- Garis luar halus 2–3 unit (`var(--p-outline, #09101C)`) atau siluet tegas tanpa garis tebal berlebihan; gunakan `stroke-linecap="round"` dan `stroke-linejoin="round"`.
- Prop utama memiliki siluet dramatis yang terbaca jelas dalam ukuran thumbnail 360 px.

## 2. Warna & 3-Nada Pencahayaan
- Selalu gunakan token CSS tema: `var(--p-primary)` (emas/subjek utama), `var(--p-accent)` (sorotan hangat), `var(--p-accent2)` (bayangan bulan/baja), `var(--p-surface)` (bidang tengah), `var(--p-bg2)` (lapisan jauh), `var(--p-ink)` (aksen terang/perak).
- Terapkan minimal 3 tingkat nilai pada tiap objek:
  1. Bidang dasar (`fill="var(--p-primary)"` atau `var(--p-surface)`).
  2. Bayangan terarah 20–30% lebih gelap (`fill="var(--p-outline)" opacity="0.28"`).
  3. Rim light / highlight tipis di sisi cahaya (`stroke="var(--p-ink)" stroke-opacity="0.55"`).

## 3. Struktur Part (`part-*`) & Pivot
- Setiap elemen bergerak wajib dibungkus `<g id="part-nama" data-pivot="x,y">`:
  - Layar kapal / bendera: pivot di tiang (`0.1,0.5` atau `0.5,0.9`) → `sway` / `flap`.
  - Api / lentera / obor: pivot di pangkal sumbu (`0.5,0.9`) → `flicker`.
  - Lambung kapal / ombak: pivot tengah bawah (`0.5,0.75`) → `bob`.
  - Kompas / roda kemudi: pivot tepat pusat (`0.5,0.5`) → `spin`.
- Scene kit berlapis wajib punya minimal 3 grup terpisah (`part-sky`, `part-far`, `part-mid`, `part-near`) agar parallax kedalaman bekerja.
