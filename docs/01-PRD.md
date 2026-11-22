# 01 — Product Requirements Document (PRD)

> **Produk:** Gerak Studio (nama kerja, bisa diganti — lihat `APP_NAME` di `packages/config`)
> **Platform:** Desktop (macOS, Windows, Linux) berbasis Electron
> **Versi dokumen:** 1.0 · 21 November 2026
> **Status:** Siap dikerjakan AI Agent (Claude Code)

---

## 1. Ringkasan

Gerak Studio adalah aplikasi desktop yang mengubah **ide teks menjadi video motion graphic MP4** dengan bantuan AI (Claude atau Gemini). Pengguna cukup menulis brief seperti *"Video Shorts 30 detik tentang sejarah Kerajaan Sriwijaya untuk anak SD"*. Aplikasi lalu:

1. Menyusun **naskah & storyboard** per adegan.
2. Membuat **voiceover** (opsional) dan menghitung durasi adegan dari audio.
3. Membuat **animasi** per adegan sesuai **tema** yang dipilih (2D flat, 3D, anak-anak, kinetic typography, infografis, dll).
4. Menampilkan **preview real-time** yang bisa diedit lewat chat ("buat judulnya lebih besar", "ganti warna jadi biru") atau lewat panel properti.
5. **Merender** video ke MP4/WebM/GIF secara lokal di komputer pengguna.

Inspirasi: alur kerja "chat jadi motion" yang diajarkan motionformat.com (Claude Code + skill + ElevenLabs). Di sana pengguna harus memasang Claude Code, menginstal skill, dan menjalankan kode. Gerak Studio mengemas semuanya dalam satu aplikasi dengan antarmuka visual, sehingga **pengguna tidak perlu terminal atau coding sama sekali**.

## 2. Masalah

| # | Masalah | Dampak |
|---|---------|--------|
| P1 | Software motion graphic (After Effects, Blender) sulit dipelajari dan mahal | Kreator kecil, guru, UMKM tidak bisa membuat video animasi |
| P2 | Alur "chat ke Claude Code" butuh terminal, instalasi Node/ffmpeg, dan paham file | Hambatan teknis tinggi bagi non-programmer |
| P3 | Tool AI video berbasis web mahal per menit, hasilnya acak, dan sulit diedit detail | Kreator kehilangan kendali atas hasil |
| P4 | Konsistensi brand (warna, font, logo) sulit dijaga antar video | Konten terlihat tidak profesional |

## 3. Tujuan & Non-Tujuan

### Tujuan (v1.0)
- **G1** Pengguna baru bisa menghasilkan video pertama ≤ **10 menit** sejak membuka aplikasi (termasuk memasukkan API key).
- **G2** Hasil AI **selalu bisa dirender** (tidak ada "kode rusak"). Caranya: AI menghasilkan *Scene Spec* JSON yang divalidasi, bukan kode bebas (lihat ADR-002).
- **G3** Setiap elemen di video bisa diedit, baik lewat chat maupun lewat UI langsung.
- **G4** Mendukung minimal **8 tema animasi** siap pakai, termasuk 2D, 3D, dan anak-anak.
- **G5** Render lokal, tanpa biaya cloud render. Pengguna hanya membayar API AI miliknya sendiri (BYOK).
- **G6** Antarmuka memenuhi **WCAG 2.2 level AA**.
- **G8** **Lebih murah & lebih lengkap dari alternatif** (kursus + Claude Code, tool AI video berlangganan): bayar sekali, tanpa langganan AI wajib, dengan fitur yang tidak ada di alternatif (Gaya Gerak, multi-format, dubbing, cek fakta, Akademi). Lihat `11-PRODUCT-STRATEGY.md`.
- **G7** **Kualitas visual setara referensi** (contoh video di motionformat.com): ilustrasi berlapis, bertekstur, sinematik, dengan gerak ambient. Tidak boleh sekadar ikon datar + teks. Diukur dengan checklist "Thumbnail Test" dan skor CRITIC ≥ 3,5/5 (lihat `10-VISUAL-QUALITY.md`).

