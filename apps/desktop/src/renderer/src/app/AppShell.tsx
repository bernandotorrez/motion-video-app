import { IconButton, ToastRegion, Tooltip } from '@gerak/ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation, useMatches } from 'react-router';
import { NAV_ITEMS, type NavItem } from './navItems';
import type { RouteHandle } from './routes';
import { OfflineBanner } from './OfflineBanner';
import { RenderQueuePanel } from './export/RenderQueuePanel';
import { uiStore, useUiState } from './uiStore';

/** Judul layar dari rute terdalam yang punya `handle.titleKey`. */
function useScreenTitleKey(): string | undefined {
  const matches = useMatches();
  for (let i = matches.length - 1; i >= 0; i--) {
    const handle = matches[i]?.handle as Partial<RouteHandle> | undefined;
    if (handle?.titleKey) return handle.titleKey;
  }
  return undefined;
}

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `flex h-11 items-center gap-3 rounded-md border-2 px-3 text-label font-semibold outline-none ` +
  `focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface ` +
  (isActive ? 'border-ui-accent bg-ui-overlay text-ui-ink' : 'border-transparent text-ui-ink-2 hover:bg-ui-overlay hover:text-ui-ink');

function RailLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const { t } = useTranslation();
  return (
    <li>
      <NavLink to={item.path} end={item.path === '/'} className={linkClass} title={collapsed ? t(item.labelKey) : undefined}>
        <span aria-hidden="true">{item.icon}</span>
        {/* Rail ciut: label tetap ada untuk pembaca layar (nama aksesibel link). */}
        <span className={collapsed ? 'sr-only' : ''}>{t(item.labelKey)}</span>
      </NavLink>
    </li>
  );
}

const Chevron = ({ left }: { left: boolean }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={left ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} />
  </svg>
);

/**
 * Kerangka aplikasi: skip link → `header` → `nav` (rail) → `main`. Judul jendela mengikuti layar; setelah berpindah
 * layar fokus dipindah ke judul layar dan nama layar diumumkan lewat live region (WCAG 2.4.3 / 4.1.3).
 */
export function AppShell() {
  const { t } = useTranslation();
  const location = useLocation();
  const titleKey = useScreenTitleKey();
  const { railCollapsed } = useUiState();
  const main = useRef<HTMLElement>(null);
  const first = useRef(true);
  const [announcement, setAnnouncement] = useState('');
  const title = titleKey ? t(titleKey) : '';

  // Judul jendela (Electron memakai document.title) = "Layar · Gerak Studio".
  useEffect(() => {
    document.title = title ? `${title} · ${t('app.title')}` : t('app.title');
  }, [title, t]);

  // Pindah layar (bukan muatan pertama): fokus ke h1 layar + umumkan.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const heading = main.current?.querySelector<HTMLElement>('h1, h2');
    const target = heading ?? main.current;
    if (target) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
    setAnnouncement(title ? t('a11y.opened', { title }) : '');
    // Hanya kunci lokasi: judul berganti bersama lokasi.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  const top = NAV_ITEMS.filter((i) => !i.bottom);
  const bottom = NAV_ITEMS.filter((i) => i.bottom);

  return (
    <div className="flex h-screen flex-col">
      <a
        href="#main"
        onClick={(e) => {
          // Hash router memakai fragmen URL; jangan biarkan tautan ini mengubah rute.
          e.preventDefault();
          main.current?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[70] focus:rounded-md focus:border-2 focus:border-ui-shadow-hard focus:bg-ui-accent focus:px-4 focus:py-2 focus:text-label focus:font-semibold focus:text-ui-on-accent"
      >
        {t('a11y.skipToMain')}
      </a>
      <header className="flex h-12 shrink-0 items-center justify-between border-b-2 border-ui-line bg-ui-surface px-4">
        <p className="font-display text-h3 text-ui-ink">{t('app.title')}</p>
        <div id="shell-status" className="text-caption text-ui-ink-2" />
      </header>
      <OfflineBanner />
      <div className="flex min-h-0 flex-1">
        <nav aria-label={t('nav.primary')} className={`flex shrink-0 flex-col justify-between gap-4 border-r-2 border-ui-line bg-ui-surface p-3 ${railCollapsed ? 'w-[76px]' : 'w-56'}`}>
          <ul className="flex flex-col gap-1">
            {top.map((item) => (
              <RailLink key={item.id} item={item} collapsed={railCollapsed} />
            ))}
          </ul>
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-1">
              {bottom.map((item) => (
                <RailLink key={item.id} item={item} collapsed={railCollapsed} />
              ))}
            </ul>
            <Tooltip content={railCollapsed ? t('nav.expand') : t('nav.collapse')}>
              <IconButton
                aria-label={railCollapsed ? t('nav.expand') : t('nav.collapse')}
                icon={<Chevron left={!railCollapsed} />}
                noTooltip
                onPress={() => uiStore.set({ railCollapsed: !railCollapsed })}
              />
            </Tooltip>
          </div>
        </nav>
        <main id="main" ref={main} tabIndex={-1} className="relative min-w-0 flex-1 overflow-auto outline-none">
          <Outlet />
        </main>
      </div>
      <div role="status" className="sr-only">
        {announcement}
      </div>
      <ToastRegion aria-label={t('toast.region')} closeLabel={t('toast.close')} />
      <RenderQueuePanel />
    </div>
  );
}
