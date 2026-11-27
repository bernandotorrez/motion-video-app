# 10 — Standar Kualitas Visual & Motion ("Quality Bar")

> **Masalah yang dicegah:** video AI yang hanya berisi ikon datar + teks + fade-in akan terlihat murahan dan generik. Target Gerak Studio adalah kualitas setara contoh-contoh di motionformat.com: ilustrasi berlapis yang sinematik, bertekstur, berpencahayaan, dengan gerak yang hidup.
> Dokumen ini **mengikat** untuk engine (`packages/engine`), theme pack (`packages/themes`), dan pipeline AI (`packages/ai`). Setiap tema dan setiap adegan contoh harus lolos checklist di §9.

---

## 1. Analisis Referensi (motionformat.com, 21 Nov 2026)

Contoh yang diamati: Shorts sejarah/misteri (Sriwijaya, Pompeii, Danau Toba, Mary Celeste, perjalanan 1.000 km) dan explainer sains (Bulan, Matahari, Everest, ayam & dinosaurus). Ciri yang konsisten:

| Ciri | Yang terlihat | Implikasi untuk Gerak Studio |
|------|---------------|------------------------------|
| **Ilustrasi utuh, bukan ikon** | Kapal layar dengan detail papan & tali, kuil berpilar, gunung berapi, pohon pinus, peta | Butuh **pustaka prop & scene kit ilustratif** + **AI Illustrator** yang menggambar SVG detail (§5) |
| **Kedalaman berlapis** | Langit → gunung jauh (pucat) → gunung dekat → air → objek depan | Setiap adegan dibangun dari **layer berkedalaman** (`depth`) dengan parallax kamera (§3) |
| **Tekstur & finishing** | Grain film, tekstur kertas/perkamen, retakan, debu, vignette | **Look pipeline** pasca-proses (§6) yang menyala secara default |
| **Pencahayaan & atmosfer** | Langit senja bergradasi, glow bulan, kabut, sinar, abu vulkanik melayang | Preset **lighting & atmosphere** + partikel ambient (§4) |
| **Palet sinematik terbatas** | Navy + emas, terakota + krem, ungu senja + jingga | Palet tema berbasis **2 warna dominan + 1 aksen**, dengan color grading |
| **Tipografi berkarakter** | Serif display besar, judul emas metalik dengan glow, campuran serif + script, kata kunci diperbesar ("HILANG", "GUNUNG") | **Text treatment** preset (§7) + penekanan kata kunci otomatis |
| **Ornamen & bingkai** | Bingkai art-deco tipis, mahkota, cap lilin, label perkamen | Library ornamen per tema, animasi *draw-on* |
| **Karakter lucu dari benda** | Bulan & matahari berwajah (mata, pipi merah, kacamata) | **Face rig** yang bisa ditempel ke prop apa pun (§5.3) |
| **Info yang dipentaskan** | Angka besar ("150 JUTA km", "10.210 m"), kalender, label tag | Recipe `big-number`, `callout`, `map-journey`, `calendar` (§2) |
| **Format** | 9:16 Shorts dominan, 16:9 explainer | Komposisi per rasio, bukan sekadar di-scale |

> Kita meniru **kualitasnya**, bukan asetnya. Semua aset Gerak Studio dibuat sendiri, dihasilkan AI, atau berlisensi bebas.

## 2. Shot Recipes (Komposisi Bawaan)

AI **tidak menyusun adegan dari kanvas kosong**. Ia memilih *recipe*, mengisi slot, lalu menambah/menyesuaikan elemen. Recipe menjamin baseline yang indah: layering, ruang negatif, posisi teks, gerak ambient, dan kamera sudah dirancang oleh desainer.

| Recipe | Slot | Kamera default | Cocok untuk |
|--------|------|----------------|-------------|
| `hero-landscape-title` | sky, farLayer, midLayer, hero prop, title, subtitle, ornament | push-in lambat 4–6% | Pembuka, hook |
| `object-spotlight` | backdrop, hero prop (besar, tengah), 1–3 callout, title | orbit 2.5D / tilt halus | Memperkenalkan benda |
| `big-number` | angka (count-up), unit, konteks, ilustrasi pendukung | zoom kecil saat angka mendarat | Fakta angka |
| `map-journey` | peta (perkamen/flat), rute (draw-on), penanda, kendaraan bergerak di jalur | pan mengikuti kendaraan | Perjalanan, jalur dagang |
| `versus-compare` | kiri vs kanan, label, pembanding skala | statis + reveal bergantian | Perbandingan |
| `timeline-strip` | 3–6 titik waktu, ikon/ilustrasi, tahun | pan horizontal | Sejarah, proses |
| `character-explain` | maskot/benda berwajah, gelembung bicara, prop | close-up ↔ medium | Explainer anak/sains |
| `inscription-reveal` | tekstur batu/kertas, teks terukir/tertulis (draw-on), cahaya menyapu | push-in | Kutipan, prasasti, dokumen |
| `cutaway-diagram` | objek terpotong (lapisan bumi, gunung, mesin), label lapisan | tilt/dolly | Sains, cara kerja |
| `list-cards` | 2–4 kartu ilustrasi dengan stagger | statis | Daftar poin |
| `quote-kinetic` | kalimat per kata, kata kunci membesar | shake mikro saat beat | Kutipan, hook teks |
| `outro-cta` | visual penutup, CTA, logo | pull-out | Penutup |

