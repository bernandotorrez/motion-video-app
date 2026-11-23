import { useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';

const subscribeOnline = (cb: () => void) => {
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
};

const getOnline = () => (typeof navigator === 'undefined' ? true : navigator.onLine);

/** Banner offline global (T-082): memberitahu jeda AI awan sambil memandu edit Studio & ekspor FFmpeg lokal. */
export function OfflineBanner() {
  const { t } = useTranslation();
  const online = useSyncExternalStore(subscribeOnline, getOnline, () => true);

  if (online) return null;
  return (
    <div
      role="status"
      data-testid="offline-banner"
      className="border-b-2 border-ui-warning bg-ui-overlay px-4 py-2 text-caption font-semibold text-ui-ink"
    >
      {t('offline.banner')}
    </div>
  );
}
