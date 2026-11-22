import { AppError, RenderEstimate, type RenderEstimateData } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { Button, Dialog, RadioGroup, Switch } from '@gerak/ui';
import { useEffect, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';
import { renderQueue, type ExportPreset } from './renderQueue';

export interface ExportDialogProps {
  doc: ProjectDocumentData;
  projectId: string;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

const PRESETS: readonly ExportPreset[] = ['draft', 'standard', 'high'];
const DEFAULT_PRESET: ExportPreset = 'standard';

const formatDuration = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;

/** "±45 dtk" / "±1 menit": dibulatkan kasar karena memang perkiraan. */
function approxTime(sec: number, t: TFunction): string {
  if (sec < 90) return t('export.timeSeconds', { n: Math.max(5, Math.round(sec / 5) * 5) });
  return t('export.timeMinutes', { n: Math.round(sec / 60) });
}

/**
 * Dialog Ekspor MP4 (docs/06 §4.6, T-090): preset kualitas, ringkasan ukuran/waktu (perkiraan), peringatan adegan,
 * pilih lokasi lewat dialog simpan OS, dan lanjutkan ekspor yang terhenti. Memulai ekspor menaruhnya di antrean (panel
 * kanan-bawah); dialog langsung menutup agar pengguna bisa terus bekerja.
 */
export function ExportDialog({ doc, projectId, isOpen, onOpenChange }: ExportDialogProps) {
  const { t } = useTranslation();
  const [preset, setPreset] = useState<ExportPreset>(DEFAULT_PRESET);
  const [estimate, setEstimate] = useState<RenderEstimateData | undefined>();
  const [estimateFailed, setEstimateFailed] = useState(false);
  const [location, setLocation] = useState<{ token: string; fileName: string; folder: string } | undefined>();
  const [resume, setResume] = useState(true);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | undefined>();

  const hasScenes = doc.scenes.length > 0;
  const scenesKey = doc.scenes.map((s) => `${s.id}:${s.durationInFrames}`).join('|');

  // Perkiraan diperbarui saat dialog dibuka, preset berganti, atau adegan berubah.
  useEffect(() => {
    if (!isOpen || !hasScenes) return;
    let alive = true;
    invoke('render:estimate', { projectId, preset }).then(
      (e) => {
        if (!alive) return;
        const parsed = RenderEstimate.safeParse(e);
        setEstimate(parsed.success ? parsed.data : undefined);
        setEstimateFailed(!parsed.success);
      },
      () => alive && setEstimateFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [isOpen, hasScenes, projectId, preset, scenesKey]);

  const warnings = doc.scenes.flatMap((s, i) => (s.validation?.warnings.length ? [{ number: i + 1, name: s.name, count: s.validation.warnings.length }] : []));
  const resumable = estimate?.preset === preset ? estimate.resumable : undefined;

  async function pickLocation() {
    try {
      const picked = await invoke('render:pickOutput', { projectId, preset });
      if (picked) setLocation(picked);
    } catch (e) {
      setError(e instanceof AppError ? e.userMessage : 'error.render.failed');
    }
  }

  async function start(close: () => void) {
    if (starting || !hasScenes) return;
    setStarting(true);
    setError(undefined);
    try {
      const { jobId } = await invoke('render:start', { projectId, preset, ...(location ? { outputToken: location.token } : {}), ...(resumable && resume ? { resume: true } : {}) });
      renderQueue.add({ jobId, projectId, title: doc.meta.title, preset, outputToken: location?.token });
      close();
    } catch (e) {
      setError(e instanceof AppError ? e.userMessage : 'error.render.failed');
    } finally {
      setStarting(false);
    }
  }

  const onPresetChange = (v: string) => setPreset(PRESETS.find((p) => p === v) ?? DEFAULT_PRESET);
  const presetOptions = PRESETS.map((value) => ({ value, label: t(`export.presets.${value}.label`), description: t(`export.presets.${value}.description`) }));
  const summary = estimate
    ? t('export.summary', { width: estimate.width, height: estimate.height, fps: estimate.fps, duration: formatDuration(estimate.durationSec), size: estimate.approxMB.toFixed(1).replace('.', ','), time: approxTime(estimate.approxSeconds, t) })
    : undefined;

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} title={t('export.title')} size="md">
      {(close) => (
        <div className="flex flex-col gap-5">
          <RadioGroup label={t('export.quality')} value={preset} onChange={onPresetChange} options={presetOptions} />
          <div className="flex flex-col gap-1" aria-live="polite">
            <p className="text-label font-semibold text-ui-ink">{t('export.summaryTitle')}</p>
            {!hasScenes ? <p className="text-body text-ui-danger">{t('export.noScenes')}</p> : summary ? <p className="text-body text-ui-ink">{summary}</p> : estimateFailed ? <p className="text-body text-ui-ink-2">{t('export.estimateFailed')}</p> : <p className="text-body text-ui-ink-2">{t('export.estimating')}</p>}
            <p className="text-caption text-ui-ink-2">{t('export.approximate')}</p>
          </div>
          {warnings.length > 0 ? (
            <div role="group" aria-label={t('export.warningsTitle')} className="flex flex-col gap-1 rounded-md border-2 border-ui-warning p-3">
              <p className="text-label font-bold text-ui-ink">{t('export.warningsTitle')}</p>
              <ul className="list-disc pl-5 text-body text-ui-ink">
                {warnings.map((w) => (
                  <li key={w.number}>{t('export.warningItem', { number: w.number, name: w.name, count: w.count })}</li>
                ))}
              </ul>
              <p className="text-caption text-ui-ink-2">{t('export.warningsNote')}</p>
            </div>
          ) : null}
          <div className="flex flex-col gap-2">
            <p className="text-label font-semibold text-ui-ink">{t('export.location')}</p>
            <p className="break-all text-body text-ui-ink-2" data-testid="export-location">
              {location ? t('export.locationChosen', { file: location.fileName, folder: location.folder }) : t('export.locationDefault')}
            </p>
            <div>
              <Button variant="secondary" size="sm" onPress={() => void pickLocation()}>
                {t('export.chooseLocation')}
              </Button>
            </div>
          </div>
          {resumable ? (
            <Switch isSelected={resume} onChange={setResume}>
              {t('export.resume', { done: resumable.chunksDone, total: resumable.chunksTotal })}
            </Switch>
          ) : null}
          {error ? (
            <p role="alert" className="text-label font-semibold text-ui-danger">
              {t(error, { defaultValue: t('error.render.failed') })}
            </p>
          ) : null}
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onPress={close}>
              {t('export.cancel')}
            </Button>
            <Button isDisabled={!hasScenes} isLoading={starting} onPress={() => void start(close)}>
              {t('export.start')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