Setiap recipe adalah file `packages/themes/src/_recipes/<id>.ts` berisi: daftar slot (dengan tipe & batas), layout per rasio (16:9, 9:16, 1:1, 4:5), *default motion* (urutan masuk, stagger, emphasis), kamera, dan *ambient*. Tema bisa meng-override gaya (bukan struktur).

## 3. Kedalaman & Kamera 2.5D

- Setiap elemen punya `depth` (0 = paling dekat kamera, 1 = horizon). Engine menerapkan parallax otomatis: `offset = cameraMove × (1 − depth)`.
- **Atmospheric perspective otomatis:** layer dengan `depth > 0.5` diberi campuran warna ke `atmosphere.color` (kabut/langit) sebesar `depth × atmosphere.strength`, plus sedikit blur (`depthOfField`).
- **Kamera tidak pernah benar-benar diam.** Default setiap adegan: drift 1–3% (push-in, pull-out, atau pan) agar terasa hidup. Pengecualian: recipe yang memang statis, atau saat reduced-motion preview (render tetap normal).
- Kurva kamera: `easeInOutSine` atau `easeInOutCubic`, tanpa `linear`.

## 4. Kehidupan Ambient (Secondary Motion)

Setiap adegan **wajib** punya minimal 2 sumber gerak ambient selain animasi masuk. Semuanya prosedural dan deterministik (berbasis `frame` + `seed`).

| Ambient preset | Contoh |
|----------------|--------|
| `water-shimmer` | Kilau garis horizontal di air, pantulan bulan/matahari bergetar |
| `waves-layered` | 2–4 lapis gelombang dengan fase & kecepatan berbeda |
| `clouds-drift` | Awan bergeser lambat, lapis jauh lebih lambat |
| `particles-*` | `dust`, `embers`, `ash`, `snow`, `fireflies`, `stars-twinkle`, `petals`, `bubbles`, `rain` |
| `sway` | Pohon, layar kapal, bendera, rumput (rotasi kecil dengan pivot dan noise) |
| `bob` | Benda mengapung naik turun + rotasi kecil (kapal, balon) |
| `breathe` / `blink` | Karakter & benda berwajah: napas (scale 1–2%), kedip setiap 2,5–4 dtk (acak ber-seed) |
| `light-flicker` | Lentera, api, lilin |
| `god-rays` | Berkas cahaya berputar/berdenyut sangat pelan |
| `birds` | Kawanan burung V dengan kepakan sayap |

## 5. Ilustrasi

### 5.1 Pustaka Prop & Scene Kit (aset buatan desainer)
- **Prop**: SVG ilustratif dengan **bagian bernama** (`<g id="part-sail-front">`, `part-flag`, `part-eye-l`, …), titik pivot (`data-pivot="0.5,1"`), dan warna yang memakai **variabel palet** (`fill="var(--p-primary)"`) agar bisa diwarnai ulang per tema/brand.
- **Scene kit**: set layer latar (langit, gunung jauh, gunung dekat, air/tanah, foreground) untuk lokasi umum: laut, pelabuhan, gunung, hutan, kota kuno, gurun, luar angkasa, kelas, kota modern, peta perkamen.
- **Target jumlah:**
  - Alpha: 60 prop + 8 scene kit (fokus tema `cinematic-story` & `kawaii-explainer`).
  - 1.0: 250+ prop, 25 scene kit, semua tema.
- **Aturan gaya prop** (per tema, ditulis di `themes/<id>/style-guide.md`): ketebalan garis, penggunaan outline, jumlah shading (base + shadow + highlight), rim light, tekstur, tingkat detail. Contoh `cinematic-story`: tanpa outline hitam, 3 nada (base, bayangan 20% lebih gelap, highlight hangat), rim light emas di sisi sumber cahaya, tekstur grain halus.

