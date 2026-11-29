@echo off
cd /d "%~dp0"
echo ========================================================
echo   PEMASANG OTOMATIS GERAK STUDIO (UNTUK PEMULA)
echo   Menghubungkan ke Claude Code, Antigravity, dan Gemini
echo ========================================================
echo.

if not exist "apps\desktop\out\main\index.js" (
  echo [1/3] Menyiapkan mesin Gerak Studio pertama kali...
  call pnpm --filter @gerak/desktop build
) else (
  echo [1/3] Mesin Gerak Studio sudah siap.
)

echo.
echo [2/3] Memasang Skill dan MCP untuk Claude Code...
node tools\claude\install.ts --force

echo.
echo [3/3] Memasang Plugin dan MCP untuk Antigravity dan Gemini...
node tools\antigravity\install.ts

echo.
echo ========================================================
echo   BERHASIL! SEMUA SUDAH TERPASANG OTOMATIS!
echo ========================================================
echo.
echo Cara memakai sekarang:
echo 1. Buka aplikasi Claude Code, Antigravity, atau Gemini.
echo    (Jika tadi sudah terbuka, tutup lalu buka lagi sekali saja).
echo 2. Ketik ide videomu dengan bahasa sehari-hari, misalnya:
echo    "Buatkan video TikTok 30 detik tentang kenapa bulan mengikuti kita"
echo 3. Tunggu sebentar -- file video MP4 siap upload langsung jadi!
echo.
pause
