# Style Guide — Kids Cartoon (`kids-cartoon`)

Panduan menggambar prop dan maskot untuk tema **Kartun Anak** (cerah, aman, membulat, penuh semangat).

## 1. Garis & Proporsi Kartun
- Garis luar tebal ramah anak (`var(--p-outline, #1E1B4B)`, `stroke-width="6"` pada `viewBox="0 0 200 200"`).
- Bentuk gempal, sudut tumpul (`stroke-linecap="round"`, `stroke-linejoin="round"`), tanpa ujung runcing.

## 2. Palet Primer Cerah & 3-Nada
- Pakai token palet tema: `var(--p-primary)` (merah ceria), `var(--p-accent)` (kuning matahari), `var(--p-accent2)` (hijau padang), `var(--p-sky)` (langit biru), `var(--p-surface)` (putih bersih).
- Tiap objek punya highlight kapsul putih di sisi atas dan bayangan lembut 20% lebih gelap di bagian bawah.

## 3. Struktur Maskot (`character`)
- Tiga maskot resmi tema: `kids/mascot-bear` (Bara), `kids/mascot-cat` (Mimi), dan `kids/mascot-owl` (Oli).
- Tiap SVG maskot wajib memuat:
  - `<g id="part-body" data-pivot="0.5,0.8">` untuk napas halus.
  - `<g id="part-eyes">` dan `<g id="part-pupils">` untuk kedip & `lookAt`.
  - `<g id="part-mouth-closed">` & `<g id="part-mouth-open">` — mulut terbuka HANYA saat ada amplitudo voiceover (`ctx.voiceLevel > 0.05`).
  - Lima grup pose `<g id="pose-idle">`, `<g id="pose-wave">`, `<g id="pose-point">`, `<g id="pose-celebrate">`, `<g id="pose-think">`.
