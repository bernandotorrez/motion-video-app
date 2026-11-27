# 11 — Strategi Produk: Pembeda, Fitur Unggulan & Harga

> Tujuan dokumen: menjawab **"kenapa orang mau beli Gerak Studio?"** dan memastikan setiap fitur unggulan punya spesifikasi serta task. Angka harga dan biaya adalah **usulan awal** yang wajib divalidasi (survei harga, uji margin) sebelum peluncuran.

---

## 1. Peta Persaingan

| Alternatif | Cara kerja | Kelemahan bagi target kita |
|------------|-----------|----------------------------|
| **Kursus + Claude Code** (mis. motionformat.com, Rp 249rb sekali bayar) | Belajar lewat video, lalu chat dengan Claude Code + skill di terminal, plus voiceover ElevenLabs | Wajib langganan Claude bulanan + akun ElevenLabs. Harus pakai terminal, instal Node/ffmpeg, dan mengurus file. Tidak ada editor visual, sehingga revisi kecil tetap lewat chat. Hasil bergantung pada kemampuan prompt pengguna |
| **Tool AI video web** (generator teks → video berlangganan) | Template stok + AI, render di cloud | Bayar bulanan/per menit, watermark, hasil generik, sulit diedit detail, butuh internet |
| **Canva / CapCut** | Editor template manual | Animasi terbatas, tidak membuat cerita & animasi otomatis dari brief |
| **After Effects / Blender** | Profesional manual | Mahal, kurva belajar berbulan-bulan |

**Saluran Claude Code (T-181):** pengguna yang sudah berlangganan Claude Code tidak harus memilih. Gerak Studio juga bisa dipakai *dari* Claude Code lewat server MCP + skill (Pengaturan → Claude Code): Claude yang menulis adegan, Gerak yang memvalidasi, menampilkan frame, merender, dan menyimpan proyek yang tetap bisa diedit visual. Kelemahan kursus di atas (terminal, ffmpeg/Node, tanpa editor) hilang, sementara aturan paket sama dengan aplikasi.

**Celah pasar:** kualitas setara hasil "Claude Code + skill" (ilustratif & sinematik), **tetapi** semudah Canva, tanpa langganan wajib, dan bisa diedit visual.

## 2. Positioning

> **"Ngetik ide, jadi video motion yang rapi. Tanpa coding, tanpa langganan wajib."**

Untuk kreator konten edukasi, guru, dan UMKM di Indonesia yang ingin video animasi berkualitas tinggi dengan cepat. Gerak Studio adalah **studio motion graphic AI di desktop** yang menghasilkan video sinematik dari satu kalimat. Hasilnya bisa diatur detail gerakannya tanpa keahlian animasi, dan dibayar sekali.

## 3. Tujuh Pembeda Utama (alasan membeli)

| # | Pembeda | Bukti di produk | Dok/Task |
|---|---------|-----------------|----------|
| 1 | **Hasil bagus secara default** | Shot recipe, ilustrasi ber-part, look sinematik, CRITIC otomatis, golden scene | `10-VISUAL-QUALITY.md`, T-140–T-155 |
| 2 | **Paling mudah dipakai** | Wizard brief, Asisten Hook, storyboard sebelum animasi, edit lewat chat **dan** klik, undo tak terbatas, UI ramah (Laut Malam) | `06`, T-058–T-072, T-160 |
| 3 | **Konfigurasi gerak paling mudah & lengkap** | Panel **Gaya Gerak** 3 tingkat (Vibe → Preset → Detail), sinkron ketukan musik, bandingkan sebelum/sesudah | §4.1, T-161–T-164 |
| 4 | **Satu cerita, semua format** | Ekspor 9:16 + 16:9 + 1:1 + 4:5 sekaligus dengan tata letak ulang otomatis, thumbnail & cover otomatis | §4.2, T-165–T-166 |
| 5 | **Lebih murah** | Bayar sekali (lebih murah dari kursus), tanpa langganan Claude/AI wajib, biaya AI ±Rp 1.000–10.000 per video dengan key sendiri, render lokal tanpa batas, dan **endpoint AI kustom** (OpenRouter, gateway lain, atau model lokal) untuk memilih model sesuai anggaran | §5 |
| 6 | **Konten lebih dipercaya & lebih viral** | Pengecek fakta dengan sumber, Asisten Hook (skor 3 detik pertama), template format viral | §4.4–4.5, T-168–T-169 |
| 7 | **Menjangkau lebih banyak penonton** | Dubbing & subtitle multi-bahasa sekali klik (ID, EN, Jawa, Sunda, Melayu, …), rekam suara sendiri | §4.3, T-167, T-170 |

