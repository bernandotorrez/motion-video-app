# 06 — UX: Arsitektur Informasi, Alur & Spesifikasi Layar

> Prototype interaktif: `design/prototype.html`. Komponen & token: `05-DESIGN-SYSTEM.md`. Aksesibilitas: `07-ACCESSIBILITY.md`.

---

## 1. Prinsip UX

1. **Satu jalan utama yang jelas.** Brief → Storyboard → Studio → Ekspor. Setiap layar punya satu tombol primer.
2. **AI mengusulkan, pengguna memutuskan.** Storyboard bisa ditinjau sebelum animasi dibuat. Setiap perubahan AI bisa dibatalkan satu klik.
3. **Default cerdas, kontrol bertahap.** Pemula cukup mengisi prompt. Opsi lanjutan ada di "Opsi lainnya". Inspector detail untuk power user.
4. **Tidak ada jalan buntu.** Setiap error punya aksi pemulihan. Setiap layar kosong punya ajakan bertindak.
5. **Tidak pernah kehilangan pekerjaan.** Autosave, undo tanpa batas, riwayat versi.

## 2. Arsitektur Informasi

```
App
├─ Onboarding (hanya saat pertama kali / key belum ada)
│  ├─ 1. Selamat datang + bahasa
│  ├─ 2. Hubungkan AI (Claude / Gemini) + uji key
│  ├─ 3. Suara (opsional: ElevenLabs / Gemini TTS / lewati)
│  └─ 4. Mulai (contoh proyek atau buat baru)
├─ Rail navigasi kiri (ikon + label)
│  ├─ Beranda        → prompt besar + template + proyek terbaru
│  ├─ Proyek         → pustaka lengkap (cari, filter, sortir)
│  ├─ Tema           → galeri tema dengan preview
│  ├─ Brand Kit      → logo, warna, font
│  ├─ Akademi        → tutorial interaktif singkat
│  ├─ Paket          → paket & harga, aktivasi lisensi, perbandingan
│  └─ Pengaturan     → AI, Suara, Render, Tampilan & Aksesibilitas, Penyimpanan, Pemakaian, Tentang
└─ Alur proyek
   ├─ Buat Video (panel opsi)
   ├─ Storyboard
   ├─ Studio (editor)
   └─ Ekspor (dialog) → Antrean Render (panel)
```

## 3. Alur Utama

### 3.1 First run → video pertama

```mermaid
flowchart TD
  S([Buka aplikasi]) --> K{API key ada?}
  K -- tidak --> O1[Onboarding 1: Bahasa]
  O1 --> O2[Onboarding 2: Pilih Claude/Gemini<br/>tempel key → Uji koneksi]
  O2 -- gagal --> O2e[Pesan jelas + tautan cara mendapatkan key] --> O2
  O2 -- berhasil --> O3[Onboarding 3: Suara<br/>opsional, bisa Lewati]
  O3 --> O4[Onboarding 4: Coba contoh atau Buat sendiri]
  K -- ya --> H[Beranda]
  O4 --> H
  H --> P[Ketik brief di PromptBox<br/>atau pilih template]
  P --> C[Panel Opsi: rasio, durasi, tema, suara, bahasa, audiens<br/>sudah terisi default cerdas]
  C --> G1[[Generate storyboard · streaming]]
  G1 --> SB[Layar Storyboard]
  SB -->|Edit/reorder/regenerate| SB
  SB --> A[Klik 'Buat animasi']
  A --> G2[[TTS → animasi per adegan · progres bertahap]]
  G2 --> ST[Studio: preview diputar otomatis*]
  ST --> E[Ekspor → MP4]
  E --> D([File selesai · Buka folder / Putar])
```
\* Tidak diputar otomatis bila reduced motion aktif.

### 3.2 Edit lewat chat

