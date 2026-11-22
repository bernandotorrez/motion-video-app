import { EmptyState } from '@gerak/ui';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function NotFoundScreen() {
  const { t } = useTranslation();
  return (
    <div className="p-8">
      <EmptyState
        title={t('notFound.title')}
        description={t('notFound.body')}
        headingLevel={2}
        action={
          <Link to="/" className="inline-flex h-10 items-center rounded-md border-2 border-ui-shadow-hard bg-ui-accent px-4 text-label font-semibold text-ui-on-accent shadow-[0_4px_0_var(--color-shadow-hard)] outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface">
            {t('notFound.back')}
          </Link>
        }
      />
    </div>
  );
}
