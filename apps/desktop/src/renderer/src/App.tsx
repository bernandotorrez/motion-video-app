import { useMemo } from 'react';
import { I18nProvider } from '@gerak/ui';
import { useTranslation } from 'react-i18next';
import { RouterProvider } from 'react-router/dom';
import { useApplySettings } from './app/applySettings';
import { createAppRouter } from './app/routes';

/** Locale RAC mengikuti bahasa UI agar string internal komponen (tombol ComboBox, dll.) sama bahasanya. */
const RAC_LOCALE: Record<string, string> = { id: 'id-ID', en: 'en-US' };

export function App() {
  const { i18n } = useTranslation();
  const router = useMemo(() => createAppRouter(), []);
  useApplySettings();
  return (
    <I18nProvider locale={RAC_LOCALE[i18n.language] ?? 'id-ID'}>
      <RouterProvider router={router} />
    </I18nProvider>
  );
}