```mermaid
sequenceDiagram
  actor U as Pengguna
  participant UI as Studio
  participant AI as AI (main)
  U->>UI: Pilih elemen "Judul" (opsional)
  U->>UI: "buat lebih besar dan warnanya biru"
  UI->>AI: ai:chatEdit (konteks adegan aktif + elemen terpilih)
  AI-->>UI: stream balasan
  AI-->>UI: patch [{replace size}, {replace color}]
  UI->>UI: validasi → terapkan → 1 langkah undo
  UI-->>U: Preview diperbarui + ChangeChip "Diterapkan: Judul diperbesar, warna biru · Batalkan · Lihat"
  alt butuh regenerasi
    AI-->>UI: needsRegenerate [s3]
    UI-->>U: Dialog "Adegan 3 perlu dibuat ulang. Lanjutkan?" [Buat ulang] [Batal]
  end
```

### 3.3 Ekspor

```mermaid
flowchart LR
  A[Klik Ekspor] --> B[Dialog Ekspor<br/>preset · format · resolusi · fps · subtitle]
  B --> C{Ada adegan error/warning?}
  C -- ya --> W[Peringatan + daftar adegan<br/>Perbaiki dulu / Tetap ekspor]
  C -- tidak --> R[Render dimulai<br/>panel antrean non-modal]
  W --> R
  R --> P[Progres: frame x/y, sisa waktu, Batalkan]
  P -- selesai --> F[Toast: Video siap · Putar · Tampilkan di folder]
  P -- gagal --> X[Pesan error + Coba lagi / Ekspor diagnostik]
```

### 3.4 Pemulihan error (pola umum)

| Situasi | Yang dilihat pengguna | Aksi yang tersedia |
|---------|----------------------|--------------------|
| API key salah (401) | "Claude menolak API key ini." | Buka Pengaturan AI · Coba lagi |
| Kuota habis | "Kuota/saldo API habis di akun Anthropic/Google kamu." | Buka halaman billing provider (link eksternal) · Ganti provider |
| Rate limit | Indikator "Menunggu giliran… (mencoba lagi dalam 9 dtk)" | Batalkan |
| Penyedia kustom tidak terjangkau | "Tidak bisa menghubungi {host}. Periksa alamat, koneksi, atau apakah server lokalmu berjalan." | Periksa Base URL · Uji ulang · Ganti penyedia |
| Model kustom tidak ditemukan (404) | "{host} tidak mengenal model '{model}'." | Pilih dari daftar model · Ubah nama model |
| Offline | Banner "Kamu sedang offline. Fitur AI & suara tidak tersedia; edit dan render tetap bisa." | — |
| Adegan gagal dibuat | Kartu adegan bertanda "Gagal dibuat" + fallback teks | Coba lagi · Ubah deskripsi · Edit manual |
| Render gagal | "Render berhenti di frame 412." | Coba lagi (lanjut dari chunk terakhir) · Ekspor diagnostik |
| Disk penuh | "Ruang disk tidak cukup (butuh ±600 MB)." | Pilih folder lain |

## 4. Spesifikasi Layar

Format setiap layar: **Tujuan · Isi · Aksi utama · State (kosong/loading/error) · Keyboard**.

### 4.1 Onboarding (4 langkah, dialog layar penuh)
- **Tujuan:** pengguna siap generate dalam < 3 menit.
- **Isi:** indikator langkah ("Langkah 2 dari 4", teks, bukan hanya titik); kartu pilihan provider (Claude / Gemini / **Penyedia kustom**) berupa `RadioGroup`. Kartu kustom membuka kolom **Base URL**, **Nama model**, dan key (opsional untuk model lokal), plus tombol **Uji & simpan** yang menampilkan hasil uji kemampuan dalam daftar teks (Streaming, JSON terstruktur, Membaca gambar, Pencarian web: Ya / Sebagian / Tidak, dan dampaknya). Sebelum menyimpan muncul konfirmasi host. `TextField` key dengan tombol tampil/sembunyikan; tautan "Cara mendapatkan API key" (membuka browser); tombol **Uji & simpan**.
- **State:** menguji ("Menghubungi Claude…"), berhasil (✓ "Terhubung · model: Sonnet 5.5"), gagal (pesan + saran).
- **Privasi:** teks kecil "Key disimpan terenkripsi di perangkat ini dan hanya dikirim ke Anthropic/Google."
- **Keyboard:** Enter = lanjut, Esc tidak menutup (wajib selesai atau "Lewati untuk sekarang" di langkah suara).

