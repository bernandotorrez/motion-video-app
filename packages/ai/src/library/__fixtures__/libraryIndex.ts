import type { LibraryItem } from '../types';

/**
 * Metadata contoh yang meniru bentuk pustaka nyata (T-154). BUKAN katalog produk: aset desainer menyusul, dan ID yang
 * dibaca prompt akan berasal dari pustaka tema, bukan dari berkas ini.
 */
export const SAMPLE_LIBRARY: readonly LibraryItem[] = [
  {
    id: 'cine/jong-ship', kind: 'prop', themeId: 'cinematic-story',
    tags: { id: ['kapal', 'kapal layar', 'jong', 'perahu', 'layar', 'sriwijaya', 'laut', 'nusantara'], en: ['ship', 'sailing ship', 'junk', 'boat', 'sail', 'srivijaya', 'sea'] },
    description: 'Kapal jong Nusantara dengan dua layar anyaman, tali, dan lambung kayu berpapan.',
    parts: [{ id: 'sail-front', motionHint: 'sway' }, { id: 'sail-back', motionHint: 'sway' }, { id: 'flag', motionHint: 'wave' }, { id: 'hull', motionHint: 'bob' }],
  },
  {
    id: 'sea-night', kind: 'kit', themeId: 'cinematic-story',
    // Kit ini dibuat untuk pelayaran malam, jadi desainer menandainya juga dengan kapal/ship.
    tags: { id: ['laut', 'malam', 'samudra', 'ombak', 'pelayaran', 'bulan', 'kapal'], en: ['sea', 'ocean', 'night', 'waves', 'voyage', 'moonlit', 'ship'] },
    description: 'Latar laut malam berlapis: langit berbintang, bulan, ombak jauh, ombak dekat, kabut tipis.',
    parts: [{ id: 'waves-far', motionHint: 'sway' }, { id: 'waves-near', motionHint: 'bob' }, { id: 'stars', motionHint: 'flicker' }],
  },
  {
    id: 'sea-day', kind: 'kit', themeId: 'cinematic-story',
    tags: { id: ['laut', 'siang', 'pantai', 'ombak'], en: ['sea', 'day', 'beach', 'waves'] },
    description: 'Latar laut siang cerah dengan awan dan cakrawala.',
  },
  {
    id: 'harbor-dusk', kind: 'kit', themeId: 'cinematic-story',
    tags: { id: ['pelabuhan', 'senja', 'dermaga', 'kapal'], en: ['harbor', 'dusk', 'dock', 'ships'] },
    description: 'Pelabuhan kuno saat senja dengan dermaga kayu dan tiang kapal.',
  },
  {
    id: 'cine/moon-glow', kind: 'prop', themeId: 'cinematic-story',
    tags: { id: ['bulan', 'malam', 'cahaya'], en: ['moon', 'night', 'glow'] },
    description: 'Bulan purnama dengan lingkar cahaya lembut.',
  },
  {
    id: 'cine/crown', kind: 'ornament', themeId: 'cinematic-story',
    tags: { id: ['mahkota', 'raja', 'kerajaan'], en: ['crown', 'king', 'royal'] },
    description: 'Mahkota emas dengan permata.',
  },
  {
    id: 'cine/deco-frame', kind: 'ornament', themeId: 'cinematic-story',
    tags: { id: ['bingkai', 'art deco'], en: ['frame', 'art deco', 'border'] },
    description: 'Bingkai art-deco tipis dengan animasi draw-on.',
  },
  {
    id: 'kids/sailboat', kind: 'prop', themeId: 'kids-cartoon',
    tags: { id: ['perahu', 'perahu layar', 'kapal', 'layar', 'laut'], en: ['sailboat', 'boat', 'sail', 'sea'] },
    description: 'Perahu layar kartun berwarna cerah dengan satu layar segitiga.',
    parts: [{ id: 'sail', motionHint: 'sway' }, { id: 'hull', motionHint: 'bob' }],
  },
  {
    id: 'kids/waves', kind: 'ornament', themeId: 'kids-cartoon',
    tags: { id: ['ombak', 'laut', 'air'], en: ['waves', 'sea', 'water'] },
    description: 'Ombak kartun bergulung.',
  },
  {
    id: 'shared/compass', kind: 'prop',
    tags: { id: ['kompas', 'navigasi', 'arah'], en: ['compass', 'navigation', 'direction'] },
    description: 'Kompas kuningan dengan jarum yang bisa berputar.',
    parts: [{ id: 'needle', motionHint: 'spin' }],
  },
  {
    id: 'cine/volcano', kind: 'kit', themeId: 'cinematic-story',
    tags: { id: ['gunung berapi', 'gunung', 'lava', 'letusan'], en: ['volcano', 'mountain', 'lava', 'eruption'] },
    description: 'Gunung berapi meletus dengan asap dan lava mengalir.',
  },
];
