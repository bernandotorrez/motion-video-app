import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, Outlet, useLocation } from 'react-router';
import { invoke } from '../lib/api';
import { useSettings } from '../lib/useSettings';

/**
 * Gerbang rute (docs/06 §3.1): onboarding hanya untuk pengguna yang belum menyelesaikannya DAN belum punya key.
 * Pengguna yang sudah punya key (mis. dari versi lain) langsung ke aplikasi. Selama status dimuat, tidak ada layar
 * yang berkedip: hanya pesan status singkat.
 */
export function OnboardingGate() {
  const { t } = useTranslation();
  const { settings } = useSettings();
  const { pathname } = useLocation();
  const [hasKey, setHasKey] = useState<boolean | undefined>();

  useEffect(() => {
    let alive = true;
    void invoke('secrets:has', { ref: 'anthropic' }).then(
      (v) => alive && setHasKey(v),
      () => alive && setHasKey(false),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (settings === undefined || hasKey === undefined) {
    return (
      <div role="status" aria-busy="true" className="flex min-h-screen items-center justify-center text-body text-ui-ink-2">
        {t('onboarding.loading')}
      </div>
    );
  }
  const needs = !settings.onboardingCompleted && !hasKey;
  if (needs && pathname !== '/onboarding') return <Navigate to="/onboarding" replace />;
  // Selesai/punya key tetapi membuka /onboarding langsung (mis. riwayat): kembali ke Beranda.
  if (!needs && pathname === '/onboarding') return <Navigate to="/" replace />;
  return <Outlet />;
}