### Non-Tujuan (v1.0)
- Bukan editor video live-action (tidak ada pemotongan klip kamera multi-track seperti Premiere).
- Bukan generator video AI berbasis difusi (Sora/Veo). Semua animasi berbasis vektor/3D yang deterministik.
- Tidak ada akun cloud, sinkronisasi, atau kolaborasi real-time (dipertimbangkan v2). Satu-satunya layanan backend di 1.0 adalah **server lisensi minimal** (ADR-008).
- Tidak ada marketplace template berbayar (v2).

## 4. Persona

### Persona A — "Rina", kreator konten edukasi (primer)
- 27 tahun, membuat Shorts/TikTok sejarah & sains. Bisa Canva, tidak bisa After Effects.
- **Butuh:** video 30–60 detik format 9:16 dengan voiceover Bahasa Indonesia, cepat, 3–5 video per minggu.
- **Frustrasi:** tool web mahal, hasil AI sulit diedit.

### Persona B — "Pak Dimas", guru SD (primer)
- 41 tahun, ingin materi animasi untuk murid. Literasi teknologi menengah.
- **Butuh:** tema **anak-anak** yang ceria, teks besar, narasi pelan, karakter lucu.
- **Frustrasi:** takut "merusak" sesuatu. Butuh UI yang jelas dan bisa di-undo.

### Persona C — "Sari", marketing UMKM / korporat (sekunder)
- 32 tahun, membuat video promosi & explainer produk 16:9 dan 1:1.
- **Butuh:** brand kit (logo, warna, font) yang otomatis diterapkan, gaya korporat/infografis.

### Persona D — "Andi", motion designer (sekunder, power user)
- Ingin mempercepat draft awal, lalu mengatur keyframe & easing secara detail.
- **Butuh:** inspector detail, kontrol timing presisi, ekspor PNG sequence/ProRes, *custom code scene*.

## 5. User Stories (prioritas MoSCoW)

ID mengikuti format `US-<area>-<nomor>`. **M** = Must, **S** = Should, **C** = Could.

### 5.1 Onboarding & Pengaturan
| ID | Story | Prioritas |
|----|-------|-----------|
| US-ON-01 | Sebagai pengguna baru, saya ingin wizard 3 langkah (bahasa → API key → contoh proyek) agar bisa langsung mulai | M |
| US-ON-02 | Saya ingin memilih provider AI (Claude atau Gemini) dan menguji koneksi API key sebelum disimpan | M |
| US-ON-03 | Saya ingin API key disimpan terenkripsi di keychain OS | M |
| US-ON-08 | Saya ingin memakai endpoint AI sendiri (OpenRouter, gateway lain, atau model lokal) dengan mengisi Base URL, API key, dan nama model | M |
| US-ON-09 | Saya ingin aplikasi menguji kemampuan endpoint saya dan memberi tahu fitur apa yang akan nonaktif, tanpa membuat video rusak | M |
| US-ON-04 | Saya ingin memilih model AI (mis. Sonnet vs Opus) per tugas: naskah, animasi, edit | S |
| US-ON-05 | Saya ingin menghubungkan ElevenLabs atau Gemini TTS untuk voiceover (opsional) | M |
| US-ON-06 | Saya ingin memilih tema tampilan terang/gelap/kontras tinggi dan mengaktifkan reduced motion | M |
| US-ON-07 | Saya ingin melihat perkiraan biaya token sebelum generate | S |

### 5.2 Membuat Video
| ID | Story | Prioritas |
|----|-------|-----------|
| US-CR-01 | Saya ingin menulis brief dalam bahasa natural (ID/EN) di satu kotak prompt besar | M |
| US-CR-02 | Saya ingin memilih rasio (9:16, 16:9, 1:1, 4:5), durasi target (15–180 dtk), tema, bahasa, dan target audiens | M |
| US-CR-03 | Saya ingin memulai dari template/contoh agar tidak bingung menulis prompt | M |
| US-CR-04 | Saya ingin fitur "Perbaiki prompt saya" yang memperjelas brief | S |
| US-CR-05 | Saya ingin menempelkan naskah sendiri (bukan dibuat AI) | M |
| US-CR-06 | Saya ingin mengimpor gambar/logo/SVG untuk dipakai di video | S |
| US-CR-07 | Saya ingin mengimpor dokumen (PDF/TXT/MD) sebagai bahan riset naskah | C |