Bonus yang memperkuat: **Akademi Gerak** (tutorial di dalam aplikasi, gratis), **Brand Kit**, **Mode Seri/Batch**, **Pustaka Saya**, **offline-first** (edit & render tanpa internet).

## 4. Spesifikasi Fitur Unggulan Baru

### 4.1 Panel "Gaya Gerak" (Motion Config) — mudah **dan** lengkap
Tersedia sebagai tab di Inspector (level proyek, adegan, atau elemen terpilih). Tiga tingkat kedalaman:

**Tingkat 1 — Vibe (untuk semua orang):** 6 slider 0–100 dengan label ujung yang jelas.

| Slider | Ujung kiri ↔ kanan | Parameter engine yang dipetakan |
|--------|--------------------|-------------------------------|
| Energi | Tenang ↔ Energik | Pilihan easing (sine/quart → back/elastic), amplitudo overshoot, intensitas emphasis |
| Kesan | Lucu ↔ Sinematik | Bobot preset (bounce/pop vs fade/slide/mask), text treatment, transisi |
| Tempo | Lambat ↔ Cepat | Faktor durasi entrance (1,4× ↔ 0,6×), stagger, hold minimum |
| Kamera | Diam ↔ Dinamis | Amplitudo drift/push-in, parallax, frekuensi whip-pan |
| Kepadatan | Minimal ↔ Ramai | Jumlah ambient & partikel, elemen dekoratif yang boleh ditambah AI |
| Tekstur | Bersih ↔ Vintage | Grain, tekstur kertas, vignette, dust, color grade |

Pemetaan didefinisikan di `packages/engine/src/motionStyle/map.ts` sebagai **fungsi murni** `vibe → MotionStyleParams`. Nilai vibe disimpan di Scene Spec (`settings.motionStyle` atau override per adegan/elemen), sehingga render tetap deterministik.

**Tingkat 2 — Preset Gerak:** `Halus elegan`, `Memantul ceria`, `Snappy Shorts`, `Dokumenter`, `Kinetik cepat`, `Retro`, plus **Simpan preset saya** (bisa diekspor/impor sebagai file). Preset = kombinasi vibe + override detail.

**Tingkat 3 — Detail (power user):**
- Per elemen: animasi masuk/keluar/penekanan, durasi, delay, easing dengan **editor kurva bezier** (drag handle + input angka + preset), follow-through untuk part, motion path (gambar jalur di kanvas).
- Timeline keyframe per properti (posisi, skala, rotasi, opasitas, warna) dengan salin/tempel keyframe.
- Global: gaya transisi, gaya subtitle, kecepatan narasi, padding adegan.

**Fitur pendukung:**
- **Sinkron ketukan musik:** deteksi BPM & beat dari musik latar (analisis onset Web Audio di main/utility process, hasil disimpan di proyek). Opsi: potong adegan di beat, emphasis di beat, partikel berdenyut di beat.
- **Bandingkan sebelum/sesudah:** tahan tombol atau toggle untuk melihat versi sebelum perubahan gaya.
- **Terapkan ke…:** elemen ini / semua elemen sejenis / adegan ini / seluruh video.
- AI chat memahami vibe: "buat lebih santai" → menurunkan Energi & Tempo, bukan menulis ulang adegan.

### 4.2 Satu Cerita, Semua Format
- Satu proyek bisa diekspor ke beberapa rasio sekaligus. Engine memakai layout recipe per rasio (`10 §2`) sehingga komposisi disusun ulang, bukan di-crop.
- Per rasio bisa ada override kecil (mis. judul lebih kecil di 16:9). UI: toggle rasio di atas preview ("Lihat sebagai 16:9").
- **Thumbnail & cover otomatis:** pilih frame terbaik (skor dari CRITIC) + judul dengan text treatment tema → PNG 1280×720 (YouTube) dan 1080×1920 (cover Shorts/Reels). Bisa diedit di Studio sebagai "adegan diam".

