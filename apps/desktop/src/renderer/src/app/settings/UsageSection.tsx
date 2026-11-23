import type { UsageSummaryResultData } from '@gerak/ipc-contract';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';

const USD_TO_IDR = 15_800;

/** Tabel ringkasan pemakaian token & perkiraan biaya dari SQLite `usage` (T-083). */
export function UsageSection() {
  const { t } = useTranslation();
  const [data, setData] = useState<UsageSummaryResultData | undefined>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    invoke('usage:summary', undefined).then(
      (res) => {
        if (alive) setData(res);
      },
      () => {
        if (alive) setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  if (failed) {
    return (
      <p role="alert" className="text-body text-ui-danger">
        {t('usage.error')}
      </p>
    );
  }
  if (!data) {
    return (
      <p role="status" className="text-body text-ui-ink-2">
        {t('usage.loading')}
      </p>
    );
  }
  if (data.byMonth.length === 0 && data.byProject.length === 0) {
    return <p className="text-body text-ui-ink-2">{t('usage.empty')}</p>;
  }

  const usdText = data.totalUsd.toFixed(4);
  const idrText = Math.round(data.totalUsd * USD_TO_IDR).toLocaleString();

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1 rounded-md border border-ui-line bg-ui-raised p-4">
        <p className="text-label font-bold text-ui-ink">{t('usage.totalCost', { usd: usdText, idr: idrText })}</p>
        <p className="text-caption text-ui-ink-2">
          {t('usage.totalTokens', {
            input: data.totalInputTokens.toLocaleString(),
            output: data.totalOutputTokens.toLocaleString(),
          })}
        </p>
      </div>

      <table className="w-full border-collapse text-left text-caption">
        <caption className="pb-2 text-left text-label font-semibold text-ui-ink">{t('usage.byMonthCaption')}</caption>
        <thead>
          <tr className="border-b-2 border-ui-line text-ui-ink-2">
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colMonth')}</th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colCalls')}</th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colTokens')}</th>
            <th scope="col" className="py-1.5 text-right font-semibold">{t('usage.colCost')}</th>
          </tr>
        </thead>
        <tbody>
          {data.byMonth.map((row) => (
            <tr key={row.month} className="border-b border-ui-line">
              <td className="py-1.5 pr-3 font-medium text-ui-ink">{row.month}</td>
              <td className="py-1.5 pr-3 tabular-nums text-ui-ink">{row.calls}</td>
              <td className="py-1.5 pr-3 tabular-nums text-ui-ink-2">
                {row.inputTokens.toLocaleString()} / {row.outputTokens.toLocaleString()}
              </td>
              <td className="py-1.5 text-right tabular-nums text-ui-ink">${row.costUsd.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="w-full border-collapse text-left text-caption">
        <caption className="pb-2 text-left text-label font-semibold text-ui-ink">{t('usage.byProjectCaption')}</caption>
        <thead>
          <tr className="border-b-2 border-ui-line text-ui-ink-2">
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colProject')}</th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colCalls')}</th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">{t('usage.colTokens')}</th>
            <th scope="col" className="py-1.5 text-right font-semibold">{t('usage.colCost')}</th>
          </tr>
        </thead>
        <tbody>
          {data.byProject.map((row) => (
            <tr key={row.projectId} className="border-b border-ui-line">
              <td className="py-1.5 pr-3 font-medium text-ui-ink">{row.title}</td>
              <td className="py-1.5 pr-3 tabular-nums text-ui-ink">{row.calls}</td>
              <td className="py-1.5 pr-3 tabular-nums text-ui-ink-2">
                {row.inputTokens.toLocaleString()} / {row.outputTokens.toLocaleString()}
              </td>
              <td className="py-1.5 text-right tabular-nums text-ui-ink">${row.costUsd.toFixed(4)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <p className="text-caption text-ui-ink-2">{t('usage.note')}</p>
    </div>
  );
}