### 4.2 Beranda
- **Tujuan:** memulai video baru secepat mungkin.
- **Isi (atas → bawah):**
  1. Judul "Mau bikin video apa hari ini?"
  2. **PromptBox** besar (3 baris, auto-grow) + baris opsi ringkas: chip `9:16 · 30 dtk · Kartun Anak · Suara: Indonesia (Perempuan)` (klik untuk ubah) + tombol primer **Buat storyboard**. Tautan sekunder "Saya sudah punya naskah".
  3. **Mulai dari contoh**: deretan kartu template (judul + thumbnail statis + tema), mis. "Fakta sains untuk anak", "Promo produk 15 detik", "Sejarah singkat", "Tips cepat (kinetic type)", "Laporan angka (infografis)".
  4. **Proyek terbaru** (maks. 8) + tautan "Lihat semua".
- **Kosong:** belum ada proyek → bagian 4 diganti teks "Proyek kamu akan muncul di sini."
- **Keyboard:** ⌘/Ctrl+N fokus ke PromptBox; ⌘/Ctrl+Enter = Buat storyboard.

### 4.3 Panel Opsi Video (popover/sheet dari chip opsi)
| Field | Kontrol | Default |
|-------|---------|---------|
| Rasio | ToggleGroup dengan ikon bentuk + label (16:9 YouTube, 9:16 Shorts/Reels, 1:1, 4:5) | 9:16 |
| Durasi | Slider 15–180 dtk + NumberField | 30 |
| Tema | Grid kartu tema (thumbnail + nama + kategori) | flat-2d (atau terakhir dipakai) |
| Audiens | ComboBox bebas + saran (Anak SD, Remaja, Umum, Profesional) | Umum |
| Bahasa | Select | Bahasa UI |
| Suara | Select + tombol ▶ contoh (atau "Tanpa suara") | Suara terakhir |
| Subtitle | Switch | Aktif |
| Musik | Select mood (Ceria, Tenang, Epik, Korporat, Tanpa musik) | Sesuai tema |
| Brand Kit | Select | — |
| Langsung jadi (lewati storyboard) | Switch | Nonaktif |
| Model AI | (di "Lanjutan") | Sesuai Settings |

Tampilkan **estimasi biaya & waktu**: "Perkiraan: ±Rp 1.200 token AI · ±2 menit".

### 4.4 Storyboard
- **Tujuan:** memastikan cerita benar sebelum menghabiskan token animasi.
- **Layout:** header (judul proyek yang bisa diedit, total durasi, jumlah adegan) · grid/daftar `SceneCard` · footer sticky dengan **Buat animasi** (primer) + "Kembali ubah brief".
- **SceneCard:** nomor & judul · narasi (TextArea inline, hitung kata → estimasi detik; warna/ikon peringatan bila terlalu panjang untuk durasi) · teks di layar · deskripsi visual · durasi · menu (Regenerate, Duplikat, Hapus, Sisipkan setelahnya).
- **Streaming:** kartu muncul satu per satu dengan skeleton berlabel "Menulis adegan 3…".
- **Toolbar:** "Buat ulang semua", "Nada: lebih santai/formal" (prompt cepat), tambah adegan.
- **Keyboard:** Tab antar kartu; Alt+↑/↓ pindah urutan; ⌘/Ctrl+Enter = Buat animasi.

