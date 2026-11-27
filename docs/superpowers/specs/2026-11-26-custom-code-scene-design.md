# Desain: Custom Code Scene (elemen `code`)

Tanggal: 26 Nov 2026 · Status: disetujui arah (pendekatan A, fitur Pro), rencana menyusul · Task: T-130 (US-ST-10) · Terkait: ADR-001, ADR-002, ADR-007, `02 §8`

## 1. Maksud & alasan

Pesaing utama (kursus + skill Claude Code, lihat `11 §1`) menghasilkan animasi yang lebih kaya karena Claude bebas
menulis kode visual. Gerak Studio membatasi AI pada Scene Spec JSON (ADR-002): andal dan bisa diedit, tetapi
plafon ekspresinya sama dengan kosakata engine. Akibatnya "mekanisme" (hamburan cahaya, gelombang yang merambat,
orbit, aliran partikel, diagram proses) sulit ditunjukkan dengan meyakinkan.

Fitur ini membuka satu jalan keluar yang terkendali: **satu elemen `code` di dalam adegan biasa**, berisi fungsi JS
yang menggambar per frame di sandbox. Sisa adegan (latar, teks, kamera, look, timing) tetap JSON yang bisa diedit.

Ukuran keberhasilan: pada brief sains/penjelasan, adegan "mekanisme" hasil AI dinilai setara atau lebih baik dari
contoh pesaing pada uji banding berdampingan, tanpa menurunkan keandalan render (kegagalan render ≤ 3%, `08 T-085`).

## 2. Tujuan, non-tujuan, anti-tujuan

**Tujuan**
- AI (tahap SCENE/EDIT) dapat menyisipkan maksimal satu elemen `code` per adegan untuk visual utama yang tidak bisa
  diungkapkan katalog elemen.
- Elemen `code` berperilaku seperti elemen lain: punya `from`, `duration`, `transform`, `depth`, `enter/exit/emphasis`,
  kamera & look tetap berlaku, bisa dipindah/diubah ukuran di Studio.
- Render identik di preview dan ekspor, dan deterministik (frame yang sama → piksel yang sama, termasuk saat seek mundur).
- Parameter (`props`: warna, angka, teks pendek) bisa diedit di inspector tanpa menyentuh kode.
- Pengguna mahir bisa melihat dan menyunting kodenya.

**Non-tujuan (fase ini)**
- Impor library/npm, Three.js, atau WebGL di dalam kode.
- Audio, input pengguna, atau interaksi di dalam elemen `code`.
- Marketplace/berbagi kode antar pengguna.
- Mengganti seluruh adegan dengan kode (pendekatan C, ditolak).

**Anti-tujuan (gagal walau "jalan")**
- Kode bisa mencapai Node, IPC, `window.gerak`, berkas, jaringan, API key, atau DOM aplikasi.
- Render tidak deterministik (berubah antar-ekspor atau saat seek).
- Satu kode rusak/macet membuat aplikasi hang atau ekspor gagal total tanpa pesan jelas.
- AI memakai `code` untuk hal yang sudah bisa dibuat elemen bawaan (teks, ikon, latar), sehingga adegan tidak bisa diedit.

## 3. Batasan

- Paket: `packages/engine` tetap murni (tanpa `Math.random`, `Date.now`, timer, rAF; lint). `packages/ai` tanpa
  `electron`. Renderer tanpa modul Node. IPC hanya lewat `ipc-contract`.
- Keamanan (`02 §8`): `<iframe sandbox="allow-scripts">` tanpa `allow-same-origin`, tanpa jaringan, komunikasi lewat
  `postMessage`, batas waktu per frame.
- CSP renderer saat ini `default-src 'self'; script-src 'self'` (`apps/desktop/src/shared/csp.ts`). **iframe `srcdoc`
  mewarisi CSP induk**, jadi skrip inline di `srcdoc` akan diblokir. Runner harus dimuat dari origin/protocol sendiri.
- Structured output tidak mendukung `record` bebas (`03 §8`): `props` harus array bertipe, seperti `palette`.
- Perubahan skema → `SPEC_VERSION` naik + migrasi + fixture + tes (aturan emas `03`). Saat desain ini ditulis,
  `SPEC_VERSION` = 2 (T-180, belum di-commit); elemen `code` menjadikannya 3.
- Lisensi dependensi baru hanya MIT/Apache/BSD/ISC (mis. `acorn` untuk cek sintaks, MIT).

## 4. Pendekatan yang dipertimbangkan

