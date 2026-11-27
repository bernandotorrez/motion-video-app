import { AppError, EXPORT_FORMATS, RenderEstimate, type ExportFormat, type RenderEstimateData } from '@gerak/ipc-contract';
import { ASPECTS, type ProjectDocumentData, type VideoAspect } from '@gerak/scene-spec';
import { Button, Dialog, RadioGroup, Select, Switch } from '@gerak/ui';
import { useEffect, useMemo, useState } from 'react';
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

/** Elemen code, termasuk yang ada di dalam grup. */
const isCodeElement = (e: ProjectDocumentData['scenes'][number]['elements'][number]): boolean => e.type === 'code' || (e.type === 'group' && e.children.some(isCodeElement));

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
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [extraAspects, setExtraAspects] = useState<VideoAspect[]>([]);
  const [hardwareAccel, setHardwareAccel] = useState(false);
  const [estimate, setEstimate] = useState<RenderEstimateData | undefined>();
  const [estimateFailed, setEstimateFailed] = useState(false);
  const [location, setLocation] = useState<{ token: string; fileName: string; folder: string } | undefined>();
  const [resume, setResume] = useState(true);
  const [stripCode, setStripCode] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | undefined>();
  const [extraStatus, setExtraStatus] = useState<string | undefined>();

  const hasScenes = doc.scenes.length > 0;
  const hasCode = useMemo(() => doc.scenes.some((s) => s.elements.some(isCodeElement)), [doc.scenes]);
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
      const { jobId } = await invoke('render:start', {
        projectId,
        preset,
        ...(format !== 'mp4' ? { format } : {}),
        ...(extraAspects.length > 0 ? { aspects: [doc.settings.aspect, ...extraAspects] } : {}),
        ...(hardwareAccel ? { hardwareAccel: true } : {}),
        ...(location ? { outputToken: location.token } : {}),
        ...(resumable && resume ? { resume: true } : {}),
        ...(hasCode && stripCode ? { stripCode: true } : {}),
      });
      renderQueue.add({ jobId, projectId, title: doc.meta.title, preset, outputToken: location?.token, ...(hasCode && stripCode ? { stripCode: true } : {}) });
      close();
    } catch (e) {
      setError(e instanceof AppError ? e.userMessage : 'error.render.failed');
    } finally {
      setStarting(false);
    }
  }

  const onPresetChange = (v: string) => setPreset(PRESETS.find((p) => p === v) ?? DEFAULT_PRESET);
  const presetOptions = PRESETS.map((value) => ({ value, label: t(`export.presets.${value}.label`), description: t(`export.presets.${value}.description`) }));
  const formatOptions = EXPORT_FORMATS.map((id) => ({ id, label: t(`export.formats.${id}`) }));
  const onFormatChange = (k: string | null) => {
    const found = EXPORT_FORMATS.find((f) => f === k);
    if (found) setFormat(found);
  };
  const otherAspects = ASPECTS.filter((a) => a !== doc.settings.aspect);
  const toggleAspect = (aspect: VideoAspect) => () =>
    setExtraAspects((cur) => (cur.includes(aspect) ? cur.filter((a) => a !== aspect) : [...cur, aspect]));
  const onExportCaptions = (subFmt: 'srt' | 'vtt') => async () => {
    try {
      const res = await invoke('render:exportCaptions', { projectId, format: subFmt });
      setExtraStatus(t('export.captionsSaved', { format: subFmt.toUpperCase(), path: res.path }));
    } catch {
      setExtraStatus(t('export.captionsFailed'));
    }
  };
  const onExportSrt = onExportCaptions('srt');
  const onExportVtt = onExportCaptions('vtt');
  const onGenerateCovers = async () => {
    try {
      const res = await invoke('thumbs:generateCovers', { projectId, doc });
      setExtraStatus(t('export.coversSaved', { landscape: res.landscapePath, portrait: res.portraitPath }));
    } catch {
      setExtraStatus(t('export.coversFailed'));
    }
  };
  const summary = estimate
    ? t('export.summary', { width: estimate.width, height: estimate.height, fps: estimate.fps, duration: formatDuration(estimate.durationSec), size: estimate.approxMB.toFixed(1).replace('.', ','), time: approxTime(estimate.approxSeconds, t) })
    : undefined;

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} title={t('export.title')} size="md">
      {(close) => (
        <div className="flex flex-col gap-5">
          <RadioGroup label={t('export.quality')} value={preset} onChange={onPresetChange} options={presetOptions} />
          <Select label={t('export.format')} placeholder={t('export.format')} options={formatOptions} selectedKey={format} onSelectionChange={onFormatChange} />
          {otherAspects.length > 0 ? (
            <fieldset className="flex flex-col gap-2">
              <legend className="text-label font-semibold text-ui-ink">{t('export.multiAspect')}</legend>
              <div className="flex flex-wrap gap-3">
                {otherAspects.map((aspect) => (
                  <label key={aspect} className="inline-flex cursor-pointer items-center gap-2 text-body text-ui-ink">
                    <input
                      type="checkbox"
                      checked={extraAspects.includes(aspect)}
                      onChange={toggleAspect(aspect)}
                      className="h-4 w-4 accent-ui-accent"
                    />
                    <span>{aspect}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          <Switch isSelected={hardwareAccel} onChange={setHardwareAccel}>
            {t('export.hardwareAccel')}
          </Switch>
          {hasCode ? (
            <div className="flex flex-col gap-1">
              <Switch isSelected={stripCode} onChange={setStripCode}>
                {t('export.stripCode')}
              </Switch>
              <p className="text-caption text-ui-ink-2">{t('export.stripCodeHint')}</p>
            </div>
          ) : null}
          <div role="group" aria-label={t('export.extras')} className="flex flex-col gap-2">
            <p className="text-label font-semibold text-ui-ink">{t('export.extras')}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" isDisabled={!hasScenes} onPress={() => void onExportSrt()}>
                {t('export.downloadSrt')}
              </Button>
              <Button variant="secondary" size="sm" isDisabled={!hasScenes} onPress={() => void onExportVtt()}>
                {t('export.downloadVtt')}
              </Button>
              <Button variant="secondary" size="sm" isDisabled={!hasScenes} onPress={() => void onGenerateCovers()}>
                {t('export.generateCovers')}
              </Button>
            </div>
            {extraStatus ? (
              <p role="status" aria-live="polite" className="break-all text-caption text-ui-ink-2">
                {extraStatus}
              </p>
            ) : null}
          </div>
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
