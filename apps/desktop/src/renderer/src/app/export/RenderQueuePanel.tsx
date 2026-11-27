import { RenderProgressDelta, RenderResult } from '@gerak/ipc-contract';
import { Button, ProgressBar } from '@gerak/ui';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';
import { useJob } from '../../lib/useJob';
import { renderQueue, useRenderQueue, type QueueEntry } from './renderQueue';

/** Sisa waktu untuk label progres: "±45 dtk" / "±2 menit"; kosong bila belum diketahui. */
function remaining(sec: number | undefined, t: TFunction): string {
  if (sec === undefined) return '';
  return sec < 90 ? t('export.queue.remainingSeconds', { n: Math.max(5, Math.round(sec / 5) * 5) }) : t('export.queue.remainingMinutes', { n: Math.round(sec / 60) });
}

const RUNNING = 'running';

/** Persen yang diumumkan: kelipatan 10 (docs/08 T-091), agar pembaca layar tidak dibanjiri tiap frame. */
export const announcedStep = (pct: number): number => Math.min(100, Math.floor(pct / 10) * 10);

function Item({ entry }: { entry: QueueEntry }) {
  const { t } = useTranslation();
  const job = useJob(entry.jobId);
  const status = job?.status ?? RUNNING;
  const last = job?.deltas.at(-1);
  const delta = last === undefined ? undefined : RenderProgressDelta.safeParse(last);
  const progress = delta?.success ? delta.data : undefined;
  const pct = status === 'done' ? 100 : (job?.pct ?? 0);
  const result = status === 'done' ? RenderResult.safeParse(job?.result) : undefined;
  const fileName = result?.success ? result.data.path.split(/[\\/]/).pop() : undefined;
  const cancelled = status === 'error' && job?.error?.code === 'CANCELLED';

  const cancel = () => void invoke('render:cancel', { jobId: entry.jobId });
  const open = (action: 'open' | 'reveal') => {
    if (result?.success) void invoke('render:openFile', { path: result.data.path, action }).catch(() => undefined);
  };
  const onPlay = () => open('open');
  const onReveal = () => open('reveal');
  const retry = async () => {
    try {
      const { jobId } = await invoke('render:start', { projectId: entry.projectId, preset: entry.preset, resume: true, ...(entry.outputToken ? { outputToken: entry.outputToken } : {}), ...(entry.stripCode ? { stripCode: true } : {}) });
      renderQueue.replace(entry.jobId, { ...entry, jobId });
    } catch {
      /* galat tampil lewat entri baru bila job sempat dibuat; selain itu entri lama tetap menampilkan galatnya */
    }
  };

  return (
    <li className="flex flex-col gap-2 rounded-md border-2 border-ui-line-strong bg-ui-surface p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="min-w-0 truncate text-label font-bold text-ui-ink">{entry.title}</p>
        <span className="shrink-0 text-caption text-ui-ink-2">{t(`export.presets.${entry.preset}.label`)}</span>
      </div>
      {status === 'running' ? (
        <>
          <ProgressBar
            label={t('export.queue.rendering')}
            value={pct}
            valueLabel={t('export.queue.progress', { pct, remaining: remaining(progress?.etaSeconds, t) }).trim()}
          />
          <div className="flex justify-end">
            <Button variant="secondary" size="sm" onPress={cancel}>
              {t('export.queue.cancel')}
            </Button>
          </div>
        </>
      ) : status === 'done' ? (
        <>
          <p className="text-body font-semibold text-ui-ink">{t('export.queue.done')}</p>
          {fileName ? <p className="break-all text-caption text-ui-ink-2">{fileName}</p> : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" onPress={onPlay}>
              {t('export.queue.play')}
            </Button>
            <Button variant="secondary" size="sm" onPress={onReveal}>
              {t('export.queue.reveal')}
            </Button>
            <Button variant="ghost" size="sm" onPress={() => renderQueue.remove(entry.jobId)}>
              {t('export.queue.dismiss')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <p role="alert" className="text-body font-semibold text-ui-ink">
            {cancelled ? t('export.queue.cancelled') : t(job?.error?.userMessage ?? 'error.render.failed', { defaultValue: t('error.render.failed') })}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" onPress={() => void retry()}>
              {cancelled ? t('export.queue.again') : t('export.queue.retry')}
            </Button>
            <Button variant="ghost" size="sm" onPress={() => renderQueue.remove(entry.jobId)}>
              {t('export.queue.dismiss')}
            </Button>
          </div>
        </>
      )}
    </li>
  );
}

/** Teks untuk live region: berubah hanya saat melewati kelipatan 10% atau saat selesai/gagal. */
function announcement(entry: QueueEntry, t: TFunction, status: string, pct: number, errorCode: string | undefined): string {
  if (status === 'done') return t('export.queue.announceDone', { title: entry.title });
  if (status === 'error') return errorCode === 'CANCELLED' ? t('export.queue.cancelled') : t('export.queue.announceFailed', { title: entry.title });
  return t('export.queue.announceProgress', { title: entry.title, pct: announcedStep(pct) });
}

function Announcer({ entry }: { entry: QueueEntry }) {
  const { t } = useTranslation();
  const job = useJob(entry.jobId);
  const text = announcement(entry, t, job?.status ?? RUNNING, job?.pct ?? 0, job?.error?.code);
  return <p>{text}</p>;
}

/**
 * Panel antrean ekspor (docs/06 §4.7, T-091): non-modal di kanan-bawah, tampil hanya bila ada ekspor. Progres berlabel dengan
 * sisa waktu, Batalkan, Putar/Tampilkan di folder, Coba lagi (melanjutkan potongan yang selesai). Live region mengumumkan
 * kemajuan per 10% dan saat selesai.
 */
export function RenderQueuePanel() {
  const { t } = useTranslation();
  const entries = useRenderQueue();
  if (entries.length === 0) return null;
  return (
    <section aria-label={t('export.queue.title')} className="fixed bottom-4 right-4 z-40 flex max-h-[60vh] w-80 flex-col gap-2 overflow-y-auto rounded-lg border-2 border-ui-line-strong bg-ui-raised p-3 shadow-[0_4px_0_var(--color-shadow-hard)]">
      <h2 className="text-label font-bold text-ui-ink">{t('export.queue.title')}</h2>
      <ul className="flex flex-col gap-2">
        {entries.map((e) => (
          <Item key={e.jobId} entry={e} />
        ))}
      </ul>
      {/* Satu live region untuk semua entri; isinya berubah per 10%, bukan per frame. */}
      <div role="status" className="sr-only">
        {entries.map((e) => (
          <Announcer key={e.jobId} entry={e} />
        ))}
      </div>
    </section>
  );
}