### 5.3 Storyboard
| ID | Story | Prioritas |
|----|-------|-----------|
| US-SB-01 | Saya ingin melihat storyboard berupa kartu adegan (narasi, deskripsi visual, durasi) sebelum animasi dibuat | M |
| US-SB-02 | Saya ingin mengedit teks narasi, mengubah urutan, menambah, menghapus, dan me-regenerate satu adegan | M |
| US-SB-03 | Saya ingin menyetujui storyboard lalu melanjutkan ke animasi dengan satu tombol | M |
| US-SB-04 | Saya ingin melewati storyboard ("langsung jadi") untuk video cepat | S |

### 5.4 Studio (Editor)
| ID | Story | Prioritas |
|----|-------|-----------|
| US-ST-01 | Saya ingin preview video real-time dengan play/pause/scrub/loop dan shortcut keyboard | M |
| US-ST-02 | Saya ingin mengedit lewat chat; AI hanya mengubah bagian yang diminta, dan perubahan bisa di-undo | M |
| US-ST-03 | Saya ingin memilih elemen di preview atau di layer list, lalu mengedit properti (teks, warna, posisi, ukuran, timing, animasi masuk/keluar) | M |
| US-ST-04 | Saya ingin timeline adegan dengan thumbnail, track audio (waveform), dan track subtitle | M |
| US-ST-05 | Saya ingin undo/redo tanpa batas dalam satu sesi dan riwayat versi (snapshot) | M |
| US-ST-06 | Saya ingin mengganti tema seluruh video tanpa kehilangan konten | S |
| US-ST-07 | Saya ingin menyeret batas adegan untuk mengubah durasi | S |
| US-ST-08 | Saya ingin subtitle otomatis dari voiceover dengan gaya yang bisa diatur | M |
| US-ST-09 | Saya ingin menambahkan musik latar dari pustaka bebas royalti atau file sendiri, dengan ducking otomatis saat ada narasi | S |
| US-ST-10 | Power user: saya ingin membuat "Custom Code Scene" (kode yang ditulis AI) untuk animasi yang tidak tercakup elemen bawaan | C |
| US-ST-11 | Saya ingin preview ditampilkan statis (frame kunci) bila reduced motion aktif, dengan opsi tetap memutar | M |

### 5.5 Ekspor
| ID | Story | Prioritas |
|----|-------|-----------|
| US-EX-01 | Saya ingin ekspor MP4 (H.264 + AAC) 720p/1080p dan 24/30/60 fps | M |
| US-EX-02 | Saya ingin progres render dengan estimasi waktu, dan bisa membatalkan | M |
| US-EX-03 | Saya ingin ekspor WebM, GIF, PNG sequence, dan file subtitle SRT/VTT | S |
| US-EX-04 | Saya ingin ekspor 4K dan ProRes 4444 dengan alpha | C |
| US-EX-05 | Saya ingin antrean render untuk beberapa proyek | C |

### 5.6 Proyek & Brand
| ID | Story | Prioritas |
|----|-------|-----------|
| US-PR-01 | Saya ingin pustaka proyek dengan pencarian, thumbnail, dan sortir | M |
| US-PR-02 | Saya ingin proyek tersimpan otomatis dan bisa dibuka lagi | M |
| US-PR-03 | Saya ingin duplikat proyek dan menyimpannya sebagai template pribadi | S |
| US-PR-04 | Saya ingin Brand Kit (logo, palet, font, intro/outro) yang bisa diterapkan ke proyek | S |
| US-PR-05 | Saya ingin ekspor/impor proyek sebagai satu file `.gerak` (zip) | S |

