import { useTranslation } from 'react-i18next';

/** Kerangka layar sampai layar aslinya dibuat (T-058…T-062). Judul = satu-satunya `h1`. */
export function PlaceholderScreen({ titleKey }: { titleKey: string }) {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-3 p-8">
      <h1 className="font-display text-h1 text-ui-ink">{t(titleKey)}</h1>
      <p className="text-body text-ui-ink-2">{t('screen.comingSoon')}</p>
    </section>
  );
}
