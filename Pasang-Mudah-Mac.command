#!/bin/bash
set -e
cd "$(dirname "$0")"

echo "========================================================"
echo "  PEMASANG OTOMATIS GERAK STUDIO (UNTUK PEMULA)"
echo "  Menghubungkan ke Claude Code, Antigravity, & Gemini"
echo "========================================================"
echo ""

if [ ! -f "apps/desktop/out/main/index.js" ]; then
  echo "[1/3] Menyiapkan mesin Gerak Studio pertama kali (mohon tunggu sebentar)..."
  pnpm --filter @gerak/desktop build
else
  echo "[1/3] Mesin Gerak Studio sudah siap."
fi

echo ""
echo "[2/3] Memasang Skill & MCP untuk Claude Code..."
node tools/claude/install.ts --force

echo ""
echo "[3/3] Memasang Plugin & MCP untuk Antigravity dan Gemini..."
node tools/antigravity/install.ts

echo ""
echo "========================================================"
echo "  BERHASIL! SEMUA SUDAH TERPASANG OTOMATIS!"
echo "========================================================"
echo ""
echo "Cara memakai sekarang:"
echo "1. Buka aplikasi Claude Code, Antigravity, atau Gemini."
echo "   (Jika tadi sudah terbuka, tutup lalu buka lagi sekali saja)."
echo "2. Ketik ide videomu dengan bahasa sehari-hari, misalnya:"
echo "   \"Buatkan video TikTok 30 detik tentang kenapa bulan mengikuti kita\""
echo "3. Tunggu sebentar — file video MP4 siap upload langsung jadi!"
echo ""
read -n 1 -s -r -p "Tekan tombol apa saja untuk menutup jendela ini..."
echo ""