### 5.7 Fitur Unggulan (pembeda, lihat `11-PRODUCT-STRATEGY.md §4`)
| ID | Story | Prioritas |
|----|-------|-----------|
| US-GG-01 | Saya ingin mengatur "rasa" gerakan dengan slider sederhana (Energi, Kesan, Tempo, Kamera, Kepadatan, Tekstur) dan langsung melihat hasilnya | M |
| US-GG-02 | Saya ingin memilih preset gerak (Halus elegan, Memantul ceria, Snappy Shorts, Dokumenter, …) dan menyimpan preset sendiri | M |
| US-GG-03 | Power user: saya ingin mengedit easing dengan kurva bezier, keyframe per properti, dan motion path | S |
| US-GG-04 | Saya ingin pergantian adegan & penekanan sinkron dengan ketukan musik | S |
| US-GG-05 | Saya ingin membandingkan sebelum/sesudah perubahan gaya | S |
| US-MF-01 | Saya ingin mengekspor satu proyek ke 9:16, 16:9, 1:1, 4:5 sekaligus dengan tata letak yang menyesuaikan otomatis | M |
| US-MF-02 | Saya ingin thumbnail YouTube & cover Shorts dibuat otomatis | S |
| US-DB-01 | Saya ingin menerjemahkan & men-dubbing video ke bahasa lain dengan satu klik | S |
| US-HK-01 | Saya ingin template format viral dan skor hook untuk 3 detik pertama beserta alternatifnya | S |
| US-FC-01 | Saya ingin klaim faktual di naskah dicek dengan sumber | S |
| US-RV-01 | Saya ingin merekam narasi dengan suara sendiri dan tetap mendapat subtitle otomatis | S |
| US-SR-01 | Saya ingin membuat seri video dengan gaya konsisten dan membuat banyak video sekaligus dari daftar topik | C |
| US-AK-01 | Sebagai pemula, saya ingin tutorial interaktif singkat di dalam aplikasi | M |
| US-LC-01 | Saya ingin mencoba gratis, lalu membeli lisensi sekali bayar lewat Lynk.id (metode bayar sesuai yang didukung Lynk.id) dan mengaktifkan kunci lisensi di aplikasi | M |

## 6. Kebutuhan Fungsional Rinci

### FR-1 Provider AI
- FR-1.1 Mendukung **Anthropic Claude** (Messages API) dan **Google Gemini** (Gemini API) lewat satu antarmuka `LLMProvider`.
- FR-1.2 Model default: Claude **`claude-sonnet-5-5`** untuk naskah & animasi, **`claude-haiku-5-5`** untuk tugas ringan (judul, saran prompt). Gemini: model default diambil dari konfigurasi `packages/ai/src/models.ts` dan diverifikasi dengan endpoint daftar model.
- FR-1.8 **Penyedia kustom** (`openai-chat` dan `anthropic-messages`) dengan profil bernama, uji kemampuan, degradasi otomatis, dan aturan keamanan di `04 §1.4`. Berlaku untuk semua paket.
- FR-1.9 Estimasi biaya untuk penyedia kustom memakai harga dari `/models` bila ada atau isian pengguna; bila tidak ada tampil "tidak diketahui", bukan angka tebakan.
- FR-1.3 Daftar model diambil dinamis dari API provider (list models), dengan fallback ke daftar statis.
- FR-1.4 Semua output terstruktur memakai **structured output / JSON schema** (Claude: tool use dengan `input_schema` atau structured outputs; Gemini: `responseMimeType: application/json` + `responseSchema`).
- FR-1.5 Streaming wajib untuk respons chat dan generasi naskah (token tampil bertahap).
- FR-1.6 Retry otomatis dengan exponential backoff untuk error 429/5xx (maks. 3 kali). Pesan error ramah pengguna untuk 401 (key salah), 402/kuota, dan offline.
- FR-1.7 Pencatatan pemakaian token per proyek, ditampilkan di Settings → Usage.

### FR-2 Pipeline Generasi (lihat `04-AI-PIPELINE.md`)
- FR-2.1 Tahap: Brief → Rencana/Naskah → (TTS) → Scene Spec per adegan → Validasi → Auto-repair → Preview.
- FR-2.2 Generasi Scene Spec per adegan berjalan **paralel** (maks. 4 bersamaan, dapat diatur).
- FR-2.3 Output tidak valid diperbaiki otomatis (maks. 2 putaran repair). Bila tetap gagal, adegan diberi *fallback scene* (judul + teks) dan ditandai untuk dicek pengguna.
- FR-2.4 Edit lewat chat menghasilkan **JSON Patch (RFC 6902)** terhadap Scene Spec, bukan regenerasi penuh.
- FR-2.5 Setiap operasi AI bisa dibatalkan (AbortController).

