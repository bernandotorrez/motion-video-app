# Gerak Studio

Aplikasi desktop (macOS, Windows, Linux) untuk membuat video **motion graphic** dari teks dengan bantuan AI (Claude atau Gemini). Tulis ide videonya, tinjau storyboard, edit lewat chat atau panel properti, lalu ekspor ke MP4. Semua dirender di komputermu sendiri.

> Status: **tahap perencanaan.** Repo ini berisi spesifikasi lengkap untuk dikerjakan oleh AI Agent (Claude Code). Kode belum ada.

## Dokumen

| # | Dokumen | Ringkasan |
|---|---------|-----------|
| 01 | [PRD](docs/01-PRD.md) | Masalah, tujuan, persona, user stories, kebutuhan, metrik, tema |
| 02 | [Arsitektur](docs/02-ARCHITECTURE.md) | Stack, struktur monorepo, proses Electron, IPC, data, render, keamanan, ADR |
| 03 | [Scene Spec](docs/03-SCENE-SPEC.md) | Format JSON video: kontrak antara AI, editor, dan engine |
| 04 | [AI Pipeline](docs/04-AI-PIPELINE.md) | Provider Claude/Gemini, tahapan generate, draf prompt, theme pack, TTS |
| 05 | [Design System](docs/05-DESIGN-SYSTEM.md) | Arah visual "Laut Malam", token warna (kontras terverifikasi), tipografi, maskot, komponen |
| 06 | [UX Flows](docs/06-UX-FLOWS.md) | Arsitektur informasi, alur, spesifikasi setiap layar, shortcut, microcopy |
| 07 | [Aksesibilitas](docs/07-ACCESSIBILITY.md) | Pemetaan WCAG 2.2 AA dan cara mengujinya |
| 08 | [Tasks](docs/08-TASKS.md) | 155 task berurutan (M0–M8) + backlog 1.x dengan acceptance criteria |
| 09 | [Testing](docs/09-TESTING.md) | Piramida test, fixture, quality gate |
| 10 | [Kualitas Visual](docs/10-VISUAL-QUALITY.md) | Standar visual setara referensi: recipe, kedalaman, ambient, look, ilustrasi AI, CRITIC |
| 11 | [Strategi Produk](docs/11-PRODUCT-STRATEGY.md) | Pembeda, fitur unggulan, harga, lisensi, go-to-market |
| — | [CLAUDE.md](CLAUDE.md) | Aturan kerja untuk AI Agent |
| — | [design/tokens.json](design/tokens.json) | Design tokens (W3C format) |
| — | [design/prototype.html](design/prototype.html) | Prototype UI interaktif (buka di browser) |

## Memulai dengan Claude Code

Buka folder ini di Claude Code, lalu mulai dengan:

```
Kerjakan task berikutnya di docs/08-TASKS.md.
```

Claude akan membaca `CLAUDE.md`, memilih task pertama yang belum selesai (T-001), lalu mengerjakannya sesuai acceptance criteria.