| | Pendekatan | Untung | Rugi |
|---|---|---|---|
| **A (dipilih)** | Elemen `code`: fungsi JS `draw()` di iframe sandbox, menggambar SVG atau canvas 2D | Plafon kualitas setara kode bebas; tetap satu elemen yang ditata JSON; props bisa diedit | Perlu sandbox ketat; isi kode tidak bisa diedit lewat UI biasa; AI bisa menulis kode yang error (perlu repair) |
| B | Bahasa ekspresi aman (rumus per properti + pengulangan) di JSON | Aman, deterministik, bisa diedit | Plafon rendah, tidak menutup selisih kualitas |
| C | AI menulis seluruh adegan sebagai kode | Paling bebas | Adegan tak bisa diedit di Studio; hilang keunggulan utama (editor visual) |

Pengguna memilih **A** (26 Nov 2026). B tetap terbuka sebagai pelengkap kelak.

## 5. Desain (yang sudah diputuskan)

### 5.1 Skema (`packages/scene-spec`, `SPEC_VERSION` 3)

```ts
CodeElement = base + {
  type: 'code',
  mode: 'svg' | 'canvas',          // svg: draw() mengembalikan markup <g>…; canvas: draw() menggambar ke ctx 2D
  source: string,                  // isi fungsi, maks 8.000 karakter (hemat token prompt/EDIT; lihat 5.3)
  props?: { name: /^[a-z][a-zA-Z0-9]{0,31}$/, value: number | string | boolean }[],  // maks 24, string maks 200
  // Warna props boleh token tema ("$accent"): di-resolve engine sebelum dikirim ke sandbox.
}
```
- Lebar/tinggi viewport = `transform.width/height` (wajib keduanya untuk `code`; validasi semantik).
- Migrasi v2 → v3 hanya menaikkan versi. Fixture `tests/fixtures/spec-v3.json` memuat satu elemen `code`.
- `LLMSceneElement` ikut mendapat varian `code` (katalog prompt otomatis).
- Lint semantik: maks 1 elemen `code` per adegan; `a11yLabel` wajib; `source` lolos parse sintaks (acorn, `ecmaVersion: 2022`, mode
  fungsi); tidak memuat token terlarang yang jelas sia-sia di sandbox (`import`, `require`, `fetch`, `XMLHttpRequest`,
  `WebSocket`, `eval`) → galat dengan pesan ramah-LLM untuk REPAIR.

### 5.2 Kontrak kode (API yang ditulis AI)

```js
// `source` adalah BADAN fungsi. Dievaluasi ulang tiap frame → tidak ada state antar-frame.
// Argumen:
//   frame   : frame lokal elemen (0 = saat elemen mulai), number
//   t       : detik lokal = frame / fps
//   p       : 0..1 sepanjang umur elemen
//   fps, w, h (px), u (px per unit kanvas), seed (number), props (objek nama → nilai, warna sudah hex)
//   rand(i) : PRNG deterministik dari seed + i (pengganti Math.random)
//   ease    : { inOut(x), out(x), in(x), spring(x) }   (subset easing engine)
//   ctx     : CanvasRenderingContext2D (mode canvas saja)
// Mode svg: return string markup SVG (isi <svg viewBox="0 0 w h">).
// Mode canvas: gambar ke ctx; kanvas sudah dibersihkan sebelum dipanggil.
```
- Teks di dalam kode diperbolehkan tetapi tidak dianjurkan (font tema tidak tersedia di sandbox); judul/label tetap
  elemen `text` biasa agar bisa diedit dan diterjemahkan.
- Contoh few-shot di prompt: (1) hamburan cahaya (sinar → partikel → panah menyebar), (2) gelombang merambat dengan
  amplitudo/panjang gelombang sebagai props, (3) orbit dengan jejak.

### 5.3 Runtime sandbox

Kode pengguna/AI **tidak pernah** berjalan di thread yang menggambar halaman. Arsitekturnya dua lapis:

