import { Button, EmptyState } from '@gerak/ui';
import { useTranslation } from 'react-i18next';

/** Batas galat per layar: satu layar rusak tidak menjatuhkan seluruh aplikasi, dan pekerjaan tersimpan di disk tetap aman. */
export function RouteError() {
  const { t } = useTranslation();
  return (
    <div className="p-8" role="alert">
      <EmptyState
        title={t('routeError.title')}
        description={t('routeError.body')}
        action={
          <Button variant="primary" onPress={() => window.location.reload()}>
            {t('routeError.reload')}
          </Button>
        }
      />
    </div>
  );
}