### 4.3 Dubbing & Subtitle Multi-bahasa
- "Terjemahkan & dubbing": LLM menerjemahkan narasi + teks di layar (dengan glosarium istilah dari Brand Kit), TTS membuat suara baru, durasi adegan menyesuaikan otomatis, subtitle dibuat ulang.
- Bahasa awal: Indonesia, Inggris, Jawa, Sunda, Melayu (bahasa daerah bergantung pada ketersediaan suara TTS; bila suara tidak tersedia, hanya subtitle).
- Proyek menyimpan "varian bahasa" dan bisa diekspor per bahasa.

### 4.4 Asisten Hook & Template Format Viral
- Saat menulis brief: chip format (`Mitos vs fakta`, `Top 5`, `Kenapa…?`, `Sejarah 60 detik`, `Fakta unik`, `Sebelum & sesudah`, `Tutorial 3 langkah`) yang mengisi struktur storyboard.
- Di storyboard: **skor hook** adegan 1 (1–5) dengan alasan dan 3 alternatif hook yang bisa dipilih (model `light`).

### 4.5 Pengecek Fakta
- Opsi "Cek fakta" pada tahap PLAN. Claude memakai server tool **web search** (`web_search_20260209`, tersedia di Sonnet/Opus 5.5), Gemini memakai *Grounding with Google Search*.
- Setiap klaim faktual di narasi diberi status: ✓ didukung sumber (dengan tautan), ⚠ perlu dicek, ✕ bertentangan. Sumber disimpan di proyek dan bisa diekspor sebagai deskripsi video.
- Tidak menggantikan tanggung jawab pengguna. UI menyatakan "periksa ulang sebelum publikasi".

### 4.6 Rekam Suara Sendiri
- Rekam narasi per adegan di aplikasi (mikrofon, dengan meter level, ulang per adegan), atau impor file audio.
- Timestamp kata didapat lewat transkripsi (Gemini audio atau model transkripsi lokal opsional), lalu dipakai untuk subtitle dan sinkron animasi. Tanpa biaya TTS.

### 4.7 Mode Seri & Batch
- **Series Kit:** simpan tema + Brand Kit + Gaya Gerak + intro/outro + struktur storyboard sebagai "seri". Video baru dalam seri cukup diberi topik.
- **Batch:** tempel daftar topik / impor CSV → antrean generate + render. Pengguna meninjau storyboard per item atau memilih "setujui semua".

### 4.8 Akademi Gerak (tutorial di dalam aplikasi)
- 12 pelajaran interaktif 3–5 menit (contoh: "Bikin Shorts pertama", "Rahasia hook 3 detik", "Mengatur Gaya Gerak", "Brand Kit untuk UMKM"). Setiap pelajaran membuka proyek contoh dan memandu dengan *coach marks* yang bisa dilewati.
- Gratis untuk semua pengguna. Ini sekaligus pembeda langsung terhadap model "beli kursus".

### 4.9 Kredit AI tanpa API Key (fase 2, opsional)
- Untuk pengguna yang tidak mau mengurus API key: beli paket kredit di aplikasi, lalu permintaan AI lewat **proxy Gerak** (backend milik kita).
- Butuh backend, kontrol penyalahgunaan, dan perhitungan margin. **Tidak** termasuk 1.0. Diputuskan setelah data biaya nyata dari eval (T-084) dan telemetri opt-in.

## 5. Strategi Harga (usulan)

### 5.1 Biaya AI per video (BYOK, perkiraan)
Asumsi video 30 detik, 6 adegan: PLAN (±3K input / ±4,5K output), ANIMATE 6× (system ±12K ter-cache + ±1,5K input + ±5K output), ILLUSTRATE 2 prop (±6K output masing-masing), CRITIC mode Cepat, 4 edit chat. Harga Anthropic per 1 juta token (cache November 2026): Sonnet 5.5 $2 / $10 (cache read $0,10), Haiku 5.5 $0,10 / $0,50, Opus 5.5 $4 / $20 (cache read $0,20). Kurs asumsi Rp 16.500/USD.

| Mode kualitas | Model | Perkiraan biaya AI / video 30 dtk |
|---------------|-------|----------------------------------|
| **Hemat** | Haiku 5.5 untuk semua tahap | ±US$0,03–0,06 → **±Rp 500–1.000** |
| **Seimbang** (default) | Sonnet 5.5 (plan/scene/edit/illustrate), Haiku 5.5 (light) | ±US$0,4–0,7 → **±Rp 7.000–12.000** |
| **Maksimal** | Opus 5.5 untuk scene/illustrate/critic, Sonnet 5.5 untuk sisanya | ±US$0,9–1,4 → **±Rp 15.000–23.000** |

