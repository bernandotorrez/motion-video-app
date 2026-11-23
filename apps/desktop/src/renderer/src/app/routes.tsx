import { createHashRouter, createMemoryRouter, Outlet, type RouteObject } from 'react-router';
import { AppShell } from './AppShell';
import { NAV_ITEMS } from './navItems';
import { OnboardingGate } from './OnboardingGate';
import { OnboardingScreen } from './onboarding/OnboardingScreen';
import { HomeScreen } from './home/HomeScreen';
import { ProjectsScreen } from './projects/ProjectsScreen';
import { SettingsScreen } from './settings/SettingsScreen';
import { StoryboardScreen } from './storyboard/StoryboardScreen';
import { StudioScreen } from './studio/StudioScreen';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { RouteError } from './screens/RouteError';
import { ThemesScreen } from './themes/ThemesScreen';
import { BrandKitScreen } from './brandKit/BrandKitScreen';
import { AcademyScreen } from './academy/AcademyScreen';

/** `handle.titleKey` = kunci i18n judul layar (judul jendela, pengumuman pembaca layar). */
export interface RouteHandle {
  titleKey: string;
}

export interface AppRoutesOptions {
  /** `false` melewati gerbang onboarding (tes kerangka aplikasi tanpa IPC). */
  onboarding?: boolean;
}

export function appRoutes({ onboarding = true }: AppRoutesOptions = {}): RouteObject[] {
  const screens: RouteObject[] = NAV_ITEMS.map((item): RouteObject => {
    const handle: RouteHandle = { titleKey: item.labelKey };
    if (item.path === '/') return { index: true, element: <HomeScreen />, handle };
    if (item.path === '/projects') return { path: 'projects', element: <ProjectsScreen />, handle };
    if (item.path === '/themes') return { path: 'themes', element: <ThemesScreen />, handle };
    if (item.path === '/brand-kit') return { path: 'brand-kit', element: <BrandKitScreen />, handle };
    if (item.path === '/academy') return { path: 'academy', element: <AcademyScreen />, handle };
    if (item.path === '/settings') return { path: 'settings', element: <SettingsScreen />, handle };
    return { path: item.path.slice(1), element: <PlaceholderScreen titleKey={item.labelKey} />, handle };
  });
  return [
    {
      path: '/',
      element: onboarding ? <OnboardingGate /> : <Outlet />,
      errorElement: <RouteError />,
      children: [
        // Layar penuh tanpa rail: kerangka aplikasi baru muncul setelah onboarding.
        ...(onboarding ? [{ path: 'onboarding', element: <OnboardingScreen /> } satisfies RouteObject] : []),
        {
          element: <AppShell />,
          children: [
            ...screens,
            // Alur proyek: layarnya dibuat di T-060 (Storyboard) dan T-066 (Studio); sementara kerangka.
            { path: 'project/:id/storyboard', element: <StoryboardScreen />, handle: { titleKey: 'screen.storyboard.title' } satisfies RouteHandle },
            { path: 'project/:id/studio', element: <StudioScreen />, handle: { titleKey: 'screen.studio.title' } satisfies RouteHandle },
            { path: '*', element: <NotFoundScreen />, handle: { titleKey: 'notFound.title' } satisfies RouteHandle },
          ],
        },
      ],
    },
  ];
}

/** Hash router: aplikasi dimuat dari `file://` di produksi, jadi path murni tidak bisa dimuat ulang. */
export const createAppRouter = () => createHashRouter(appRoutes());
/** Untuk tes dan story: riwayat di memori. */
export const createTestRouter = (initialEntries: string[] = ['/'], options: AppRoutesOptions = { onboarding: false }) => createMemoryRouter(appRoutes(options), { initialEntries });