### 5.2 AI Illustrator (stage baru)
Bila prop yang dibutuhkan tidak ada di pustaka, pipeline memanggil **Stage ILLUSTRATE**. LLM menggambar SVG mengikuti *style guide* tema (lihat `04-AI-PIPELINE.md §2`, Stage 3a).
- Output: SVG ≤ 40 KB, `viewBox` persegi/potret, hanya path/shape/gradient/clipPath/mask, tanpa teks (teks dirender engine), tanpa gambar eksternal.
- Wajib bagian bernama untuk elemen yang akan bergerak, dan pivot.
- Palet hanya dari variabel tema.
- Divalidasi: sanitasi DOMPurify, parse, ukuran, jumlah node (≤ 1.500), lalu **render thumbnail → cek visual** (Stage CRITIC, §8).
- Prop hasil AI yang bagus bisa disimpan pengguna ke "Pustaka Saya" (dan dipakai ulang tanpa biaya token).

### 5.3 Face Rig (benda berwajah)
Elemen `face` bisa ditempelkan ke prop/karakter apa pun (bulan, matahari, batu, ayam, peta, tiket): mata (bentuk: dot, oval, happy-arc, star), alis, mulut (smile, open, o, talk-cycle), pipi merah, aksesori (kacamata hitam, topi). Ekspresi preset: `happy`, `excited`, `curious`, `surprised`, `wink`, `worried`, `cool`. `talking: true` → mulut mengikuti amplitudo VO. Kedip & napas otomatis.

### 5.4 3D
Untuk tema 3D, kualitas setara: material *toon* atau *soft PBR*, pencahayaan 3 titik, bayangan lembut (contact shadow), fog, dan outline opsional. Geometri low-poly harus terlihat sengaja, bukan default kubus abu-abu.

## 6. Look Pipeline (Finishing)

Post-processing deterministik di engine (WebGL pass di atas komposisi; fallback SVG filter). Setiap tema punya **look default**, dan pengguna bisa mengubah intensitasnya.

| Efek | Parameter | Catatan |
|------|-----------|---------|
| `grain` | amount 0–1, size, animated (seed = frame) | Default menyala di semua tema kecuali `corporate` |
| `paper` / `texture` | jenis (kertas, perkamen, kanvas, beton), opacity | Multiply di atas latar |
| `vignette` | strength, softness, color | Mengarahkan mata ke tengah |
| `colorGrade` | lift/gamma/gain atau LUT kecil (.cube 17³) | Menyatukan palet |
| `bloom` | threshold, intensity | Untuk emas, lampu, neon |
| `lightLeak` / `sunFlare` | posisi, warna, gerak | Hangat, sinematik |
| `dust-scratches` | density | Arsip/sejarah |
| `chromatic` | amount (maks. kecil) | Retro/glitch |
| `depthOfField` | per layer berdasarkan `depth` | Lihat §3 |

Look diterapkan juga di preview (kualitas preview "Hemat" boleh mematikan bloom & DoF).

## 7. Tipografi Video

### 7.1 Text Treatment Preset
| Preset | Deskripsi | Tema |
|--------|-----------|------|
| `gold-metal` | Gradien emas 4 stop, bevel halus, glow hangat, shimmer menyapu sekali | cinematic-story |
| `ink-serif` | Serif tinta di atas perkamen, sedikit bleed | paper-history, cinematic-story |
| `chunky-sticker` | Sans tebal, outline putih tebal, bayangan offset | kids-cartoon, kawaii-explainer |
| `poster-shadow` | Display besar, long shadow 45° | kawaii-explainer, retro |
| `neon-tube` | Garis neon + bloom + flicker halus | retro-neon |
| `clean-bold` | Tanpa efek, kontras tinggi | corporate, kinetic-type |
| `handwritten` | Script/hand, *write-on* | whiteboard, aksen |
| `label-tag` | Teks dalam pita/tag/stiker kertas | callout semua tema |

### 7.2 Aturan Hierarki
- Satu kata kunci per judul dinaikkan 1,6–2,2× dan diberi treatment paling kuat ("Kerajaan yang namanya **HILANG**"). AI menandai dengan `==kata==` di `onScreenText`, dan engine menerapkan `emphasisStyle` tema.
- Pasangan font per tema: display (serif/sans karakter) + pendamping (sans/script). Font OFL yang direkomendasikan:
  - Serif sinematik: *Cinzel*, *Playfair Display*, *DM Serif Display*, *Fraunces*.
  - Ramah anak: *Baloo 2*, *Fredoka*, *Lilita One*.
  - Script: *Caveat*, *Kalam*.
  - Retro: *Bungee*, *Monoton*.
- Judul 9:16: lebar 70–88% kanvas. Baris maks. 3. Leading 0,95–1,05 untuk display.

## 8. Gerak: Prinsip & Angka