- Biaya TTS (ElevenLabs/Gemini) mengikuti paket pengguna di provider tersebut. Opsi "Rekam suara sendiri" = Rp 0.
- Angka ini wajib diganti dengan hasil terukur dari `pnpm eval:ai` (T-084), lalu ditampilkan di aplikasi sebagai **estimasi sebelum generate**.
- Tabel harga provider bisa berubah, sehingga `packages/ai/src/pricing.ts` memuat tanggal pembaruan.

### 5.2 Paket Lisensi

| Paket | Harga (usulan) | Isi |
|-------|----------------|-----|
| **Gratis** | Rp 0 | Semua fitur editor, 3 tema (cinematic-story, kawaii-explainer, kids-cartoon), ekspor 720p dengan watermark kecil, BYOK, Akademi Gerak |
| **Pro Seumur Hidup** | **Rp 149.000** (harga tetap, ditetapkan pemilik produk) | Semua tema & fitur, ekspor 1080p–4K tanpa watermark, multi-format, dubbing, Mode Seri/Batch, elemen kode animasi (AI menulis visual mekanisme), update 12 bulan, 2 perangkat. Setelah 12 bulan aplikasi tetap jalan; update lanjutan opsional Rp 99.000/tahun |
| **Sekolah & Tim** | Rp 799.000 / 5 perangkat | Pro + lisensi terkelola + materi Akademi untuk kelas. Diskon guru/sekolah 50% dengan verifikasi |
| *(Fase 2)* **Kredit AI** | mis. Rp 49.000 ≈ 25 video Seimbang | Tanpa API key, lewat proxy Gerak |

**Logika harga:**
- **Pro lebih murah dari kursus pembanding** (Rp 149rb vs Rp 249rb, harga pembanding per 21 Nov 2026). Pembeli juga tidak wajib berlangganan Claude bulanan, karena biaya AI dibayar per pemakaian lewat API key.
- Tier Gratis yang benar-benar berguna menjadi mesin akuisisi. Watermark kecil di 720p mendorong upgrade tanpa mengganggu uji coba.
- **Pembayaran tahap awal lewat Lynk.id** (link checkout masih **dummy**, diganti saat produk siap dijual). Metode bayar mengikuti yang didukung Lynk.id. Hasil pencarian 21 Nov 2026 menyebut e-wallet, virtual account, dan kartu kredit Indonesia; **dukungan QRIS belum terkonfirmasi**, jadi jangan dijanjikan di materi pemasaran sebelum dicek ke Lynk.id. Aplikasi tidak memproses data kartu; semua pembayaran terjadi di halaman Lynk.id.

### 5.3 Lisensi & Aktivasi (ringkas, detail di `02 ADR-008`)
Dibuat **bertahap** supaya bisa mulai menjual tanpa membangun backend lebih dulu:

| Tahap | Cara kerja | Batasan |
|-------|-----------|---------|
| **0 · Sekarang** | Tombol **Beli** membuka link checkout **dummy** Lynk.id. Ada penanda `checkoutUrlIsPlaceholder` yang memblokir rilis sampai link asli dipasang | Belum bisa menjual |
| **A · Peluncuran awal (tanpa server)** | Pembeli bayar di Lynk.id → pemilik menerbitkan **kunci lisensi** dengan CLI offline (token bertanda tangan Ed25519) → kunci dikirim ke pembeli (email/pesan Lynk.id/WhatsApp) → tempel di aplikasi, diverifikasi offline. Kunci yang bermasalah dicabut lewat **daftar cabut** (satu file JSON bertanda tangan di hosting statis) yang diunduh aplikasi saat online | Penerbitan manual, jadi cocok untuk puluhan sampai ratusan pesanan. Batas perangkat belum bisa ditegakkan (kunci bisa dibagikan); risikonya diterima sementara |
| **B · Otomatis** | Webhook order Lynk.id → server lisensi menerbitkan kunci + email, aktivasi terikat perangkat (2 perangkat), validasi ulang 30 hari dengan masa tenggang 14 hari | **Hanya bila Lynk.id terverifikasi** mengirim payload order lunas, email pembeli, dan cara memeriksa keaslian webhook (§5.4) |
| **C · Ganti gateway** | Adapter pembayaran lain (mis. Mayar, Midtrans, Xendit) bila butuh otomasi penuh atau QRIS | Perlu akun merchant dan review biaya |

