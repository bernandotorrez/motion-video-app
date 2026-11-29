// Builds the five Indonesian banners (1920×1080) for Gerak Studio from the Indonesian demo videos.
// Frames are captured straight from each video's HTML (seek + screenshot) using the current
// studio.js, so subtitles carry the word-spacing fix that the already-rendered MP4s lack.
// Usage: node scripts/make-banners.mjs [filter] [--portrait]
//   landscape 1920×1080 → landing/banners/0N-<name>.png
//   portrait  1080×1920 → landing/banners/portrait/0N-<name>.png (kept inside Stories safe zones)
// Needs Chromium via playwright-core (landing devDependency) and internet for Google Fonts.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const HERE = dirname(fileURLToPath(import.meta.url));
const PORTRAIT = process.argv.includes('--portrait');
const OUT = join(HERE, '..', 'banners', ...(PORTRAIT ? ['portrait'] : []));
const STUDIO_JS = process.env.STUDIO_JS ?? join(homedir(), 'Documents/gerak-studio-motion/skills/gerak-motion/lib/studio.js');
const DOCS = join(homedir(), 'Documents');
const PROJECTS = {
  bulan: join(DOCS, 'motion-video-app/gerak-videos/kenapa-bulan-ikut-kita'),
  langit: join(DOCS, 'coba_video/gerak-videos/langit-biru'),
  surya: join(DOCS, 'coba_video/gerak-videos/panel-surya'),
  ev: join(DOCS, 'coba_video/gerak-videos/cara-kerja-ev'),
};
// name → [project, seconds]
const FRAMES = {
  'bulan-1': ['bulan', 4.6], 'bulan-2': ['bulan', 8.6], 'bulan-3': ['bulan', 16],
  'langit-1': ['langit', 2.6], 'langit-2': ['langit', 12], 'langit-3': ['langit', 27],
  'surya-1': ['surya', 3], 'surya-2': ['surya', 22],
  'ev-1': ['ev', 12], 'ev-2': ['ev', 28],
  'evq-1': ['ev', 5], 'evq-2': ['ev', 12.5], 'evq-3': ['ev', 20.5], 'evq-4': ['ev', 28.5], 'evq-5': ['ev', 44.5],
};

const browser = await chromium.launch();
const work = mkdtempSync(join(tmpdir(), 'gerak-banners-'));
const frames = {};
try {
  for (const [key, dir] of Object.entries(PROJECTS)) {
    const copy = join(work, key);
    cpSync(dir, copy, { recursive: true, filter: (p) => !/\.(mp4|mp3|wav)$|\/(audio|qa|qa2)(\/|$)/.test(p) });
    cpSync(STUDIO_JS, join(copy, 'studio.js'));
  }
  const shot = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 0.7 });
  const byProject = {};
  for (const [name, [proj, t]] of Object.entries(FRAMES)) (byProject[proj] ??= []).push([name, t]);
  for (const [proj, list] of Object.entries(byProject)) {
    await shot.goto(`file://${join(work, proj, 'index.html')}?capture=1`, { waitUntil: 'load' });
    await shot.evaluate(() => window.__GERAK_READY__);
    for (const [name, t] of list) {
      await shot.evaluate((x) => window.__GERAK_SEEK__(x), t);
      await shot.waitForTimeout(150);
      frames[name] = `data:image/png;base64,${(await shot.screenshot({ type: 'png' })).toString('base64')}`;
    }
  }
} finally {
  rmSync(work, { recursive: true, force: true });
}

