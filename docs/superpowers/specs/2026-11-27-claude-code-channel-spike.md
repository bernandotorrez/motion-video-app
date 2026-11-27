# Spike: mode `--mcp` (27 Nov 2026, Electron 45.4.1, macOS arm64, `@modelcontextprotocol/sdk` 1.32.2)

Skrip uji (dibuang): proses main Electron tanpa `requestSingleInstanceLock`, tanpa `BrowserWindow` utama, `app.dock.hide()`,
`McpServer` + `StdioServerTransport` dengan tiga alat (`ping`, `info`, `capture`), keluar saat stdin tertutup. Klien: `Client` +
`StdioClientTransport` resmi, serta klien mentah yang mem-parse setiap baris stdout.

| Uji | Hasil |
|---|---|
| (a) tanpa jendela, tanpa Dock | **Lolos**: `BrowserWindow.getAllWindows().length === 0`, `app.dock.isVisible() === false` |
| (b) stdio MCP stabil, stdout bersih | **Lolos**: `initialize`, `tools/list`, `tools/call` bekerja; klien mentah: setiap baris stdout adalah JSON-RPC 2.0 (2 baris untuk initialize + tools/list), 0 baris asing; `transport.onerror` kosong di 5 putaran |
| (c) bersama GUI, `userData` sama | **Lolos**: build GUI (`out/main/index.js --user-data-dir=<tmp>`) tetap hidup; sesi MCP memakai `userData` yang sama, `initialize` ±265 ms, tanpa galat; log GUI tanpa kata "error"/"lock" |
| (d) render offscreen tanpa jendela utama | **Lolos**: `capturePage` jendela offscreen mengembalikan piksel yang benar (BGRA 0,0,255,255 untuk latar merah); proses tidak berhenti saat jendela uji ditutup (`window-all-closed` tidak memanggil `quit`) |
| (e) waktu sampai `initialize` terjawab | median **256 ms** (250–263 ms, 5 kali) |
| (f) berhenti saat stdin ditutup | **Lolos**: proses keluar ≤ 5 dtk di 5 dari 5 putaran (PID tidak ada) |

**Belum teruji:** Windows dan Linux (butuh mesin/CI lain; spec §7: pembungkus tipis per OS bila stdio bermasalah di sana), build terpaket
(tidak ada konfigurasi builder di repo), dan `electron-log` dengan transport konsol (Task 3 mematikannya di mode MCP).

**Keputusan:** lanjut dengan pendekatan A tanpa pembungkus dan tanpa `userData` terpisah; `userData` bersama dengan Studio berfungsi.
