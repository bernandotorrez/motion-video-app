import type { SettingsData } from '@gerak/scene-spec';

export interface EvalBriefCase {
  id: string;
  language: 'id' | 'en';
  aspect: SettingsData['aspect'];
  themeId: SettingsData['themeId'];
  title: string;
  brief: string;
  durationSec: number;
}

export const EVAL_BRIEFS: readonly EvalBriefCase[] = [
  { id: 'b01', language: 'id', aspect: '9:16', themeId: 'cinematic-story', title: 'Kerajaan Sriwijaya', brief: 'Sejarah maritim Kerajaan Sriwijaya dalam 45 detik.', durationSec: 45 },
  { id: 'b02', language: 'id', aspect: '9:16', themeId: 'kids-cartoon', title: 'Kenapa Langit Biru', brief: 'Jelaskan hamburan Rayleigh kepada anak SD secara ceria.', durationSec: 30 },
  { id: 'b03', language: 'id', aspect: '16:9', themeId: 'corporate', title: 'Laporan Kuartal', brief: 'Ringkasan pertumbuhan pendapatan Q3 dan target Q4.', durationSec: 60 },
  { id: 'b04', language: 'id', aspect: '1:1', themeId: 'flat-2d', title: '3 Kebiasaan Pagi', brief: 'Tips produktivitas pagi untuk pekerja jarak jauh.', durationSec: 25 },
  { id: 'b05', language: 'id', aspect: '9:16', themeId: 'kinetic-type', title: 'Mitos Kopi Malam', brief: 'Mitos vs fakta dampak kafein terhadap kualitas tidur.', durationSec: 20 },
  { id: 'b06', language: 'id', aspect: '16:9', themeId: 'infographic', title: 'Energi Surya 2026', brief: 'Perbandingan biaya panel surya dibanding batu bara.', durationSec: 45 },
  { id: 'b07', language: 'id', aspect: '4:5', themeId: 'whiteboard', title: 'Cara Kerja Bunga Majemuk', brief: 'Simulasi investasi Rp1 juta per bulan selama 10 tahun.', durationSec: 40 },
  { id: 'b08', language: 'id', aspect: '9:16', themeId: 'isometric-3d', title: 'Arsitektur Microservice', brief: 'Bagaimana API gateway mengatur antrean layanan backend.', durationSec: 35 },
  { id: 'b09', language: 'id', aspect: '16:9', themeId: 'lowpoly-3d', title: 'Siklus Air Pegunungan', brief: 'Perjalanan penguapan laut sampai menjadi hujan di lembah.', durationSec: 40 },
  { id: 'b10', language: 'id', aspect: '9:16', themeId: 'retro-neon', title: 'Sejarah Game 8-Bit', brief: 'Bagaimana chip suara NES menciptakan musik ikonik.', durationSec: 30 },
  { id: 'b11', language: 'id', aspect: '9:16', themeId: 'paper-history', title: 'Jalur Rempah Nusantara', brief: 'Perdagangan pala Banda hingga dikenal di Eropa abad 16.', durationSec: 45 },
  { id: 'b12', language: 'en', aspect: '16:9', themeId: 'corporate', title: 'Zero Trust Security', brief: 'Explain zero-trust network verification for IT managers.', durationSec: 45 },
  { id: 'b13', language: 'en', aspect: '9:16', themeId: 'kinetic-type', title: '5 CSS Grid Tricks', brief: 'Five concise CSS grid tips for responsive cards.', durationSec: 25 },
  { id: 'b14', language: 'en', aspect: '1:1', themeId: 'flat-2d', title: 'Hydration Science', brief: 'Why electrolytes matter after endurance running.', durationSec: 30 },
  { id: 'b15', language: 'en', aspect: '9:16', themeId: 'kids-cartoon', title: 'How Bees Pollinate', brief: 'Friendly cartoon tour of bees carrying pollen between flowers.', durationSec: 30 },
  { id: 'b16', language: 'id', aspect: '16:9', themeId: 'cinematic-story', title: 'Candi Borobudur', brief: 'Kisah arsitektur batu vulkanik Borobudur tanpa perekat.', durationSec: 50 },
  { id: 'b17', language: 'en', aspect: '4:5', themeId: 'infographic', title: 'Global Battery Supply', brief: 'Lithium vs sodium-ion cost curves from 2020 to 2026.', durationSec: 35 },
  { id: 'b18', language: 'id', aspect: '9:16', themeId: 'whiteboard', title: 'Teknik Pomodoro', brief: 'Cara kerja siklus 25 menit fokus dan 5 menit istirahat.', durationSec: 25 },
  { id: 'b19', language: 'en', aspect: '16:9', themeId: 'isometric-3d', title: 'Cloud Region Failover', brief: 'Multi-region database replication without downtime.', durationSec: 45 },
  { id: 'b20', language: 'id', aspect: '1:1', themeId: 'lowpoly-3d', title: 'Terumbu Karang', brief: 'Mengapa terumbu karang menjadi rumah 25% biota laut.', durationSec: 35 },
  { id: 'b21', language: 'en', aspect: '9:16', themeId: 'retro-neon', title: 'Synthwave Chords', brief: 'Classic 80s analog arpeggiator patterns explained fast.', durationSec: 25 },
  { id: 'b22', language: 'id', aspect: '9:16', themeId: 'paper-history', title: 'Sumpah Pemuda 1928', brief: 'Peran kongres pemuda menyatukan bahasa Indonesia.', durationSec: 40 },
  { id: 'b23', language: 'id', aspect: '16:9', themeId: 'flat-2d', title: 'Onboarding Pengguna Baru', brief: 'Panduan 3 langkah aktivasi produk SaaS.', durationSec: 30 },
  { id: 'b24', language: 'en', aspect: '9:16', themeId: 'kinetic-type', title: 'Deep Work Habits', brief: 'Eliminate notification switching to double output.', durationSec: 25 },
  { id: 'b25', language: 'id', aspect: '4:5', themeId: 'infographic', title: 'Tren Transportasi Listrik', brief: 'Adopsi bus listrik kota besar Asia Tenggara.', durationSec: 35 },
  { id: 'b26', language: 'en', aspect: '16:9', themeId: 'corporate', title: 'OKR Alignment Guide', brief: 'Connect company annual objectives to weekly team sprints.', durationSec: 45 },
  { id: 'b27', language: 'id', aspect: '9:16', themeId: 'kids-cartoon', title: 'Mengapa Bulan Mengikutimu', brief: 'Ilusi paralaks sederhana saat naik mobil malam hari.', durationSec: 30 },
  { id: 'b28', language: 'en', aspect: '1:1', themeId: 'whiteboard', title: 'Compound Learning', brief: 'How 15 minutes daily beats cramming before exams.', durationSec: 30 },
  { id: 'b29', language: 'id', aspect: '16:9', themeId: 'cinematic-story', title: 'Gunung Tambora 1815', brief: 'Letusan Tambora yang memicu tahun tanpa musim panas.', durationSec: 50 },
  { id: 'b30', language: 'en', aspect: '9:16', themeId: 'flat-2d', title: 'Keyboard Shortcuts Win', brief: 'Save 30 minutes a day using studio navigation keys.', durationSec: 20 },
];
