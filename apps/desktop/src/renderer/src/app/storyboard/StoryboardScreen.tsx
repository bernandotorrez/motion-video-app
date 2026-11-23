import { AlertDialog, Button, TextField } from '@gerak/ui';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate, useParams } from 'react-router';
import { AppError, type SuggestHooksResultData } from '@gerak/ipc-contract';
import { newId, type ProjectDocumentData, type StoryboardSceneData } from '@gerak/scene-spec';
import { invoke } from '../../lib/api';
import { useJob } from '../../lib/useJob';
import { SceneCard } from './SceneCard';
import { useProjectDoc } from './useProjectDoc';

type Active = { jobId: string; kind: 'plan' | 'regenerate' | 'animate'; storyboardId?: string };

const isKey = (v: string): boolean => /^[a-z]+(\.[A-Za-z]+)+$/.test(v);
const ordered = (d: ProjectDocumentData): StoryboardSceneData[] => [...d.storyboard].sort((a, b) => a.order - b.order);
const renumber = (list: StoryboardSceneData[]): StoryboardSceneData[] => list.map((s, order) => ({ ...s, order }));
const totalSeconds = (d: ProjectDocumentData) => Math.round(d.storyboard.reduce((n, s) => n + s.targetDurationSec, 0));

/** Layar Storyboard (docs/06 §4.4): periksa dan edit cerita sebelum token animasi dihabiskan. */
export function StoryboardScreen() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const initialJob = (location.state as { jobId?: string } | null)?.jobId;
  const [active, setActive] = useState<Active | undefined>(initialJob ? { jobId: initialJob, kind: 'plan' } : undefined);
  const [error, setError] = useState<string | undefined>();
  const [announcement, setAnnouncement] = useState('');
  const [confirmAll, setConfirmAll] = useState(false);
  const [busyAnimation, setBusyAnimation] = useState(false);
  const [busyVoice, setBusyVoice] = useState(false);
  const [busyHook, setBusyHook] = useState(false);
  const [hookResult, setHookResult] = useState<SuggestHooksResultData | undefined>();
  const dragFrom = useRef<number | undefined>(undefined);
  const job = useJob(active?.jobId);
  // Selesai/gagal diturunkan dari status job (bukan setState di efek); `active` baru menggantikan yang lama.
  const finished = job?.status === 'done' || job?.status === 'error';
  const locked = active !== undefined && !finished;
  const { doc, loadFailed, saveState, update, reload, flush } = useProjectDoc(id, locked);

  // Job selesai atau gagal → muat ulang dokumen (main menulis hasilnya sendiri).
  useEffect(() => {
    if (finished) void reload();
  }, [finished, active?.jobId, reload]);

  const jobErrorKey = job?.status === 'error' ? (job.error?.userMessage ?? '') : '';
  const shownError = error ?? (job?.status === 'error' && active ? t(isKey(jobErrorKey) ? jobErrorKey : `storyboard.errors.${active.kind === 'plan' ? 'planFailed' : 'regenerateFailed'}`) : undefined);

  const scenes = useMemo(() => (doc ? ordered(doc) : []), [doc]);
  const language = doc?.meta.language ?? 'id';
  const audience = doc?.meta.audience ?? 'umum';
  const streamed = active?.kind === 'plan' && locked ? (job?.deltas.length ?? 0) : 0;

  function edit(sceneId: string, patch: Partial<StoryboardSceneData>) {
    update((d) => ({ ...d, storyboard: d.storyboard.map((s) => (s.id === sceneId ? { ...s, ...patch, status: s.status === 'ready' || s.status === 'error' ? 'draft' : s.status } : s)) }));
  }

  function commit(next: StoryboardSceneData[], extra?: (d: ProjectDocumentData) => Partial<ProjectDocumentData>) {
    update((d) => ({ ...d, storyboard: renumber(next), ...(extra ? extra(d) : {}) }));
  }

  function move(from: number, to: number) {
    if (to < 0 || to >= scenes.length || from === to) return;
    const next = [...scenes];
    const [item] = next.splice(from, 1);
    if (!item) return;
    next.splice(to, 0, item);
    commit(next);
    setAnnouncement(t('storyboard.moved', { title: item.title, position: to + 1, total: next.length }));
  }

  const blank = (): StoryboardSceneData => ({ id: newId(), order: 0, title: t('storyboard.newScene.title'), narration: '', visualIntent: t('storyboard.newScene.visual'), targetDurationSec: 5, status: 'draft' });

  function act(index: number, action: 'regenerate' | 'regenerateVoice' | 'duplicate' | 'delete' | 'insertAfter') {
    const scene = scenes[index];
    if (!scene) return;
    if (action === 'regenerate') return void regenerate(scene);
    if (action === 'regenerateVoice') return void generateVoices([scene.id]);
    const next = [...scenes];
    if (action === 'duplicate') {
      next.splice(index + 1, 0, { ...scene, id: newId(), status: 'draft' });
      setAnnouncement(t('storyboard.duplicated', { title: scene.title }));
    } else if (action === 'insertAfter') {
      next.splice(index + 1, 0, blank());
      setAnnouncement(t('storyboard.added'));
    } else {
      next.splice(index, 1);
      setAnnouncement(t('storyboard.deleted', { title: scene.title }));
      // Animasi milik adegan yang dihapus ikut dibuang agar dokumen tetap konsisten.
      return commit(next, (d) => ({ scenes: d.scenes.filter((s) => s.storyboardId !== scene.id) }));
    }
    commit(next);
  }

  async function startJob<K extends Active['kind']>(kind: K, run: () => Promise<{ jobId: string }>, failKey: string, storyboardId?: string) {
    setError(undefined);
    try {
      await flush(); // simpan edit terakhir sebelum main membaca dari disk
      const { jobId } = await run();
      setActive({ jobId, kind, ...(storyboardId ? { storyboardId } : {}) });
      setAnnouncement('');
      return jobId;
    } catch (e) {
      const key = e instanceof AppError ? e.userMessage : '';
      setError(t(isKey(key) ? key : failKey));
      return undefined;
    }
  }

  async function generateVoices(storyboardIds?: string[]) {
    if (busyVoice || !doc) return;
    setError(undefined);
    setBusyVoice(true);
    try {
      await flush();
      const res = await invoke('tts:generateVoice', {
        projectId: id,
        ...(storyboardIds ? { storyboardIds } : {}),
      });
      await reload();
      setAnnouncement(t('storyboard.voicesReady', { count: res.synthesizedCount }));
    } catch (e) {
      const key = e instanceof AppError ? e.userMessage : '';
      setError(t(isKey(key) ? key : 'storyboard.voiceFailed'));
    } finally {
      setBusyVoice(false);
    }
  }

  async function regenerate(scene: StoryboardSceneData) {
    await startJob('regenerate', () => invoke('ai:regenerateScene', { projectId: id, storyboardId: scene.id, quality: 'balanced' }), 'storyboard.errors.regenerateFailed', scene.id);
  }

  async function regenerateAll() {
    setConfirmAll(false);
    if (!doc) return;
    await startJob('plan', () => invoke('ai:plan', { projectId: id, durationSec: Math.max(5, totalSeconds(doc)), audience, language, quality: 'balanced', replace: true }), 'storyboard.errors.planFailed');
  }

  async function createAnimation() {
    setBusyAnimation(true);
    const jobId = await startJob('animate', () => invoke('ai:generateScenes', { projectId: id, quality: 'balanced' }), 'storyboard.errors.generateFailed');
    setBusyAnimation(false);
    if (jobId) void navigate(`/project/${id}/studio`, { state: { jobId } });
  }

  function addScene() {
    commit([...scenes, blank()]);
    setAnnouncement(t('storyboard.added'));
  }

  async function scoreHook() {
    if (!doc || scenes.length === 0 || busyHook) return;
    setError(undefined);
    setBusyHook(true);
    try {
      const res = await invoke('ai:suggestHooks', {
        narration: scenes[0]!.narration,
        topic: doc.meta.title,
        language,
      });
      setHookResult(res);
    } catch {
      setError(t('storyboard.hookFailed'));
    } finally {
      setBusyHook(false);
    }
  }

  const applyHookAlternative = (alt: string) => () => {
    const first = scenes[0];
    if (!first) return;
    edit(first.id, { narration: alt });
    setHookResult(undefined);
  };

  if (loadFailed) return <p role="alert" className="p-8 text-body text-ui-danger">{t('storyboard.loadFailed')}</p>;
  if (!doc) return <p role="status" className="p-8 text-body text-ui-ink-2">{t('storyboard.loading')}</p>;

  const hasScenes = doc.scenes.length > 0;
  const saveText = saveState === 'saving' ? t('storyboard.saving') : saveState === 'saved' ? t('storyboard.saved') : saveState === 'error' ? t('storyboard.saveFailed') : '';

  return (
    <div className="flex min-h-full flex-col">
      <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-8">
        <header className="flex flex-col gap-3">
          <h1 className="font-display text-h1 text-ui-ink">{t('screen.storyboard.title')}</h1>
          <div className="flex flex-wrap items-end gap-4">
            <div className="min-w-64 flex-1">
              <TextField
                label={t('storyboard.titleLabel')}
                value={doc.meta.title}
                maxLength={120}
                isDisabled={locked}
                onChange={(title) => update((d) => ({ ...d, meta: { ...d.meta, title } }))}
              />
            </div>
            <p className="text-label font-semibold text-ui-ink-2">{t('storyboard.summary', { count: doc.storyboard.length, seconds: totalSeconds(doc) })}</p>
            <p role="status" className="min-w-24 text-caption text-ui-ink-2">
              {saveText}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" isDisabled={locked} onPress={() => (hasScenes ? setConfirmAll(true) : void regenerateAll())}>
              {t('storyboard.regenerateAll')}
            </Button>
            <Button variant="secondary" isLoading={busyVoice} isDisabled={locked || busyVoice || scenes.length === 0} onPress={() => void generateVoices()}>
              {busyVoice ? t('storyboard.generatingVoices') : t('storyboard.generateVoices')}
            </Button>
            <Button variant="tertiary" isDisabled={locked} onPress={addScene}>
              {t('storyboard.addScene')}
            </Button>
            <Button variant="secondary" isLoading={busyHook} isDisabled={locked || busyHook || scenes.length === 0} onPress={() => void scoreHook()}>
              {busyHook ? t('storyboard.hookScoring') : t('storyboard.hookScoreButton')}
            </Button>
          </div>
          {hookResult ? (
            <section aria-label={t('storyboard.hookScoreButton')} className="flex flex-col gap-2 rounded-lg border-2 border-ui-accent bg-ui-raised p-4">
              <p className="text-label font-bold text-ui-ink">{t('storyboard.hookResultTitle', { score: hookResult.score })}</p>
              <p className="text-caption text-ui-ink-2">{hookResult.feedback}</p>
              <ul className="flex flex-col gap-2">
                {hookResult.alternatives.map((alt, i) => (
                  <li key={i} className="flex items-center justify-between gap-2 rounded-sm border border-ui-line bg-ui-surface px-3 py-2">
                    <span className="text-body text-ui-ink">{alt}</span>
                    <Button size="sm" variant="secondary" onPress={applyHookAlternative(alt)}>
                      {t('storyboard.hookUseAlt')}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </header>

        {locked ? <p role="status" className="text-label font-semibold text-ui-ink-2">{t('storyboard.working')}</p> : null}
        {shownError ? (
          <p role="alert" className="text-label font-semibold text-ui-danger">
            {shownError}
          </p>
        ) : null}

        {scenes.length === 0 && !locked ? <p className="text-body text-ui-ink-2">{t('storyboard.empty')}</p> : null}

        <ol aria-label={t('screen.storyboard.title')} className="flex flex-col gap-4">
          {scenes.map((scene, index) => (
            <li key={scene.id}>
              <SceneCard
                scene={scene}
                index={index}
                total={scenes.length}
                language={language}
                audience={audience}
                isLocked={locked && active?.storyboardId !== scene.id}
                isRegenerating={locked && active?.kind === 'regenerate' && active.storyboardId === scene.id}
                onChange={(patch) => edit(scene.id, patch)}
                onMove={(delta) => move(index, index + delta)}
                onAction={(a) => act(index, a)}
                onDragStart={() => {
                  dragFrom.current = index;
                }}
                onDropOn={() => {
                  if (dragFrom.current !== undefined) move(dragFrom.current, index);
                  dragFrom.current = undefined;
                }}
              />
            </li>
          ))}
          {/* Streaming: kartu muncul satu per satu; sisa ruang diisi kerangka berlabel (docs/06 §4.4). */}
          {active?.kind === 'plan' && locked
            ? Array.from({ length: 1 }, (_, i) => (
                <li key={`skeleton-${i}`} aria-busy="true" className="animate-pulse rounded-lg border-2 border-dashed border-ui-line-strong p-6 text-label font-semibold text-ui-ink-2">
                  {t('storyboard.writing', { number: streamed + 1 })}
                </li>
              ))
            : null}
        </ol>

        <div role="status" className="sr-only">
          {announcement}
        </div>
      </div>

      <footer className="sticky bottom-0 flex items-center justify-between gap-3 border-t-2 border-ui-line bg-ui-surface px-8 py-3">
        <Button variant="ghost" onPress={() => void navigate('/')}>
          {t('storyboard.back')}
        </Button>
        <Button variant="primary" size="lg" isLoading={busyAnimation} isDisabled={locked || scenes.length === 0} onPress={() => void createAnimation()}>
          {busyAnimation ? t('storyboard.creatingAnimation') : t('storyboard.createAnimation')}
        </Button>
      </footer>

      <AlertDialog
        isOpen={confirmAll}
        onOpenChange={setConfirmAll}
        title={t('storyboard.confirmAll.title')}
        confirmLabel={t('storyboard.confirmAll.confirm')}
        cancelLabel={t('storyboard.confirmAll.cancel')}
        variant="danger"
        onConfirm={() => void regenerateAll()}
      >
        {t(hasScenes ? 'storyboard.confirmAll.bodyScenes' : 'storyboard.confirmAll.bodyNoScenes')}
      </AlertDialog>
    </div>
  );
}