```
Renderer (Studio/preview) atau render-runtime (ekspor)
 ├─ <CodeView> (engine, satu per elemen code) → menggambar HASIL di DOM utama:
 │      mode svg    → markup disanitasi DOMPurify (profil SVG yang sama dengan elemen svg/ilustrasi) di <svg>
 │      mode canvas → ImageBitmap digambar ke <canvas> milik CodeView
 └─ CodeHost (satu per dokumen, di luar engine): <iframe sandbox="allow-scripts" hidden src="gerak-sandbox://runner/">
        (origin opaque, CSP sendiri, tanpa jaringan; thread iframe hanya meneruskan pesan, tidak menjalankan kode)
          └─ Worker per elemen code (dibuat dari blob di origin opaque)
               - compile sekali: factory = new Function('api', source)
               - tiap frame: factory(api) → svg: string · canvas: OffscreenCanvas 2D → transferToImageBitmap()
               - shim sebelum kode jalan (lihat Determinisme)
          ← {type:'drawn', seq, svg | bitmap(transfer)} atau {type:'error', seq, phase, message}
```
- **Kenapa Worker di dalam iframe:** iframe opaque memberi batas origin (tanpa akses DOM/IPC/penyimpanan aplikasi);
  Worker membuat loop macet bisa dihentikan dengan `worker.terminate()` dari thread iframe yang tetap bebas, tanpa
  bergantung pada isolasi proses (OOPIF). Hasil digambar di DOM utama, jadi `capturePage` di jendela offscreen tidak
  perlu menangkap iframe lintas-proses.
- **Spike pertama (wajib, sebelum fitur):** buktikan di Electron 45 (dev + build terpaket, jendela biasa + offscreen):
  (1) `new Worker(blobURL)` berjalan di iframe `sandbox="allow-scripts"` dari `gerak-sandbox://`; (2) `ImageBitmap`
  dapat ditransfer iframe → induk; (3) `while(true)` di Worker dihentikan tanpa membekukan Studio; (4) frame ekspor
  berisi hasil `code`. **Cadangan bila (1) gagal:** Worker dibuat langsung di renderer dari skrip runner yang dibundel
  dengan shim yang sama, dan CSP renderer `worker-src 'self'`; isolasinya lebih lemah (origin aplikasi), jadi cadangan
  ini dicatat di ADR dan elemen `code` dari sumber luar (5.7) tetap butuh persetujuan.
- **Protocol `gerak-sandbox://`** didaftarkan di main (pola `assetProtocol.ts`), hanya melayani runner statis yang
  dibundel, header CSP: `default-src 'none'; script-src 'self' 'unsafe-eval' blob:; worker-src blob:; style-src 'unsafe-inline'`.
  CSP renderer & render-runtime ditambah `frame-src gerak-sandbox:`; `renderPolicy.ts` dan guard navigasi/permintaan
  mengizinkan scheme ini (hanya untuk runner statis, tanpa akses root aset).
- **Validasi pesan:** `event.source === iframe.contentWindow`, bentuk pesan via Zod, `seq` cocok dengan permintaan
  terakhir; markup svg selalu lewat DOMPurify sebelum masuk DOM.
- **Determinisme (lulus = bit-exact pada mesin & build yang sama, seperti tes T-092):** shim di Worker sebelum kode
  dievaluasi: `Math.random` → PRNG(seed); `Date` dibekukan (`Date.now()` dan `new Date()` tanpa argumen = epoch tetap
  2026-01-01T00:00:00Z); `performance.now` → `t*1000`; `crypto.getRandomValues/randomUUID` → PRNG(seed);
  `setTimeout/setInterval/requestAnimationFrame/queueMicrotask` (untuk async), `fetch`, `XMLHttpRequest`, `WebSocket`,
  `EventSource`, `importScripts`, `indexedDB`, `caches`, `Worker` dihapus dari prototipe global. `Intl` dibiarkan dengan
  locale tetap `id-ID`. Kesamaan lintas mesin (antialiasing GPU) tidak dijanjikan, sama seperti elemen lain.
- **Evaluasi ulang tiap frame:** `factory(api)` dipanggil ulang tiap frame sehingga variabel lokal tidak terbawa;
  global yang ditulis kode (`self.x`) direset dengan menjalankan tiap frame pada objek `api` beku dan mendeteksi
  penulisan global (Proxy pada `self` di runner) → galat `phase:'determinism'` yang ramah-LLM.
- **Readiness & preview:** `<CodeView>` mendaftar ke `ReadinessRegistry` per permintaan frame dan selesai saat `drawn`/
  `error`. **Preview tidak pernah menahan pemutaran**: selama menunggu, frame terakhir yang berhasil tetap tampil;
  permintaan digabung (hanya frame terbaru yang ditunggu saat scrubbing). Batas 50 ms dihitung dari kirim → terima.
  **Mode render selalu menunggu** (`waitUntilReady`, sudah ada); batas waktu dipegang pemanggil lewat `ReadinessClock`.