- Pindah perangkat (Tahap B): nonaktifkan dari aplikasi atau portal web. Di Tahap A: minta ke pemilik, kunci lama dicabut dan diterbitkan ulang.
- Fitur Pro tetap dikunci di main process pada semua tahap.

### 5.4 Yang harus dicek ke Lynk.id sebelum Tahap A/B
1. Apakah **QRIS** tersedia, dan metode apa saja yang tampil ke pembeli?
2. Berapa **biaya** per transaksi dan jadwal pencairan dana?
3. Apakah syarat layanan mengizinkan penjualan **lisensi perangkat lunak** (bukan hanya file/kelas)?
4. Bisakah pembeli menerima **pesan/email otomatis** setelah bayar (untuk mengirim kunci), atau pengiriman harus manual?
5. **Webhook** (Settings → Integrations → Webhook): apa isi payload (status lunas, produk, email pembeli, ID order), apakah ada tanda tangan/rahasia untuk memverifikasi, dan apakah ada pengulangan bila gagal?
6. Apakah ada pengaturan **garansi/refund** yang bisa diberi tahu ke pembeli?

Sumber riset awal: [panduan menjual produk digital di Lynk.ID](https://www.metrotvnews.com/read/NleC9GzX-tanpa-ribet-begini-cara-mudah-jual-produk-digital-di-lynkid) dan [dokumentasi integrasi webhook Lynk.id oleh pihak ketiga](https://docs.balesotomatis.id/integrations/lynk.id-integration/tutorial-integrasi-waba-dengan-follow-up-lynk.id-via-webhook). Keduanya bukan dokumentasi resmi Lynk.id, jadi isi di atas harus dikonfirmasi langsung.

## 6. Go-to-Market (ringkas)
1. **Konten sebagai iklan:** akun TikTok/Shorts/IG yang setiap videonya dibuat dengan Gerak Studio, dengan watermark kecil "dibuat dengan Gerak" di video gratis.
2. **Program kreator & guru:** lisensi Pro gratis untuk 50 kreator edukasi dan guru penggerak sebagai testimoni nyata (bukan testimoni rekaan).
3. **Harga tetap Rp 149rb, tanpa kode diskon palsu atau harga coret** + garansi uang kembali 7 hari. Ajakan membeli bertumpu pada nilai (sekali bayar, tanpa langganan, hasil bagus), bukan urgensi buatan.
4. **Saluran Claude Code sebagai corong ke Pro:** pengguna Claude Code (penonton kursus sejenis) dapat mencoba lewat paket Gratis, lalu elemen `code` (visual "mekanisme" buatan kode) dan batas Pro lainnya menjadi alasan naik paket. Konten pemasarannya: demo satu prompt di Claude Code → video jadi → dibuka dan disunting di Gerak Studio. Tidak ada klaim hasil sebelum dinilai manusia pada generate sungguhan.
5. **Template & seri gratis bulanan** (mis. seri "Sejarah Nusantara", "Sains Kenapa?") agar pengguna kembali.
6. **Kemitraan sekolah/komunitas** lewat paket Sekolah & Tim.

## 7. Metrik Bisnis
| Metrik | Target 6 bulan |
|--------|----------------|
| Unduhan | 20.000 |
| Konversi Gratis → Pro | ≥ 5% |
| Refund | ≤ 3% |
| Video diekspor per pengguna aktif / minggu | ≥ 2 |
| Rata-rata biaya AI per video (Seimbang, terukur) | ≤ Rp 10.000 |
| NPS | ≥ 40 |

## 8. Risiko Bisnis
| Risiko | Mitigasi |
|--------|----------|
| Pengguna enggan mengurus API key | Onboarding terpandu dengan video 60 dtk, uji key otomatis, mode Hemat murah, rencana Kredit AI fase 2 |
| Pembajakan lisensi | Lisensi bertanda tangan + validasi berkala. Fitur bernilai (tema baru, template bulanan) terikat akun. Harga terjangkau mengurangi motivasi membajak |
| Kenaikan harga API | Mode Hemat, cache, model per tugas, estimasi biaya transparan |
| Kompetitor meniru | Kecepatan iterasi, pustaka aset & golden scene sebagai *moat*, komunitas & Akademi |
