// Single source for brand facts, price and the checkout link on the landing page.
// The checkout URL lives only in COMMERCE below (buy button + Offer schema read it); never inline it.
// Note: the desktop app's own COMMERCE (packages/config, docs/08-TASKS.md T-175) is a separate file.
export const SITE = {
  name: 'Gerak Studio',
  url: 'https://gerakstudio.web.id',
  locale: 'id_ID',
  lang: 'id',
  title: 'Gerak Studio: Bikin Video Animasi Explainer Pakai AI, Sekali Bayar Rp149rb',
  description:
    'Ketik satu kalimat, jadi video motion graphic MP4 siap upload ke TikTok, Reels & Shorts. Narasi suara Bahasa Indonesia gratis, subtitle & musik otomatis. Sekali bayar Rp149rb.',
  ogImage: '/og-image.png',
  publishedAt: '2026-11-29',
} as const;

// Showcase videos live in the R2 bucket `gerak-studio-motion`, not in /public, and the page loads
// them straight from the bucket's custom domain, so no Worker runs for video traffic. The Worker
// (worker/index.js) still serves /<name>.mp4 on the site domain, so old links keep working.
// unduh.gerakstudio.web.id is the same bucket, kept for the customer zip download.
// Absolute so `astro dev` and the VideoObject schema both resolve to the live files.
export const MEDIA = {
  videoBase: 'https://media.gerakstudio.web.id',
} as const;

export const videoUrl = (slug: string) => `${MEDIA.videoBase}/${slug}.mp4`;

// Google Tag Manager container; GA4 and any other tags are configured inside GTM, not here.
export const ANALYTICS = {
  gtmId: 'GTM-T593TDBB',
} as const;

export const PRICE = {
  amount: 149000,
  currency: 'IDR',
  short: 'Rp149rb',
  full: 'Rp149.000',
  refundDays: 7,
  updateMonths: 12,
} as const;

export const COMMERCE = {
  provider: 'lynk',
  checkoutUrl: 'https://lynk.id/ben-yt-ai/xxe799jp8qe9',
  checkoutUrlIsPlaceholder: false,
} as const;

export const NAV = [
  { href: '#contoh', label: 'Contoh Video' },
  { href: '#cara-kerja', label: 'Cara Kerja' },
  { href: '#fitur', label: 'Fitur' },
  { href: '#harga', label: 'Harga' },
  { href: '#faq', label: 'FAQ' },
] as const;