### FR-3 Engine Animasi (lihat `03-SCENE-SPEC.md`)
- FR-3.1 Rendering **deterministik**: frame N selalu menghasilkan gambar yang sama.
- FR-3.2 Jenis elemen v1: `illustration` (prop SVG ber-part), `face`, `ornament`, `route`, `text`, `shape`, `image`, `svg`, `icon`, `lottie`, `chart`, `group`, `model3d`, `particles`, `character`, `caption`, `code` (custom).
- FR-3.5 Setiap adegan dibangun dari **shot recipe**, punya kedalaman berlapis (parallax + atmospheric perspective), minimal 2 gerak ambient, kamera drift, dan look tema (grain, tekstur, vignette, color grade, bloom). Lihat `10-VISUAL-QUALITY.md`.
- FR-3.6 **AI Illustrator** menggambar prop SVG bergaya tema bila tidak tersedia di pustaka; prop bisa disimpan ke "Pustaka Saya".
- FR-3.7 **CRITIC**: evaluasi visual otomatis lewat model multimodal (mode Mati/Cepat/Penuh) yang menghasilkan patch perbaikan.
- FR-3.3 Animasi: keyframe per properti, preset masuk/keluar/penekanan (fade, slide, scale, pop, typewriter, draw-on, bounce, dll), 20+ easing, dan transisi antar adegan.
- FR-3.4 3D menggunakan Three.js. Ada scene preset (low-poly, isometrik) dan kamera beranimasi.

### FR-4 Audio
- FR-4.1 TTS: ElevenLabs dan Gemini TTS. Narasi dibuat per adegan, disimpan sebagai file audio di folder proyek.
- FR-4.2 Durasi adegan = durasi audio + padding (default 0,4 dtk), kecuali dikunci manual.
- FR-4.3 Timestamp kata untuk subtitle (ElevenLabs *with timestamps*). Bila tidak tersedia, gunakan forced alignment sederhana proporsional per kata.
- FR-4.4 Musik latar dengan volume, fade in/out, dan ducking −12 dB saat narasi.
- FR-4.5 Pustaka musik & SFX bawaan berlisensi CC0, berikut file atribusinya.

### FR-5 Render & Ekspor
- FR-5.1 Render dilakukan lokal: frame diambil dari `BrowserWindow` offscreen, lalu di-encode dengan ffmpeg (biner disertakan).
- FR-5.2 Render paralel dengan N worker (default = jumlah core / 2, maks. 4).
- FR-5.3 Preset: YouTube 1080p30, Shorts/Reels/TikTok 1080×1920 30fps, Instagram 1080×1350, GIF 720p 15fps.
- FR-5.4 Hasil render tetap ada walau aplikasi crash di tengah. Render bisa dilanjutkan dari chunk terakhir.

### FR-6 Proyek
- FR-6.1 Proyek = folder berisi `project.json` + `assets/` + `audio/` + `renders/` + `history/`.
- FR-6.2 Indeks pustaka disimpan di SQLite (metadata, thumbnail, tanggal).
- FR-6.3 Autosave dengan debounce 1 detik, plus snapshot versi setiap aksi AI.
- FR-6.4 Skema `project.json` memiliki `specVersion` dengan migrasi maju otomatis.

### FR-7 Gaya Gerak
- FR-7.1 Vibe (6 slider) dipetakan ke parameter engine lewat fungsi murni `vibeToMotionStyle()`. Nilai disimpan di Scene Spec (`settings.motionStyle`, override per adegan/elemen).
- FR-7.2 Preset bawaan + preset pengguna (ekspor/impor file `.gerak-motion`).
- FR-7.3 Editor detail: kurva bezier, keyframe per properti, motion path.
- FR-7.4 Deteksi beat musik dan opsi sinkron (potong, emphasis, denyut).

### FR-8 Paket, Lisensi & Watermark
- FR-8.1 Tier Gratis: 720p + watermark kecil (pojok, opasitas 60%, tidak menutupi subtitle), 3 tema.
- FR-8.2 Aktivasi lisensi bertanda tangan Ed25519 yang diverifikasi offline. Validasi ulang 30 hari, masa tenggang 14 hari (ADR-008).
- FR-8.3 Fitur Pro dikunci dengan pemeriksaan di main process (bukan hanya UI). Render runtime menerima flag watermark dari main.
- FR-8.4 Halaman Paket: perbandingan paket, perbandingan dengan cara manual, aktivasi, status lisensi, kelola perangkat.