- **Batas waktu:** preview 50 ms (lewat → frame lama tetap tampil + peringatan; tiga kali berturut-turut → Worker
  dihentikan & dibuat ulang). Ekspor 2.000 ms per frame (lewat → Worker dihentikan, ekspor gagal dengan `AppError`
  `CODE_SCENE_TIMEOUT` yang menyebut adegan & elemen). Galat kode di preview: elemen kosong + lencana galat; di
  render: ekspor berhenti dengan pesan (tidak pernah mengekspor frame kosong diam-diam). Kegagalan ini dihitung dalam
  target kegagalan render ≤ 3% (T-085).
- **Biaya ekspor:** anggaran ≤ +30% waktu ekspor untuk adegan berisi satu elemen `code` dibanding tanpa. Motion blur
  (sub-frame) ikut mengirim frame pecahan ke `code` agar blurnya konsisten; diukur di spike, dan bila melampaui
  anggaran, elemen `code` dikecualikan dari sub-frame (dicatat).

### 5.4 Pipeline AI (`packages/ai`)

- Prompt SCENE: elemen `code` dipakai **hanya** untuk visual utama "mekanisme" yang tidak bisa dibuat elemen bawaan
  (aturan + daftar contoh kapan memakai/tidak), maks satu per adegan, wajib `props` untuk warna (token tema) dan
  angka penting. Dokumen API 5.2 + 3 contoh few-shot masuk bagian system yang di-cache.
- Validasi → REPAIR: galat parse/lint `code` masuk REPAIR seperti galat skema (pesan memuat baris/kolom).
- **Uji asap runtime** (baru): `packages/ai` mendefinisikan antarmuka `CodeSmokeTester` (`(scene, element) =>
  Promise<{ok} | {ok:false, phase, message}>`) yang **disuntikkan** lewat input pipeline (tanpa `electron` di `ai`).
  Main mengimplementasikannya dengan CodeHost di satu jendela tersembunyi yang dipakai ulang selama satu generate.
  Dijalankan per adegan begitu adegan itu valid, pada frame pertama, tengah, dan terakhir umur elemen. Galat
  `compile`/`draw`/`determinism`/timeout → satu putaran REPAIR khusus (di luar anggaran REPAIR skema) dengan pesan
  galat runtime; gagal lagi → elemen `code` diganti ilustrasi `source: { request: <a11yLabel> }` (jalur AI Illustrator
  yang sudah ada) dan peringatan masuk `scene.validation.warnings` (tampil di Studio).
- EDIT (chat): konteks memuat `source` lengkap hanya bila elemen `code` sedang dipilih atau disebut; selain itu cukup
  ringkasan (`a11yLabel`, `props`). Perubahan berupa patch `props` atau `replace` pada `source`; suntingan manual dan AI
  memakai riwayat patch/undo yang sama (yang terakhir menang).
- Koreografi (T-180): elemen `code` dihitung sebagai elemen hidup (gerak berkelanjutan ada di dalam kodenya), jadi
  tidak diberi `float`.

### 5.5 Studio (UI)

- Layer & kanvas: diperlakukan seperti elemen lain (pilih, pindah, ubah ukuran, timing).
- Inspector: daftar `props` sebagai kontrol bertipe (angka → slider/NumberField, warna → pemilih warna token, boolean →
  Switch, string → TextField), semuanya React Aria lewat `packages/ui`, teks lewat i18n.
- Panel "Kode": tampilan baca saja + tombol "Sunting kode" (dialog dengan `textarea` monospace, cek sintaks saat
  simpan, Batalkan/Simpan, undo lewat patch biasa). Editor kode kaya (CodeMirror) di luar cakupan fase ini.
- Galat runtime tampil di inspector dengan pesan dan tombol "Minta AI memperbaiki" (EDIT dengan konteks galat).

### 5.6 Pengaturan & kepercayaan
- Pengaturan `ai.codeScenes: 'auto' | 'off'` (default `auto`): `off` = prompt tidak menawarkan elemen `code` dan
  elemen `code` yang ada dirender sebagai kotak kosong + keterangan (tidak dijalankan).
- **Kode dari sumber luar** (impor templat `.gerak`, proyek dari orang lain): elemen `code` tidak dijalankan sampai
  pengguna menyetujui sekali per proyek ("Proyek ini berisi kode animasi. Jalankan?"). Persetujuan disimpan di proyek
  lokal, bukan di berkas yang dibagikan. Kode buatan AI pengguna sendiri dianggap tepercaya.

