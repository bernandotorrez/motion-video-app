# 09 — Strategi Testing & Quality Gate

## 1. Piramida Test

| Level | Alat | Cakupan | Kapan dijalankan |
|-------|------|---------|------------------|
| Unit | Vitest | `scene-spec`, `engine/time`, `engine/animate`, `ai` (prompt, patch, lint, repair, provider dengan HTTP mock), util main | Setiap commit (`pnpm test`) |
| Komponen | Vitest + Testing Library + `vitest-axe` | Semua komponen `packages/ui` dan fitur renderer | Setiap commit |
| Visual engine | Playwright screenshot | Frame fixture per elemen/preset/transisi/tema | Setiap PR yang menyentuh `engine`/`themes` |
| Determinisme | Script + hash piksel | Render ganda frame acak | Setiap PR `engine` |
| Integrasi main | Vitest (Node) | Project service, secrets, DB, ffmpeg (dengan fixture kecil) | Setiap commit |
| E2E | Playwright `_electron` + AI replay | Alur utama, keyboard-only, offline, error | Setiap PR ke `main` (CI 3 OS) |
| A11y | `@axe-core/playwright` | Semua layar × 3 tema | Setiap PR ke `main` |
| Eval AI | `pnpm eval:ai` (biaya nyata) | Kualitas & validitas output model | Manual sebelum rilis / ganti model default |

## 2. Target Cakupan
- `packages/scene-spec`, `packages/engine/time|animate|timeline`, `packages/ai` (non-network): **≥ 90% lines**.
- `packages/ui`: setiap komponen punya test interaksi keyboard dan axe.
- Renderer fitur: alur kritis dicakup E2E; coverage tidak dijadikan target angka.

## 3. Fixture
```
tests/fixtures/
├─ projects/            # project.json contoh (kids 9:16, corporate 16:9, 3d 1:1, rusak/invalid)
├─ ai/<provider>/<stage>/<hash>.json   # rekaman request/response (AI_RECORD=1)
├─ audio/               # vo pendek (CC0) untuk test mixing
└─ assets/              # svg berbahaya (test sanitasi), lottie kecil, glTF kecil
```
- Rekaman AI tidak boleh berisi API key (redaction diuji).
- Hash rekaman = hash dari (stage, model, prompt yang dinormalisasi), sehingga perubahan prompt memaksa rekaman ulang secara sadar.

## 4. Perintah
| Perintah | Isi |
|----------|-----|
| `pnpm verify` | `typecheck` + `lint` + `test` (wajib hijau sebelum commit) |
| `pnpm test` | Vitest semua paket |
| `pnpm test:visual` | Visual regression engine |
| `pnpm test:e2e` | Build + Playwright Electron (replay AI) |
| `pnpm test:a11y` | Subset E2E axe |
| `pnpm tokens:check` | Kontras token |
| `pnpm i18n:check` | Kunci i18n lengkap |
| `pnpm eval:ai` | Eval kualitas model (biaya nyata, butuh key di env) |

## 5. Quality Gate per Milestone
| Gate | Syarat |
|------|--------|
| Alpha | T-109 lulus di 3 OS; determinisme lulus; tidak ada bug P0 terbuka |
| Beta | Kegagalan render ≤ 3%; eval AI valid-after-repair ≥ 98%; axe 0 critical |
| 1.0 | Semua NFR terbukti; T-118 & T-119 lulus; installer bertanda tangan; review lisensi selesai |

## 6. Klasifikasi Bug
- **P0:** kehilangan data, crash saat startup, key bocor, render selalu gagal → hentikan pekerjaan lain.
- **P1:** alur utama terblokir untuk sebagian pengguna, pelanggaran a11y critical.
- **P2:** fitur sekunder rusak, ada workaround.
- **P3:** kosmetik.
