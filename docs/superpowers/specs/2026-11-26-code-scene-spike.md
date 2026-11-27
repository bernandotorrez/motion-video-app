# Spike: runtime elemen `code` (26 Nov 2026, Electron 45.4.1, macOS arm64)

Aplikasi uji (dibuang): jendela `sandbox: true` + CSP induk dengan `frame-src gerak-sandbox:`, iframe
`sandbox="allow-scripts"` dari protocol `gerak-sandbox://` (CSP runner sesuai spec 5.3), Worker dari `blob:` di dalam iframe.

| Uji | Hasil |
|---|---|
| (a) `new Worker(blobURL)` di iframe opaque | **Jalan** (jendela biasa & offscreen) |
| (b) `ImageBitmap` (`OffscreenCanvas.transferToImageBitmap`) Worker → iframe → induk | **Jalan** (transfer, tanpa salin) |
| (c) `while(true)` di Worker | Worker lain & induk tetap jalan (lag event loop induk maks 1,3 ms). **Timer di iframe kecil/di luar layar diperlambat Chromium (~850 ms untuk `setTimeout(50)`)**; bila batas waktu dipegang induk dan dikirim sebagai pesan `terminate`, Worker berhenti dalam **51,7 ms** |
| (d) `capturePage` jendela offscreen memuat hasil yang digambar induk dari bitmap | **Ya** (piksel uji merah tepat) |
| (e) Bolak-balik per frame (300 frame, kanvas 540×960) | median **0,3 ms**, p95 **1,2 ms** (biasa & offscreen) |
| Lain | Di Worker opaque, `fetch` dan `indexedDB` tetap ADA sebagai global (CSP memblokir jaringan, origin opaque memblokir penyimpanan) → shim tetap wajib menghapusnya. `importScripts` dari luar ditolak CSP. |

**Keputusan:** jalur **utama** (Worker di iframe sandbox) dipakai; cadangan tidak diperlukan.

**Penyesuaian rencana:** semua batas waktu dipegang `CodeHost` (induk) dengan `ReadinessClock`, lalu mengirim
`{type:'terminate', elementId}`; runner tidak memakai timer sama sekali. Sub-frame motion blur muat anggaran +30%
(biaya bolak-balik < 2 ms per sampel), jadi elemen `code` ikut sub-frame.