### 4.5 Studio
Lihat anatomi di `05-DESIGN-SYSTEM.md §5.2`.
- **Preview:** kanvas di tengah dengan latar papan catur halus di luar frame, toggle safe-area overlay, zoom (Fit/50/100/200%).
- **Transport:** ⏮ adegan sebelumnya, ▶/⏸, ⏭, timecode `00:04.12 / 00:30.00` (tabular), loop adegan, volume, kualitas preview.
- **Chat (kiri):** riwayat, ChangeChip, saran cepat kontekstual, PromptBox kecil, tombol Hentikan saat streaming. Header chat menunjukkan konteks: "Mengedit: Adegan 2 · Judul".
- **Inspector (kanan), tab:**
  - *Adegan:* nama, durasi (kunci/ikut suara), latar, transisi masuk, kamera, narasi (edit → tombol "Buat ulang suara").
  - *Elemen:* posisi/ukuran/rotasi/opasitas, animasi masuk/keluar/penekanan (Select preset + durasi + easing dengan preview kurva), waktu mulai/durasi.
  - *Gaya:* teks (font, ukuran, weight, warna dengan indikator kontras, align), isi/garis untuk shape, dll.
  - Tanpa seleksi: tab Proyek (tema, rasio, fps, musik, subtitle).
- **Timeline (bawah):** lihat `05-DESIGN-SYSTEM.md §7.1`. Adegan dengan warning menampilkan ikon ⚠ + jumlah (teks).
- **Layer list:** Tree elemen per adegan (nama, ikon tipe, toggle visible/lock).
- **State:**
  - Generating: adegan yang belum siap tampil sebagai kartu "Menganimasikan…" di timeline. Preview menampilkan adegan yang sudah siap.
  - Error adegan: overlay di preview "Adegan ini belum berhasil dibuat" + tombol Coba lagi.
  - Reduced motion: banner + tidak autoplay.

### 4.6 Dialog Ekspor
- Preset kartu: **YouTube 1080p** (16:9), **Shorts/Reels/TikTok** (9:16), **Instagram Feed** (4:5), **GIF**, **Kustom**.
- Kustom: format (MP4/WebM/GIF/PNG sequence/MOV ProRes), resolusi (720p/1080p/1440p/4K), fps, kualitas (Standar/Tinggi/Maksimal), subtitle (burn-in / file SRT / keduanya / tidak), lokasi simpan, nama file.
- Ringkasan: "1080 × 1920 · 30 fps · 0:30 · perkiraan ±45 MB · ±1 menit".
- Tombol: **Mulai ekspor**.

### 4.7 Panel Antrean Render (drawer kanan bawah, non-modal)
- Item: thumbnail, nama, preset, ProgressBar berlabel, sisa waktu, Batalkan. Selesai → Putar · Tampilkan di folder.
- Notifikasi OS saat selesai bila jendela tidak fokus.

### 4.8 Pustaka Proyek
- Grid kartu (thumbnail statis, judul, rasio, durasi, "diubah 2 jam lalu"). Toggle tampilan grid/daftar.
- Cari (judul & brief), filter rasio/tema, sortir (terbaru, nama).
- Menu kartu: Buka, Ganti nama, Duplikat, Simpan sebagai template, Ekspor `.gerak`, Tampilkan di folder, Hapus (ke Trash OS + undo toast).
- Kosong: "Belum ada proyek. Buat video pertamamu dari Beranda." [Buat video]
- Hasil cari kosong: "Tidak ada proyek yang cocok dengan 'sriwijaya'." [Hapus pencarian]

### 4.9 Galeri Tema
- Kartu dengan preview video 5 dtk (diputar saat hover/fokus, **tidak** autoplay), kategori filter (2D, 3D, Anak, Tipografi, Data, Bisnis, Artistik), detail tema (palet, font, contoh gerak) + "Pakai untuk video baru".

### 4.10 Brand Kit
- Nama brand, logo (terang/gelap), palet (primer, sekunder, aksen, latar, teks) dengan pemeriksa kontras otomatis, font (unggah TTF/OTF/WOFF2 atau pilih), intro/outro (opsional, adegan simpanan), nada bicara (teks bebas untuk prompt).

