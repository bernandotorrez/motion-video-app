import { useTranslation } from 'react-i18next';
import type { CostEstimateDataType } from '@gerak/ipc-contract';
import { formatDate } from '../../i18n/format';
import { formatRupiah, minutesLabel } from '../../i18n/format';
import type { Locale } from '../../i18n';
import type { CostEstimateState } from '../../lib/useCostEstimate';

function timeText(t: ReturnType<typeof useTranslation>['t'], seconds: CostEstimateDataType['seconds']): string {
  const m = minutesLabel(seconds);
  if (m.kind === 'under') return t('estimate.underMinute');
  if (m.kind === 'single') return t('estimate.minutesSingle', { n: m.n });
  return t('estimate.minutesRange', { low: m.low, high: m.high });
}

/**
 * Baris perkiraan di panel opsi Beranda: "Perkiraan: ±Rp 1.200 token AI · ±2 menit" (docs/06 §4.3).
 * Selalu ditulis sebagai perkiraan, dengan kisaran dan tanggal harga; model tanpa harga tidak pernah ditulis "Rp 0".
 */
export function CostEstimateLine({ state }: { state: CostEstimateState }) {
  const { t, i18n } = useTranslation();
  const estimate = state.estimate;

  if (!estimate) {
    return (
      <p className="text-small text-ui-ink-2" aria-live="polite">
        {t(state.status === 'error' ? 'estimate.error' : 'estimate.loading')}
      </p>
    );
  }

  const time = timeText(t, estimate.seconds);
  const date = formatDate(new Date(`${estimate.priceUpdated}T00:00:00`), i18n.language as Locale, { dateStyle: 'medium' });
  return (
    <div className="text-small text-ui-ink-2" aria-live="polite" aria-busy={state.status === 'loading'} data-gk-estimate={state.status}>
      <p>{estimate.idr ? t('estimate.line', { cost: formatRupiah(estimate.idr.expected), time }) : t('estimate.lineNoPrice', { time })}</p>
      {estimate.idr ? (
        <p>
          {t('estimate.range', { low: formatRupiah(estimate.idr.low), high: formatRupiah(estimate.idr.high) })} · {t('estimate.priceDate', { date })}
        </p>
      ) : null}
    </div>
  );
}