## 7. Kebutuhan Non-Fungsional

| ID | Kategori | Kebutuhan | Target terukur |
|----|----------|-----------|----------------|
| NFR-1 | Performa | Waktu buka aplikasi (cold start) | ≤ 3 dtk di laptop 8 GB RAM |
| NFR-2 | Performa | Preview 1080p | ≥ 30 fps untuk tema 2D; ≥ 24 fps untuk tema 3D |
| NFR-3 | Performa | Kecepatan render 30 dtk video 1080p30 (2D) | ≤ 90 dtk di Apple M1 / Intel i5 gen-11 |
| NFR-4 | Keandalan | Rasio Scene Spec valid setelah repair | ≥ 98% |
| NFR-5 | Keandalan | Kehilangan data saat crash | 0 (autosave + atomic write) |
| NFR-6 | Keamanan | API key tidak pernah tersimpan plaintext dan tidak terekspos ke renderer | Diverifikasi lewat test |
| NFR-7 | Keamanan | Electron hardening | `contextIsolation`, `sandbox`, CSP ketat, tanpa `nodeIntegration` |
| NFR-8 | Aksesibilitas | WCAG 2.2 AA | 0 pelanggaran axe "serious/critical"; seluruh fitur bisa dipakai dengan keyboard |
| NFR-9 | i18n | Bahasa UI | Indonesia (default) & Inggris |
| NFR-10 | Ukuran | Installer | ≤ 250 MB per platform |
| NFR-11 | Privasi | Telemetri | Mati secara default (opt-in), tanpa konten prompt |
| NFR-12 | Offline | Kemampuan tanpa internet | Buka, edit manual, preview, dan render tetap jalan; hanya fitur AI/TTS yang butuh internet |
| NFR-13 | Kompatibilitas | OS | macOS 12+ (Intel & Apple Silicon), Windows 10/11 x64 & arm64, Ubuntu 22.04+ |

## 8. Metrik Keberhasilan

| Metrik | Target 3 bulan setelah rilis |
|--------|-----------------------------|
| Time-to-first-video (median) | ≤ 10 menit |
| Proyek yang sampai ekspor / proyek dibuat | ≥ 60% |
| Rata-rata edit chat per video | 2–6 (terlalu banyak = hasil awal buruk) |
| Kegagalan render | ≤ 1% |
| Skor kepuasan (in-app, 1–5) | ≥ 4,2 |

Semua metrik dihitung dari telemetri opt-in yang bersifat anonim.

## 9. Tema Animasi v1

Detail teknis ada di `04-AI-PIPELINE.md §6`, `10-VISUAL-QUALITY.md`, dan `packages/themes`. ★ = prioritas Alpha.

| ID | Tema | Ciri visual | Cocok untuk |
|----|------|-------------|-------------|
| `cinematic-story` ★ | Cerita Sinematik | Ilustrasi berlapis, pencahayaan senja/malam, grain & tekstur, judul serif emas, ornamen | Sejarah, misteri, dokumenter Shorts |
| `kawaii-explainer` ★ | Explainer Lucu | Benda berwajah (bulan, matahari, hewan), warna hangat, judul poster tebal, angka besar | Sains populer, fakta unik |
| `flat-2d` | 2D Flat Illustration | Bentuk geometris, palet cerah, ikon, ease-out halus | Explainer umum |
| `kinetic-type` | Kinetic Typography | Teks besar beranimasi per kata, kontras tinggi | Quotes, Shorts, motivasi |
| `kids-cartoon` | Anak-anak / Kartun | Sudut membulat, warna primer, bounce/elastic, karakter maskot, font tebal | Edukasi anak |
| `isometric-3d` | 3D Isometrik | Three.js, kamera ortografik, blok isometrik | Teknologi, proses, alur |
| `lowpoly-3d` | 3D Low-poly | Objek low-poly, pencahayaan lembut, kamera orbit | Sains, geografi, cerita |
| `infographic` | Infografis & Data | Grafik batang/garis/donat beranimasi, angka berjalan | Laporan, statistik |
| `corporate` | Korporat Minimalis | Grid rapi, transisi slide, warna brand | Promosi, presentasi |
| `whiteboard` | Whiteboard / Doodle | Garis tangan *draw-on*, latar putih, tangan menggambar | Tutorial, edukasi |
| `retro-neon` | Retro Neon (S) | Glow, grid synthwave, chromatic aberration | Musik, gaming |
| `paper-history` | Kertas & Sejarah (S) | Tekstur perkamen, peta, cap, sepia | Sejarah, dongeng |