const logo = readFileSync(join(HERE, '..', 'public', 'favicon.svg'), 'utf8').replace('<svg ', '<svg class="logo" ');
const CSS = `
  @import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Nunito:wght@600;700;800&family=Gochi+Hand&display=swap');
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:1920px;height:1080px;overflow:hidden;font-family:Nunito,sans-serif;color:#FFF6E8;
    background:radial-gradient(900px 600px at 78% 40%,rgba(174,162,255,.22),transparent 60%),
               radial-gradient(700px 500px at 8% 0%,rgba(255,154,82,.14),transparent 60%),
               linear-gradient(160deg,#0B0D29,#191C4D 70%,#252A68)}
  .stars{position:absolute;inset:0;background-image:radial-gradient(2px 2px at 12% 18%,#fff8 50%,transparent 51%),radial-gradient(2px 2px at 34% 72%,#fff6 50%,transparent 51%),radial-gradient(1.5px 1.5px at 58% 12%,#fff8 50%,transparent 51%),radial-gradient(2px 2px at 86% 64%,#fff6 50%,transparent 51%),radial-gradient(1.5px 1.5px at 70% 88%,#fff6 50%,transparent 51%),radial-gradient(2px 2px at 22% 90%,#fff5 50%,transparent 51%),radial-gradient(1.5px 1.5px at 94% 22%,#fff8 50%,transparent 51%)}
  .brand{position:absolute;left:96px;top:72px;display:flex;align-items:center;gap:18px;font-family:Fredoka;font-weight:700;font-size:34px}
  .brand .logo{width:64px;height:64px;border-radius:16px}
  .brand span{color:#FFD9A8}
  h1{font-family:Fredoka;font-weight:700;font-size:84px;line-height:1.04;letter-spacing:-.01em}
  .pill{display:inline-block;padding:0 .22em .04em;border-radius:.3em;background:#FFBE5C;color:#1B1840;transform:rotate(-1.5deg);box-shadow:0 .1em 0 #D86A24}
  .pill.mint{background:#7FE3C6;box-shadow:0 .1em 0 #2F9D80}
  .pill.pink{background:#FF8FB1;box-shadow:0 .1em 0 #C24F79}
  .lead{margin-top:28px;font-size:32px;line-height:1.45;color:#C8C9F0;font-weight:600}
  .hand{font-family:'Gochi Hand';color:#7FE3C6;font-size:40px;margin-top:22px;transform:rotate(-2deg);display:inline-block}
  .phone{position:absolute;aspect-ratio:9/16;padding:10px;border-radius:40px;background:#0B0D29;box-shadow:0 0 0 2px #343A86,0 40px 80px -30px rgba(0,0,0,.7)}
  .phone img{width:100%;height:100%;object-fit:cover;border-radius:30px;display:block}
  .tag{position:absolute;padding:8px 18px;border-radius:999px;font-weight:800;font-size:24px;color:#1B1840;box-shadow:0 5px 0 rgba(11,13,41,.45)}
  .chips{display:flex;flex-wrap:wrap;gap:12px;margin-top:30px}
  .chip{padding:8px 18px;border-radius:999px;border:2px solid #FFD9A8;color:#FFD9A8;font-weight:800;font-size:24px}`;

// Portrait overrides: 1080×1920, brand and copy centred, content kept clear of the Stories
// top (≈250px) and bottom (≈300px) UI.
const PCSS = `
  body{width:1080px;height:1920px}
  .brand{left:0;right:0;top:210px;justify-content:center;font-size:40px}
  .brand .logo{width:72px;height:72px;border-radius:19px}
  h1{font-size:96px;text-align:center}
  .lead{font-size:38px;text-align:center;margin-top:30px}
  .hand{font-size:50px}
  .chips{justify-content:center}
  .chip{font-size:28px;padding:10px 22px}
  .tag{font-size:30px;padding:10px 22px}
  .lab{position:absolute;text-align:center;font-weight:800;font-size:27px;color:#FFD9A8;font-family:Fredoka}
  .step{position:absolute;left:90px;right:90px;height:116px;border-radius:30px;background:#252A68;border:3px solid #343A86;display:flex;align-items:center;gap:26px;padding:0 34px;font-size:38px;font-weight:700;font-family:Fredoka}
  .step b{width:62px;height:62px;border-radius:50%;background:#7FE3C6;color:#1B1840;display:grid;place-items:center;font-size:36px}`;

