import type { ReactNode } from 'react';

export interface NavItem {
  id: string;
  path: string;
  /** Kunci i18n label rail dan judul layar. */
  labelKey: string;
  icon: ReactNode;
  /** Item di dasar rail (Pengaturan). */
  bottom?: boolean;
}

const icon = (d: string) => (
  <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** Rail navigasi (docs/06 §2). `labelKey` yang sama dipakai judul jendela dan pengumuman layar. */
export const NAV_ITEMS: readonly NavItem[] = [
  { id: 'home', path: '/', labelKey: 'nav.home', icon: icon('M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10') },
  { id: 'projects', path: '/projects', labelKey: 'nav.projects', icon: icon('M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z') },
  { id: 'themes', path: '/themes', labelKey: 'nav.themes', icon: icon('M12 3a9 9 0 1 0 0 18c1.500 0 2-1 2-2 0-1.500-1-1.500-1-3s1-2 3-2h2a3 3 0 0 0 3-3c0-4.500-4-8-9-8z') },
  { id: 'brand-kit', path: '/brand-kit', labelKey: 'nav.brandKit', icon: icon('M5 4h14v6H5zM5 14h6v6H5zM15 14h4v6h-4z') },
  { id: 'academy', path: '/academy', labelKey: 'nav.academy', icon: icon('M2 9 12 4l10 5-10 5zM6 11.500V16c0 1.500 3 3 6 3s6-1.500 6-3v-4.500') },
  { id: 'plans', path: '/plans', labelKey: 'nav.plans', icon: icon('M12 3l2.500 5.500 6 .8-4.400 4.100 1.100 5.900L12 16.500 6.800 19.300l1.100-5.900L3.500 9.300l6-.8z') },
  { id: 'settings', path: '/settings', labelKey: 'nav.settings', icon: icon('M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-3.500-2.200.8a7 7 0 0 0-1.800-1L14.500 5h-4l-.5 2.300a7 7 0 0 0-1.800 1L6 7.500 4 11l2 1a7 7 0 0 0 0 2l-2 1 2 3.500 2.200-.8a7 7 0 0 0 1.800 1l.5 2.300h4l.5-2.300a7 7 0 0 0 1.800-1l2.200.8 2-3.500-2-1a7 7 0 0 0 0-2z'), bottom: true },
];
