# Style Guide — Kawaii Explainer (`kawaii-explainer`)

Panduan menggambar aset & adegan untuk tema **Kawaii Penjelas** (edukasi ramah, fakta sains populer, benda berwajah ekspresif).

## 1. Garis & Bentuk Ramah
- Outline seragam membulat (`var(--p-outline, #2A2145)`, ketebalan 4–5 unit pada `viewBox="0 0 200 200"`).
- Sudut lembut dan proporsi gempal (*chibi*) supaya benda mudah ditempeli elemen `face` di tengah (`[0.5, 0.48]`).

## 2. Palet & 3-Nada Pastel Hangat
- Pakai token tema: `var(--p-primary)` (coral hangat), `var(--p-accent)` (madu/kuning hangat), `var(--p-accent2)` (mint lembut), `var(--p-surface)` (putih krem), `var(--p-bg2)` (persik muda), `var(--p-sky)` (langit biru pastel).
- Gunakan highlight bulat/kapsul putih lembut di sisi kiri atas dan bayangan lengkung lembut di sisi kanan bawah.

## 3. Part & Kesiapan Face Rig
- Bagian tengah benda bersih untuk area tempel wajah (`face`), sedangkan bagian pinggir bergerak melalui `<g id="part-..." data-pivot="...">` (telinga, daun, nyala roket, cincin planet, asap cangkir).