### 5.7 Lisensi: fitur Pro (keputusan pemilik produk, 26 Nov 2026)
- Elemen `code` adalah fitur **Pro**, dikunci di main process (ADR-008), bukan hanya disembunyikan di UI:
  - **Generate/EDIT:** main hanya menyertakan dokumen API `code` di prompt dan hanya mengizinkan elemen `code` lolos
    validasi bila lisensi Pro aktif. Tanpa Pro, keluaran AI yang memuat `code` diperlakukan seperti uji asap gagal
    (diganti ilustrasi `request`), jadi pengguna Gratis tidak pernah mendapat adegan rusak.
  - **Preview:** pengguna Gratis tetap bisa melihat elemen `code` yang sudah ada di proyek (mis. dari templat atau
    setelah lisensi berakhir) dengan lencana "Pro"; menyunting kode/props dikunci.
  - **Ekspor:** orkestrator render menolak adegan berisi `code` tanpa Pro dengan pesan yang menawarkan dua jalan:
    tingkatkan ke Pro, atau ekspor tanpa elemen `code` (diganti kotak kosong).
  - Kunci fitur dicatat sebagai baris baru di daftar fitur Pro `11 §5.2` dan `ADR-008`.

### 5.8 Aksesibilitas
- `a11yLabel` wajib diisi AI untuk elemen `code` (deskripsi visual) karena isinya tidak bisa dibaca pembaca layar.
- Reduced motion di preview (US-ST-11) memakai frame statis seperti elemen lain.

## 6. Urutan & ketergantungan
- Dibangun di atas T-180 (perbaikan ritme, `SPEC_VERSION` 2) yang harus sudah di-commit lebih dulu; elemen `code`
  menjadikan `SPEC_VERSION` 3.
- Urutan kerja: spike runtime (5.3) → skema v3 + lint → CodeHost/Worker/protocol + CodeView → ekspor → pipeline AI
  (prompt, REPAIR, uji asap) → Studio (inspector, panel kode, pengaturan, persetujuan impor) → E2E keamanan & determinisme.

## 7. Pengujian (ringkas, rinci di rencana)
- Unit: skema/migrasi v3, lint sintaks & token terlarang, katalog prompt memuat `code`, PRNG/shim deterministik.
- Engine: `<CodeView>` dengan jembatan iframe palsu (urutan `seq`, readiness, galat, timeout lewat jam palsu).
- E2E Electron: (1) elemen `code` dirender dan frame yang sama 2× → hash piksel identik, juga setelah seek mundur;
  (2) kode jahat (akses `parent`, `document.cookie`, `fetch`, `top.location`, `window.gerak`) tidak berefek dan tidak
  memanggil jaringan; (3) loop tak berujung → peringatan, UI tetap responsif, ekspor gagal dengan pesan jelas;
  (4) ekspor MP4 berisi elemen `code` sama dengan preview.
- AI replay: fixture adegan dengan `code` valid, `code` rusak → REPAIR, dan uji asap gagal → elemen dibuang.

## 8. Diserahkan ke pembangun
- Struktur berkas runner (lokasi di `apps/desktop/src/sandbox/` sebagai entri build terpisah adalah usulan).
- Detail transfer ImageBitmap dan pemakaian ulang Worker antar-frame.
- Bentuk pesan Zod dan nama kode `AppError` selain `CODE_SCENE_TIMEOUT`.
- Detail tampilan lencana galat dan tata letak inspector, mengikuti `05`/`06`.

## 9. Draf ADR (ditambahkan ke `02 §10` saat implementasi)
**ADR-013 — Elemen `code` di sandbox protocol sendiri.** Konteks: ADR-002 menunda kode bebas; selisih kualitas dengan
pesaing berbasis Claude Code. Keputusan: satu elemen `code` per adegan, dijalankan di iframe `sandbox="allow-scripts"`
yang memuat runner dari `gerak-sandbox://` (CSP sendiri, tanpa jaringan); kode berjalan di Worker di dalam iframe itu
(bisa dihentikan), dievaluasi ulang tiap frame dengan shim deterministik, hasil (svg tersanitasi/ImageBitmap) digambar
di DOM utama dan dipandu readiness; AI wajib lolos parse + uji asap runtime atau elemennya dibuang. Konsekuensi: (+) plafon
ekspresi naik tanpa mengorbankan editabilitas adegan; (−) permukaan keamanan baru (protocol + `unsafe-eval` di origin
opaque), biaya token untuk dokumen API, dan uji asap menambah waktu generate.