| Prinsip | Aturan konkret |
|---------|----------------|
| Tanpa linear | `linear` hanya untuk loop konstan (rotasi bintang, awan) |
| Anticipation | Elemen besar mundur 3–6% selama 4–6 frame sebelum melesat |
| Overshoot & settle | `easeOutBack` (1,2–1,7) atau spring untuk tema playful; `easeOutExpo/Quart` untuk sinematik |
| Follow-through | Bagian bernama (layar, bendera, ekor) tertinggal 3–8 frame dari badan |
| Stagger | 3–6 frame antar item; kata judul 2–4 frame |
| Durasi masuk | Kecil 10–16 frame, sedang 16–24, hero 24–40 (30 fps) |
| Hold | Teks utama diam terbaca ≥ 1,2 dtk sebelum keluar/transisi |
| Ritme (momen) | 3–4 momen tersebar di seluruh adegan; **tidak ada jeda > 2 dtk tanpa kejadian baru** (masuk, penekanan, keluar, keyframe). Pembuka 0–20%, penjelasan 25–65%, payoff 70–95% |
| Gerak berkelanjutan | Ilustrasi/svg/route di lapisan depan terus bergerak setelah masuk (`float`, `sway`, `drift`, `dash-travel`, `partMotion`, atau keyframe) selama ≥ 50% umurnya |
| Arah | Masuk searah alur cerita (perjalanan ke kanan = masuk dari kiri) |
| Transisi | Match-cut bentuk/warna, whip-pan dengan motion blur, wipe ornamen. Crossfade polos dipakai paling sedikit |
| Motion blur | Gerak cepat (> 40 px/frame) diberi blur arah gerak (sub-frame sampling 4–8× saat render) |
| Sinkron audio | Elemen kunci masuk 3–6 frame sebelum kata diucapkan; SFX `whoosh/pop/chime` otomatis pada entrance hero |

## 9. Checklist Kualitas per Adegan ("Thumbnail Test")

Adegan lolos bila **semua** benar:
- [ ] Setiap frame setelah elemen masuk layak dijadikan thumbnail (komposisi seimbang, ada titik fokus).
- [ ] Minimal **3 lapis kedalaman** (latar jauh, tengah, depan/hero).
- [ ] Minimal **2 gerak ambient** + kamera drift.
- [ ] Ada **ilustrasi utama** (prop/scene kit/AI-illustration), bukan hanya ikon.
- [ ] Look tema aktif (grain/tekstur/vignette sesuai tema).
- [ ] Judul memakai treatment tema, dengan satu kata kunci ditonjolkan.
- [ ] Palet ≤ 2 dominan + 1 aksen, kontras teks lolos.
- [ ] Tidak ada elemen yang masuk bersamaan tanpa stagger; tidak ada `linear` pada entrance.
- [ ] Tidak ada jeda > 2 dtk tanpa momen baru; ilustrasi/garis depan tidak membeku setelah masuk.
- [ ] Teks berada di safe area dan tidak menutupi titik fokus ilustrasi.

Linter (`lintSceneQuality()`) memeriksa poin yang bisa diukur (jumlah layer, ambient, kamera, treatment, stagger, easing, `quality-beats`, `quality-hero-motion`). Poin estetis dinilai Stage CRITIC. Ritme dan gerak berkelanjutan juga **diperbaiki otomatis** oleh `choreographScene` (recipe, tahap ANIMATE, auto-fix).

## 10. Stage CRITIC (Evaluasi Visual oleh AI)
- Render 3 frame kunci per adegan (25%, 60%, 95%) ke PNG 540 px.
- Kirim ke model multimodal (Claude/Gemini) dengan rubrik: komposisi, kedalaman, keterbacaan, kesesuaian tema, "terlihat murahan/generik?" (skor 1–5 + alasan).
- Skor rata-rata < 3,5 → minta **patch perbaikan** (maks. 1 putaran) dengan masukan spesifik ("tambah lapisan gunung jauh", "judul terlalu kecil", "hero prop terlalu ke kiri").
- Mode: **Mati** · **Cepat** (hanya adegan pembuka) · **Penuh** (semua adegan). Default **Cepat**. Biaya ditampilkan di estimasi.
- **Skor gerak** (`motionScore`, 1–5) dihitung dari JSON adegan, bukan oleh model (3 frame diam tidak bisa menunjukkan gerak): −1 per detik penuh membeku di atas 2 dtk, −1 per ilustrasi/garis depan yang diam (maks. −2). Dilaporkan terpisah dari rata-rata visual yang menjadi dasar patch/revert.

## 11. Golden Scenes
- Setiap tema memiliki 6–10 **golden scene** buatan desainer (JSON + aset) yang menjadi: contoh few-shot untuk AI, baseline visual regression, dan materi galeri tema.
- Golden scene direview manusia dan wajib lolos §9. Prototype `design/prototype.html` (Studio) memuat demo 6 adegan bergaya `cinematic-story` sebagai acuan awal.