### 4.11 Pengaturan
| Bagian | Isi |
|--------|-----|
| AI | Provider aktif, **profil penyedia kustom** (tambah/ubah/hapus, Base URL, nama model per tugas, harga opsional, "Uji kemampuan" + lencana Kompatibilitas Baik/Cukup/Terbatas), key (status terhubung, Ganti, Hapus), paralel maks., "Uji koneksi" |
| Suara | Provider TTS, key, suara default per bahasa, kecepatan, contoh |
| Render | Worker, akselerasi hardware, folder output, preset default |
| Tampilan & Aksesibilitas | Tema (Sistem/Terang/Gelap/Kontras tinggi), skala UI 90–150%, kurangi gerak, selalu tampilkan fokus, subtitle default aktif, bahasa |
| Penyimpanan | Folder proyek, ukuran cache, bersihkan cache thumbnail |
| Pemakaian | Token & perkiraan biaya per bulan/proyek (tabel, bukan hanya grafik) |
| Privasi | Telemetri anonim (default mati) dengan penjelasan data apa saja |
| Tentang | Versi, cek pembaruan, lisensi pihak ketiga, ekspor diagnostik |

### 4.12 Tab Inspector "Gaya Gerak"
Spesifikasi perilaku ada di `11-PRODUCT-STRATEGY.md §4.1`. Tata letak tab (lebar inspector 300–360 px):
1. **Cakupan** (SegmentedControl): Video · Adegan ini · Elemen terpilih. Label menyebut apa yang diubah ("Mengubah: Adegan 2").
2. **Vibe:** 6 Slider berlabel dengan teks ujung kiri/kanan di bawah track, nilai bisa diketik (NumberField) dan diumumkan sebagai `aria-valuetext` ("Energi 70, cenderung energik").
3. **Preset gerak:** grid chip (radio group) + tombol "Simpan preset saya" + menu ekspor/impor.
4. **Detail** (Disclosure tertutup secara default): masuk/keluar/penekanan, easing (Select + pratinjau kurva SVG + editor bezier dengan handle yang bisa digeser **atau** diketik 4 angka), durasi, delay, stagger, follow-through, motion path ("Gambar jalur" → mode kanvas, Esc membatalkan).
5. **Musik:** switch "Sinkron ke ketukan" + pilihan (potong / penekanan / denyut) + info BPM terdeteksi.
6. **Bandingkan sebelum/sesudah** (ToggleButton, juga tahan `B`). Status diumumkan.
- Perubahan slider langsung terlihat di preview (< 50 ms) dan menjadi **satu langkah undo per gesture** (bukan per piksel geser).

### 4.13 Ekspor Multi-format
- Dialog Ekspor menampilkan preset sebagai **checkbox group** ("Satu cerita, semua format"): Shorts/Reels/TikTok 9:16, YouTube 16:9, Feed 1:1, Feed 4:5.
- Opsi tambahan: thumbnail YouTube & cover Shorts, file subtitle SRT/VTT, "Terjemahkan & dubbing" (Select bahasa, bisa lebih dari satu).
- Ringkasan: "4 video + 2 thumbnail + 4 file subtitle · ±3 menit". Sebelum mulai, tombol "Pratinjau tata letak" membuka pratinjau grid tiap rasio (frame poster) untuk dicek.
- Tier Gratis: opsi Pro tetap terlihat dengan label teks "Pro" dan penjelasan; memilihnya membuka ajakan upgrade yang jelas (tidak menipu, ada tombol "Nanti saja").

### 4.14 Paket & Lisensi
- **Tujuan:** pengguna paham perbedaan paket, bisa membeli dengan mudah, dan mengaktifkan lisensi.
- **Isi:** kartu paket (Gratis, Pro Seumur Hidup, Sekolah & Tim), tabel perbandingan dengan cara manual (Ya/Tidak/Sebagian dengan teks + ikon), estimasi biaya AI per video per mode kualitas, tombol **Beli** (membuka `COMMERCE.checkoutUrl` di browser; saat ini link dummy Lynk.id) dengan keterangan teks "Bayar lewat Lynk.id" di bawah tombol, field **Kunci lisensi** + **Aktifkan**, status lisensi (paket, perangkat terpakai 1/2, update sampai tanggal), **Kelola perangkat**, garansi 7 hari, FAQ singkat.
- **State:** mengaktifkan → berhasil (maskot Geri "wow" + daftar fitur yang terbuka) / gagal (pesan spesifik: kunci salah, perangkat penuh → tautan kelola perangkat, offline → coba lagi nanti).

