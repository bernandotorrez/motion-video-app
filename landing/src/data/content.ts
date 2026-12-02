import { PRICE } from '../config/site';
import posterBulan from '../assets/posters/kenapa-bulan-ikut-kita.jpg';
import posterPanel from '../assets/posters/panel-surya.jpg';
import posterEv from '../assets/posters/cara-kerja-ev.jpg';
import posterRoket from '../assets/posters/bagaimana-roket-bekerja.jpg';
import posterTataSurya from '../assets/posters/tata-surya.jpg';
import posterSusu from '../assets/posters/asal-usul-susu.jpg';

export const VIDEOS = [
  {
    slug: 'kenapa-bulan-ikut-kita',
    title: 'Kenapa Bulan Selalu Ikut Kita?',
    idea: 'bikinin video kenapa bulan selalu ikut kita',
    description:
      'Video edukasi sains 9:16 tentang efek paralaks: kenapa Bulan terasa mengikuti mobil di malam hari. Dibuat otomatis dengan narasi Bahasa Indonesia, subtitle 2 warna, dan musik latar.',
    style: '2D Explainer',
    seconds: 28,
    tone: 'lilac',
    poster: posterBulan,
  },
  {
    slug: 'panel-surya',
    title: 'Cara Kerja Panel Surya',
    idea: 'jelasin cara kerja panel surya, 30 detik',
    description:
      'Video explainer kartun cerah tentang foton, elektron, dan inverter, lengkap dengan narasi suara Indonesia, musik latar, dan efek transisi.',
    style: 'Kartun Cerah',
    seconds: 30,
    tone: 'mint',
    poster: posterPanel,
  },
  {
    slug: 'cara-kerja-ev',
    title: 'Cara Kerja Mobil Listrik',
    idea: 'video cara kerja mobil listrik gaya blueprint',
    description:
      'Video teknis gaya blueprint HUD: baterai lithium, inverter DC ke AC, motor listrik, sampai pengereman regeneratif. Durasi hampir satu menit.',
    style: 'Blueprint Teknis',
    seconds: 59,
    tone: 'apricot',
    poster: posterEv,
  },
  {
    // The file on the media bucket really is spelled "bagaimaan"; the slug must match it.
    slug: 'bagaimaan-roket-bekerja',
    title: 'Bagaimana Roket Bekerja?',
    idea: 'bikinin video cara kerja roket ke luar angkasa, gaya isometrik 3D',
    description:
      'Video explainer isometrik 3D tentang roket Saturn V: menara peluncur, asap peluncuran, tangki propelan, hukum Newton III, sampai pemisahan tahap. Lengkap dengan narasi suara Indonesia, subtitle, dan musik latar.',
    style: 'Isometrik 3D',
    seconds: 50,
    tone: 'lilac',
    poster: posterRoket,
  },
  {
    slug: 'tata-surya',
    title: 'Mengenal Tata Surya Kita',
    idea: 'buatkan video penjelasan tentang tata surya, gaya animasi wol & rajut',
    description:
      'Video edukasi animasi wol & rajut stop-motion tentang Tata Surya: Matahari, empat planet berbatu, Sabuk Asteroid, raksasa gas Jupiter dan Saturnus, raksasa es Uranus dan Neptunus, hingga harmoni gravitasi. Lengkap dengan narasi suara Indonesia, subtitle, dan musik latar.',
    style: 'Wol & Rajut',
    seconds: 50,
    tone: 'mint',
    poster: posterTataSurya,
  },
  {
    slug: 'asal-usul-susu',
    title: 'Dari Mana Asalnya Susu?',
    idea: 'buatkan video asal usul susu, gaya kartun lucu karakter ekspresif',
    description:
      'Video edukasi kartun lucu tentang perjalanan segelas susu: dari sapi di padang rumput hijau, proses alami kaya kalsium, pemerahan higienis, truk tangki dingin, pasteurisasi di pabrik, hingga siap diminum. Lengkap dengan narasi suara Indonesia, subtitle 2 warna, dan musik latar.',
    style: 'Kartun Lucu',
    seconds: 51,
    tone: 'apricot',
    poster: posterSusu,
  },
] as const;

export const FAQ = [
  {
    q: 'Gerak Studio itu apa?',
    a: 'Gerak Studio adalah "skill" tambahan untuk asisten AI seperti Claude Code, Google Antigravity, dan Gemini CLI. Setelah dipasang, kamu cukup minta "bikinin video tentang…", lalu AI menulis naskah, menggambar ilustrasi bergerak, mengisi suara narator, memasang subtitle, dan merender file MP4.',
  },
  {
    q: 'Saya tidak bisa desain atau animasi. Tetap bisa pakai?',
    a: 'Bisa. Kamu tidak perlu membuka After Effects atau aplikasi desain apa pun. Pilihan yang muncul pakai bahasa sehari-hari, misalnya "vertikal untuk TikTok" atau "suara pria". Kalau malas memilih, ketik "Gas" dan semua pengaturan memakai rekomendasi.',
  },
  {
    q: 'Butuh aplikasi atau komputer seperti apa?',
    a: 'Laptop atau PC Mac maupun Windows dengan salah satu asisten AI: Claude Code, Google Antigravity, atau Gemini CLI. Installer sekali klik memasang semua kebutuhan lainnya untukmu.',
  },
  {
    q: 'Ada biaya lain selain Rp149rb?',
    a: `Lisensi Gerak Studio cukup dibayar sekali, ${PRICE.full}, tanpa langganan. Suara narator bawaan juga gratis. Yang perlu kamu siapkan hanya akun asisten AI-nya sendiri, misalnya langganan Claude atau kuota gratis Gemini.`,
  },
  {
    q: 'Videonya bisa dalam bahasa apa saja?',
    a: 'Narasi tersedia dalam Bahasa Indonesia (suara pria dan wanita) dan Bahasa Inggris. Kalau punya akun ElevenLabs atau Gemini, kamu juga bisa memakai suara dari sana.',
  },
  {
    q: 'Ukuran video apa saja yang didukung?',
    a: 'Vertikal 9:16 untuk TikTok, Reels, dan Shorts; horizontal 16:9 untuk YouTube dan presentasi; serta kotak 1:1 untuk feed Instagram atau LinkedIn. Semuanya MP4 Full HD 30 fps tanpa watermark.',
  },
  {
    q: 'Bagaimana cara mendapatkannya setelah bayar?',
    a: 'Pembayaran lewat Lynk.id. Setelah lunas, kamu menerima kunci lisensi dan tautan unduhan, lalu tinggal menjalankan installer untuk Mac atau Windows.',
  },
  {
    q: 'Kalau ternyata tidak cocok?',
    a: `Ada garansi uang kembali ${PRICE.refundDays} hari. Hubungi kami lewat halaman pembelian dan dana dikembalikan penuh.`,
  },
] as const;