const page = (body) =>
  `<!doctype html><html lang="id"><head><meta charset="utf-8"><style>${CSS}${PORTRAIT ? PCSS : ''}</style></head><body><div class="stars"></div>
  <div class="brand">${logo}Gerak <span>Studio</span></div>${body}</body></html>`;
const phone = (frame, x, y, rot, w = 300) =>
  `<div class="phone" style="left:${x}px;top:${y}px;width:${w}px;transform:rotate(${rot}deg)"><img src="${frames[frame]}"></div>`;

const LANDSCAPE = [
  {
    name: '01-satu-kalimat-jadi-video',
    html: () =>
      page(`<div style="position:absolute;left:96px;top:250px;width:820px">
        <h1>Ketik satu kalimat.<br>Jadi <span class="pill">video animasi</span><br>explainer.</h1>
        <p class="lead">AI menulis naskah, menggambar adegan, mengisi suara narator, lalu memasang subtitle dan musik, dan langsung dirender jadi MP4.</p>
        <span class="hand">kamu yang cerita, Geri yang gerakin</span></div>
        ${phone('bulan-1', 1010, 170, -6)}${phone('ev-1', 1320, 120, 2)}${phone('langit-1', 1590, 210, 7, 280)}`),
  },
  {
    name: '02-suara-gratis-subtitle',
    html: () =>
      page(`<div style="position:absolute;left:96px;top:270px;width:860px">
        <h1>Suara gratis &amp;<br>subtitle <span class="pill mint">kata demi kata</span></h1>
        <p class="lead">Suara neural Bahasa Indonesia bawaan, tanpa API key. Kata yang sedang diucapkan menyala di layar, ala TikTok.</p>
        <div class="chips"><span class="chip">Indonesia</span><span class="chip">Pria &amp; Wanita</span><span class="chip">English</span><span class="chip">Gemini TTS</span><span class="chip">ElevenLabs</span></div></div>
        ${phone('bulan-2', 1150, 110, -3, 360)}${phone('surya-2', 1530, 190, 5, 320)}
        <span class="tag" style="left:1040px;top:720px;background:#7FE3C6;transform:rotate(-5deg)">Suara gratis</span>
        <span class="tag" style="left:1560px;top:120px;background:#FFBE5C;transform:rotate(6deg)">Subtitle 2 warna</span>`),
  },
  {
    name: '03-enam-gaya-visual',
    html: () =>
      page(`<div style="position:absolute;left:96px;top:190px;width:1728px;text-align:center">
        <h1>Enam <span class="pill pink">gaya visual</span> studio</h1>
        <p class="lead">2D Explainer · Isometrik 3D · Blueprint Teknis · Dokumenter Lukis · Kartun Potongan Kertas · Infografis</p></div>
        ${phone('langit-2', 250, 440, -4, 270)}${phone('surya-1', 640, 420, 2, 270)}${phone('ev-2', 1030, 420, -2, 270)}${phone('bulan-3', 1420, 440, 4, 270)}`),
  },
  {
    name: '04-wizard-satu-per-satu',
    html: () =>
      page(`<div style="position:absolute;left:96px;top:250px;width:820px">
        <h1>Wizard satu per satu.<br>Atau cukup bilang <span class="pill">"Gas"</span></h1>
        <p class="lead">Pilih gaya, ukuran, durasi, suara, subtitle, musik, dan efek satu per satu, atau pakai rekomendasi otomatis.</p></div>
        <div style="position:absolute;left:1000px;top:200px;width:800px;display:grid;gap:22px">
          <div style="justify-self:end;max-width:640px;padding:22px 28px;border-radius:26px 26px 6px 26px;background:#343A86;font-size:30px;font-weight:700">bikinin video 30 detik kenapa langit biru</div>
          <div style="padding:26px 30px;border-radius:26px 26px 26px 6px;background:#FFF8EE;color:#1B1840">
            <div style="font-weight:800;color:#B95418;font-size:24px">Langkah 1/8 · Gaya visual</div>
            <div style="display:grid;gap:12px;margin-top:16px;font-size:27px;font-weight:700">
              <div style="padding:12px 18px;border-radius:14px;background:#FFBE5C;box-shadow:0 4px 0 #D86A24">Animasi 2D Explainer (Rekomendasi)</div>
              <div style="padding:12px 18px;border-radius:14px;background:#FDEDD6">Animasi Isometrik 3D</div>
              <div style="padding:12px 18px;border-radius:14px;background:#FDEDD6">Blueprint Teknis</div>
              <div style="padding:12px 18px;border-radius:14px;background:#FDEDD6">Infografis &amp; Data Modern</div>
            </div></div>
          <div style="justify-self:end;padding:18px 26px;border-radius:26px 26px 6px 26px;background:#343A86;font-size:30px;font-weight:800">Gas</div>
        </div>`),
  },
  {
    name: '05-dicek-lalu-dirender',
    html: () =>
      page(`<div style="position:absolute;left:96px;top:170px;width:1728px">
        <h1>Dicek frame demi frame, <span class="pill mint">baru dirender</span></h1>
        <p class="lead">Sebelum export, skill memotret setiap adegan dan memperbaiki teks terpotong atau layar kosong. Hasilnya MP4 1080p 30 fps dalam rasio 9:16, 16:9, atau 1:1.</p></div>
        ${['evq-1', 'evq-2', 'evq-3', 'evq-4', 'evq-5'].map((f, i) => phone(f, 120 + i * 345, 470, 0, 300)).join('')}`),
  },
];