### 4.15 Akademi Gerak
- Grid pelajaran (judul, durasi "5 mnt", tingkat, status selesai). Membuka pelajaran = membuka proyek contoh + *coach marks* (popover berurutan dengan "Lanjut/Lewati", fokus dikelola, Esc keluar).
- Progres tersimpan lokal. Pelajaran pertama ditawarkan di akhir onboarding.

### 4.16 Asisten Hook & Cek Fakta (di Beranda/Storyboard)
- Beranda: baris chip format viral di bawah PromptBox. Memilih chip menambahkan struktur ke brief (teks tetap bisa diedit).
- Storyboard: kartu adegan 1 menampilkan "Skor hook 3/5" + alasan + tombol "Lihat 3 alternatif".
- Cek fakta: panel samping di Storyboard berisi daftar klaim dengan status ✓/⚠/✕ (ikon + teks), sumber yang bisa diklik, dan tombol "Perbaiki narasi".

## 5. Shortcut Keyboard

Semua shortcut tercantum di dialog **Pintasan Keyboard** (`?` atau ⌘/Ctrl+/). Shortcut huruf tunggal hanya aktif saat fokus berada di preview/timeline (WCAG 2.1.4) dan bisa dimatikan di Pengaturan.

| Aksi | macOS | Windows/Linux |
|------|-------|---------------|
| Proyek baru | ⌘N | Ctrl+N |
| Simpan versi (snapshot) | ⌘S | Ctrl+S |
| Undo / Redo | ⌘Z / ⇧⌘Z | Ctrl+Z / Ctrl+Y |
| Play / Pause | Space | Space |
| Frame sebelumnya / berikutnya | ← / → | ← / → |
| Mundur / maju 1 detik | ⇧← / ⇧→ | Shift+← / Shift+→ |
| Adegan sebelumnya / berikutnya | ⌥← / ⌥→ | Alt+← / Alt+→ |
| Ke awal / akhir | Home / End | Home / End |
| Loop adegan | L | L |
| Fokus ke chat | ⌘K | Ctrl+K |
| Duplikat elemen | ⌘D | Ctrl+D |
| Hapus elemen | Delete/⌫ | Delete |
| Sembunyikan panel | ⌘\ | Ctrl+\ |
| Ekspor | ⌘E | Ctrl+E |
| Pengaturan | ⌘, | Ctrl+, |
| Bandingkan sebelum/sesudah | B (tahan) | B (tahan) |
| Daftar pintasan | ⌘/ | Ctrl+/ |

## 6. Microcopy Utama (ID / EN)

| Kunci | Indonesia | English |
|-------|-----------|---------|
| `home.title` | Mau bikin video apa hari ini? | What video do you want to make today? |
| `home.prompt.placeholder` | Contoh: Video 30 detik tentang siklus air untuk anak SD, gaya kartun ceria. | Example: A 30-second video about the water cycle for kids, cheerful cartoon style. |
| `home.cta` | Buat storyboard | Create storyboard |
| `home.haveScript` | Saya sudah punya naskah | I already have a script |
| `storyboard.cta` | Buat animasi | Animate scenes |
| `storyboard.tooLong` | Narasi terlalu panjang untuk {{sec}} detik | Narration is too long for {{sec}} seconds |
| `studio.chat.placeholder` | Minta perubahan, mis. "perbesar judul" | Ask for a change, e.g. "make the title bigger" |
| `studio.chat.stop` | Hentikan | Stop |
| `studio.change.undo` | Batalkan | Undo |
| `studio.saved` | Tersimpan | Saved |
| `export.cta` | Mulai ekspor | Start export |
| `export.done` | Video siap | Your video is ready |
| `error.authInvalid` | {{provider}} menolak API key ini. Periksa key di Pengaturan. | {{provider}} rejected this API key. Check it in Settings. |
| `error.offline` | Kamu sedang offline. Fitur AI dan suara tidak tersedia, tapi edit dan ekspor tetap bisa. | You're offline. AI and voice are unavailable, but editing and export still work. |