## 10. Batasan & Asumsi
- Pengguna memakai API key miliknya sendiri (BYOK). Aplikasi tidak memproksi permintaan AI.
- Lisensi pihak ketiga harus kompatibel dengan distribusi closed-source (lihat ADR-005). ffmpeg didistribusikan sebagai biner terpisah beserta pemberitahuan lisensi.
- Seluruh aset bawaan (font, ikon, musik, model 3D, Lottie) wajib berlisensi bebas (OFL/MIT/CC0/CC-BY) dan dicatat di `THIRD_PARTY_NOTICES.md`.

## 11. Risiko

| Risiko | Kemungkinan | Dampak | Mitigasi |
|--------|-------------|--------|----------|
| Hasil AI monoton/jelek ("ikon + teks") | Tinggi | Tinggi | Shot recipe, pustaka prop & scene kit buatan desainer, AI Illustrator, look pipeline default, lint kualitas, Stage CRITIC, golden scene sebagai few-shot (`10-VISUAL-QUALITY.md`) |
| Butuh ilustrator untuk pustaka aset | Tinggi | Tinggi | Anggarkan desainer/ilustrator untuk 60 prop + 8 scene kit Alpha; aset awal dapat di-bootstrap dengan AI Illustrator lalu dikurasi manusia |
| Biaya token mahal | Sedang | Sedang | Prompt caching, model ringan untuk tugas kecil, estimasi biaya, edit via patch |
| Render lambat di PC low-end | Sedang | Sedang | Preset kualitas, render paralel, 720p default untuk spek rendah |
| Perubahan API/model provider | Tinggi | Sedang | Abstraksi provider, daftar model dinamis, kontrak test |
| Kode custom (US-ST-10) berbahaya | Rendah | Tinggi | Sandbox iframe tanpa Node, CSP tanpa jaringan, timeout |
| Lisensi library (GSAP, Remotion) | Sedang | Tinggi | Engine sendiri berbasis library MIT (ADR-001) |

## 12. Rilis Bertahap

| Fase | Isi | Kriteria keluar |
|------|-----|-----------------|
| **Alpha (M0–M3)** | Engine + Scene Spec + look pipeline, Claude, 3 tema (cinematic-story, kawaii-explainer, kids-cartoon) dengan pustaka prop & golden scene, AI Illustrator, studio dasar, ekspor MP4 | Video 30 dtk end-to-end dari brief yang lolos Thumbnail Test pada ≥ 80% adegan |
| **Beta (M4–M6)** | Gemini, TTS + subtitle, musik, 8 tema, 3D, brand kit, undo/riwayat, **Gaya Gerak**, **multi-format + thumbnail**, **Asisten Hook**, **Akademi** | 20 penguji internal, kegagalan render ≤ 3% |
| **1.0 (M7–M8)** | a11y audit lulus, i18n, auto-update, installer bertanda tangan 3 OS, **lisensi & pembayaran**, **dubbing**, **cek fakta**, **rekam suara** | Semua kriteria NFR terpenuhi |
| **1.x** | Custom Code Scene, 4K/ProRes, antrean render, impor dokumen, Mode Seri & Batch, Kredit AI tanpa API key (fase 2) | — |

## 13. Glosarium
- **Brief**: deskripsi awal video dari pengguna.
- **Storyboard**: daftar adegan berisi narasi dan deskripsi visual, belum berupa animasi.
- **Scene Spec**: dokumen JSON yang mendeskripsikan seluruh video secara deklaratif (adegan, elemen, animasi, audio).
- **Theme Pack**: paket data (palet, tipografi, gaya gerak, aset, fragmen prompt) yang mengarahkan AI dan engine.
- **Patch**: perubahan kecil pada Scene Spec dalam format JSON Patch.
- **BYOK**: Bring Your Own Key, pengguna memakai API key sendiri.