const lab = (text, x, y, w) => `<div class="lab" style="left:${x}px;top:${y}px;width:${w}px">${text}</div>`;
const PORTRAIT_SHOTS = [
  {
    name: '01-satu-kalimat-jadi-video',
    html: () =>
      page(`<div style="position:absolute;left:70px;right:70px;top:330px">
        <h1>Ketik satu kalimat.<br>Jadi <span class="pill">video animasi</span> explainer.</h1>
        <p class="lead">AI menulis naskah, menggambar adegan, mengisi suara narator, dan memasang subtitle dan musik.</p>
        <div style="text-align:center"><span class="hand">kamu yang cerita, Geri yang gerakin</span></div></div>
        ${phone('bulan-1', 60, 1010, -6, 330)}${phone('ev-1', 350, 960, 0, 380)}${phone('langit-1', 690, 1020, 7, 330)}`),
  },
  {
    name: '02-suara-gratis-subtitle',
    html: () =>
      page(`<div style="position:absolute;left:70px;right:70px;top:330px">
        <h1>Suara gratis &amp;<br>subtitle <span class="pill mint">kata demi kata</span></h1>
        <p class="lead">Suara neural Bahasa Indonesia bawaan, tanpa API key. Kata yang diucapkan menyala di layar, ala TikTok.</p>
        <div class="chips"><span class="chip">Indonesia</span><span class="chip">Pria &amp; Wanita</span><span class="chip">English</span><span class="chip">Gemini TTS</span><span class="chip">ElevenLabs</span></div></div>
        ${phone('bulan-2', 130, 1000, -4, 390)}${phone('surya-2', 570, 1040, 5, 370)}
        <span class="tag" style="left:110px;top:925px;background:#7FE3C6;transform:rotate(-6deg)">Suara gratis</span>
        <span class="tag" style="left:690px;top:960px;background:#FFBE5C;transform:rotate(6deg)">Subtitle 2 warna</span>`),
  },
  {
    name: '03-enam-gaya-visual',
    html: () =>
      page(`<div style="position:absolute;left:70px;right:70px;top:330px">
        <h1>Enam <span class="pill pink">gaya visual</span> studio</h1>
        <p class="lead">2D Explainer · Isometrik 3D · Blueprint Teknis · Dokumenter Lukis · Kartun Potongan Kertas · Infografis</p></div>
        ${phone('langit-2', 36, 960, -3, 232)}${phone('surya-1', 290, 940, 2, 232)}${phone('ev-2', 544, 960, -2, 232)}${phone('bulan-3', 798, 940, 3, 232)}
        ${lab('2D Explainer', 26, 1440, 252)}${lab('Kartun Cerah', 280, 1420, 252)}${lab('Blueprint', 534, 1440, 252)}${lab('Diagram', 788, 1420, 252)}`),
  },
  {
    name: '04-wizard-satu-per-satu',
    html: () =>
      page(`<div style="position:absolute;left:70px;right:70px;top:330px">
        <h1>Wizard satu per satu.<br>Atau cukup bilang <span class="pill">"Gas"</span></h1>
        <p class="lead">Pilih gaya, ukuran, durasi, suara, subtitle, musik, dan efek satu per satu, atau pakai rekomendasi otomatis.</p></div>
        <div style="position:absolute;left:70px;right:70px;top:880px;display:grid;gap:26px">
          <div style="justify-self:end;max-width:800px;padding:28px 34px;border-radius:32px 32px 8px 32px;background:#343A86;font-size:38px;font-weight:700">bikinin video 30 detik kenapa langit biru</div>
          <div style="padding:34px 38px;border-radius:32px 32px 32px 8px;background:#FFF8EE;color:#1B1840">
            <div style="font-weight:800;color:#B95418;font-size:30px">Langkah 1/8 · Gaya visual</div>
            <div style="display:grid;gap:14px;margin-top:20px;font-size:34px;font-weight:700">
              <div style="padding:16px 24px;border-radius:18px;background:#FFBE5C;box-shadow:0 5px 0 #D86A24">Animasi 2D Explainer (Rekomendasi)</div>
              <div style="padding:16px 24px;border-radius:18px;background:#FDEDD6">Animasi Isometrik 3D</div>
              <div style="padding:16px 24px;border-radius:18px;background:#FDEDD6">Blueprint Teknis</div>
              <div style="padding:16px 24px;border-radius:18px;background:#FDEDD6">Infografis &amp; Data Modern</div>
            </div></div>
          <div style="justify-self:end;padding:22px 34px;border-radius:32px 32px 8px 32px;background:#343A86;font-size:38px;font-weight:800">Gas</div>
        </div>`),
  },
  {
    name: '05-dicek-lalu-dirender',
    html: () =>
      page(`<div style="position:absolute;left:70px;right:70px;top:330px">
        <h1>Dicek frame demi frame, <span class="pill mint">baru dirender</span></h1>
        <p class="lead">Sebelum export, skill memotret setiap adegan dan memperbaikinya kalau perlu.</p></div>
        ${['evq-1', 'evq-2', 'evq-3', 'evq-4', 'evq-5'].map((f, i) => phone(f, 39 + i * 204, 880, 0, 186)).join('')}
        <div class="step" style="top:1300px"><b>1</b>Potret setiap adegan</div>
        <div class="step" style="top:1434px"><b>2</b>Perbaiki teks terpotong &amp; layar kosong</div>`),
  },
];
const SHOTS = PORTRAIT ? PORTRAIT_SHOTS : LANDSCAPE;

mkdirSync(OUT, { recursive: true });
const tab = await browser.newPage({ viewport: PORTRAIT ? { width: 1080, height: 1920 } : { width: 1920, height: 1080 } });
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
for (const shot of SHOTS) {
  if (only && !shot.name.includes(only)) continue;
  await tab.setContent(shot.html(), { waitUntil: 'networkidle' });
  await tab.evaluate(() => document.fonts.ready);
  await tab.screenshot({ path: join(OUT, `${shot.name}.png`) });
  console.log(`✓ ${PORTRAIT ? 'banners/portrait' : 'banners'}/${shot.name}.png`);
}
await browser.close();
