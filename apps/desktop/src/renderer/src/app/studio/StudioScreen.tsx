import { Button, IconButton, toastQueue } from '@gerak/ui';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { useSettings } from '../../lib/useSettings';
import { invoke } from '../../lib/api';
import { useCodeAccess } from './useCodeAccess';
import { useJob } from '../../lib/useJob';
import { SnapshotDialog } from './SnapshotDialog';
import { SceneVariationsDialog } from './SceneVariationsDialog';
import { StudioLayout } from './StudioLayout';
import { ThemeSwitchDialog } from './ThemeSwitchDialog';
import { PreviewPanel, type ElementSelection, type PreviewGeneratingState } from './preview/PreviewPanel';
import { studioLayoutStore, useStudioLayout, useStudioMode, type StudioLayoutState, type StudioMode } from './layoutStore';
import { usePlayerController } from './preview/usePlayerController';
import type { ProjectStore } from './projectStore';
import { ExportDialog } from '../export/ExportDialog';
import { ChatPanel } from './chat/ChatPanel';
import { LayerPanel } from './canvas/LayerPanel';
import { InspectorPanel } from './inspector/InspectorPanel';
import { moveScene, removeScene, trimScene } from './timeline/sceneOps';
import { TimelinePanel } from './timeline/TimelinePanel';
import { useSceneThumbnails } from './timeline/useSceneThumbnails';
import type { TrackMixState } from '../../studio/audio/AudioEngine';
import { useSessionState, useStudioProject } from './useStudioProject';

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);

/** Teks yang sedang disunting punya undo bawaan sendiri; pintasan Studio tidak boleh merebutnya. */
const isEditable = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

/** Gerak dikurangi menurut pengaturan aplikasi; "ikuti sistem" membaca preferensi OS. */
function useReducedMotion(pref: 'system' | 'on' | 'off' | undefined): boolean {
  const system = useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  );
  return pref === 'on' || (pref !== 'off' && system);
}

/** Studio (docs/06 §4.5). Tahap ini: kerangka tata letak + title bar + undo/redo; isi panel menyusul (T-067…T-072). */
export function StudioScreen() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const location = useLocation();
  const routeJobId = (location.state as { jobId?: string } | null)?.jobId;
  const [activeJobId, setActiveJobId] = useState<string | undefined>(routeJobId);
  const finishedJobs = useRef(new Set<string>());
  const lastDeltaCount = useRef(0);
  const mode = useStudioMode();
  const [exportOpen, setExportOpen] = useState(false);
  const [themeSwitchOpen, setThemeSwitchOpen] = useState(false);
  const [snapshotsOpen, setSnapshotsOpen] = useState(false);
  const [variationsOpen, setVariationsOpen] = useState(false);
  const layout = useStudioLayout();
  const { session, loadFailed, reload } = useStudioProject(id);
  const job = useJob(activeJobId);
  const isGenerating = activeJobId !== undefined && (job === undefined || job.status === 'running');

  useEffect(() => {
    if (routeJobId && !finishedJobs.current.has(routeJobId)) {
      setActiveJobId(routeJobId);
      lastDeltaCount.current = 0;
    }
  }, [routeJobId]);

  useEffect(() => {
    session?.setLocked(isGenerating);
    return () => session?.setLocked(false);
  }, [session, isGenerating]);

  useEffect(() => {
    if (!activeJobId || !job) return;
    if (job.deltas.length > lastDeltaCount.current) {
      lastDeltaCount.current = job.deltas.length;
      void reload();
    }
    if ((job.status === 'done' || job.status === 'error') && !finishedJobs.current.has(activeJobId)) {
      finishedJobs.current.add(activeJobId);
      void reload();
      toastQueue.add(
        job.status === 'done'
          ? { kind: 'info', title: t('studio.preview.generating.done') }
          : { kind: 'error', title: t('studio.preview.generating.failed') },
      );
      setActiveJobId(undefined);
    }
  }, [activeJobId, job, reload, t]);
  const doc = useSessionState(session, (s) => s.doc);
  const title = doc?.meta.title;
  const { settings } = useSettings();
  const reducedMotion = useReducedMotion(settings?.appearance.reducedMotion);
  const saveState = useSessionState(session, (s) => s.saveState);
  const past = useSessionState(session, (s) => s.past);
  const future = useSessionState(session, (s) => s.future);
  const lastUndo = past[past.length - 1];
  const lastRedo = future[future.length - 1];

  const togglePanels = () => studioLayoutStore.set({ panelsHidden: !studioLayoutStore.getSnapshot().panelsHidden });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'e' && !e.shiftKey) {
        e.preventDefault();
        setExportOpen(true);
        return;
      }
      if (key === 's' && !e.shiftKey && session) {
        e.preventDefault();
        const curDoc = session.store.getState().doc;
        void invoke('project:createSnapshot', { id, ...(curDoc ? { doc: curDoc } : {}) }).then(
          () => toastQueue.add({ kind: 'info', title: t('studio.snapshots.savedToast') }),
          () => toastQueue.add({ kind: 'error', title: t('studio.snapshots.saveFailed') }),
        );
        return;
      }
      if (key === '\\') {
        e.preventDefault();
        togglePanels();
        return;
      }
      if (isEditable(e.target) || !session) return;
      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) session.redo();
        else session.undo();
      } else if (key === 'y' && !e.metaKey) {
        e.preventDefault();
        session.redo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [id, session, t]);

  // Judul layar tetap ada saat memuat/gagal: AppShell memindahkan fokus ke h1 setelah berpindah layar.
  if (loadFailed || !session || title === undefined) {
    return (
      <div className="flex flex-col gap-3 p-8">
        <h1 className="font-display text-h1 text-ui-ink">{t('screen.studio.title')}</h1>
        {loadFailed ? (
          <p role="alert" className="text-body text-ui-danger">{t('studio.loadFailed')}</p>
        ) : (
          <p role="status" className="text-body text-ui-ink-2">{t('studio.loading')}</p>
        )}
      </div>
    );
  }

  const saveText = saveState === 'saving' ? t('storyboard.saving') : saveState === 'saved' ? t('storyboard.saved') : saveState === 'error' ? t('storyboard.saveFailed') : saveState === 'dirty' ? t('studio.unsaved') : '';

  const titleBar: ReactNode = (
    <header className="flex h-12 shrink-0 items-center gap-3 border-b-2 border-ui-line bg-ui-surface px-3">
      <Link
        to="/projects"
        className="inline-flex h-8 items-center gap-1 rounded-sm px-2 text-label font-semibold text-ui-ink-2 outline-none hover:text-ui-ink focus-visible:ring-2 focus-visible:ring-ui-focus"
      >
        <span aria-hidden="true">◀</span> {t('studio.back')}
      </Link>
      <h1 className="min-w-0 flex-1 truncate font-display text-h3 text-ui-ink">{title}</h1>
      <p role="status" className="min-w-24 text-caption text-ui-ink-2">
        {saveText}
      </p>
      <div className="flex items-center gap-1" role="group" aria-label={t('studio.history.label')}>
        <IconButton
          aria-label={lastUndo ? t('studio.undoLabel', { label: lastUndo.label }) : t('studio.undo')}
          icon={<Icon d="M6 3 2.5 6.5 6 10M3 6.5h6.5a4 4 0 0 1 0 8H7" />}
          shortcut="Mod+Z"
          isDisabled={!lastUndo}
          onPress={() => session.undo()}
        />
        <IconButton
          aria-label={lastRedo ? t('studio.redoLabel', { label: lastRedo.label }) : t('studio.redo')}
          icon={<Icon d="M10 3l3.5 3.5L10 10M13 6.5H6.5a4 4 0 0 0 0 8H9" />}
          shortcut="Mod+Shift+Z"
          isDisabled={!lastRedo}
          onPress={() => session.redo()}
        />
      </div>
      <IconButton
        aria-label={t('studio.panels.toggle')}
        icon={<Icon d="M2 3h12v10H2zM10 3v10" />}
        shortcut="Mod+\"
        isSelected={layout.panelsHidden}
        onChange={(hidden) => studioLayoutStore.set({ panelsHidden: hidden })}
      />
      <Button size="sm" variant="secondary" isDisabled={(doc?.scenes.length ?? 0) === 0 && (doc?.storyboard.length ?? 0) === 0} onPress={() => setVariationsOpen(true)}>
        {t('studio.variations.button')}
      </Button>
      <Button size="sm" variant="secondary" onPress={() => setSnapshotsOpen(true)}>
        {t('studio.snapshots.button')}
      </Button>
      <Button size="sm" variant="secondary" onPress={() => setThemeSwitchOpen(true)}>
        {t('studio.themeSwitch.button')}
      </Button>
      <Button size="sm" onPress={() => setExportOpen(true)}>
        {t('export.open')}
      </Button>
    </header>
  );

  const generating = isGenerating
    ? {
        stage: job?.stage ?? 'animate',
        pct: job?.pct ?? 2,
        detail: job?.message,
        onCancel: () => void invoke('ai:cancel', { jobId: activeJobId }),
      }
    : undefined;

  return (
    <>
      <StudioWorkspace session={session} doc={doc!} projectId={id} mode={mode} layout={layout} reducedMotion={reducedMotion} titleBar={titleBar} generating={generating} />
      <ExportDialog doc={doc!} projectId={id} isOpen={exportOpen} onOpenChange={setExportOpen} />
      <ThemeSwitchDialog isOpen={themeSwitchOpen} onOpenChange={setThemeSwitchOpen} doc={doc!} session={session} />
      <SnapshotDialog projectId={id} session={session} isOpen={snapshotsOpen} onOpenChange={setSnapshotsOpen} />
      <SceneVariationsDialog projectId={id} doc={doc!} session={session} isOpen={variationsOpen} onOpenChange={setVariationsOpen} />
    </>
  );
}

interface WorkspaceProps {
  session: ProjectStore;
  doc: ProjectDocumentData;
  projectId: string;
  mode: StudioMode;
  layout: StudioLayoutState;
  reducedMotion: boolean;
  titleBar: ReactNode;
  generating?: PreviewGeneratingState | undefined;
}

/** Isi Studio setelah proyek termuat: pemutar bersama, seleksi adegan, dan aksi timeline yang masuk ke riwayat undo. */
function StudioWorkspace({ session, doc, projectId, mode, layout, reducedMotion, titleBar, generating }: WorkspaceProps) {
  const { t } = useTranslation();
  const { controller, timeline, audioEngine } = usePlayerController(doc);
  const thumbnails = useSceneThumbnails(projectId, doc, controller);
  const codeAccess = useCodeAccess(projectId);
  const [selectedSceneId, setSelectedSceneId] = useState<string | undefined>();
  const [selection, setSelection] = useState<ElementSelection | undefined>();
  const [mix, setMix] = useState<TrackMixState>({ voMuted: false, musicMuted: false, sfxMuted: false, solo: undefined });
  // Seleksi yang adegannya sudah tak ada (dihapus/undo) dianggap kosong tanpa efek tambahan.
  const selected = doc.scenes.some((s) => s.id === selectedSceneId) ? selectedSceneId : undefined;

  const assetUrl = (assetIdOrPath: string) => {
    const clean = assetIdOrPath.startsWith('assets/') ? assetIdOrPath : doc.assets.find((a) => a.id === assetIdOrPath)?.path ?? assetIdOrPath;
    return `gerak-asset://${projectId}/${clean}`;
  };

  useEffect(() => {
    audioEngine.syncDocument(doc, (rel) => `gerak-asset://${projectId}/${rel}`);
  }, [audioEngine, doc, projectId]);

  const onMixChange = (patch: Partial<TrackMixState>) => {
    audioEngine.setMix(patch);
    setMix(audioEngine.getMix());
  };

  /** "Lihat" pada ChangeChip: pindah ke adegannya dan pilih elemennya. */
  const reveal = (target: { sceneId: string; elementId?: string }) => {
    const index = doc.scenes.findIndex((s) => s.id === target.sceneId);
    if (index < 0) return;
    controller.seekToScene(index);
    setSelectedSceneId(target.sceneId);
    setSelection(target.elementId ? { sceneId: target.sceneId, elementId: target.elementId } : undefined);
  };

  const sceneName = (id: string) => doc.scenes.find((s) => s.id === id)?.name ?? '';
  const onTrim = (id: string, frames: number, gesture: string) => {
    session.apply(t('studio.timeline.actions.trim', { name: sceneName(id) }), (d) => void trimScene(d, id, frames), { gesture });
  };
  const onMove = (id: string, delta: -1 | 1) => {
    session.apply(t('studio.timeline.actions.move', { name: sceneName(id) }), (d) => void moveScene(d, id, delta));
  };
  const onRemove = (id: string) => {
    const name = sceneName(id);
    const number = doc.scenes.findIndex((s) => s.id === id) + 1;
    if (!session.apply(t('studio.timeline.actions.remove', { name }), (d) => void removeScene(d, id))) return;
    const entry = session.store.getState().past.at(-1);
    toastQueue.add({
      kind: 'info',
      title: t('studio.timeline.removed', { number, name }),
      action: {
        label: t('studio.undo'),
        // Hanya membatalkan bila penghapusan ini masih langkah terakhir; selain itu riwayat sudah bergerak (⌘Z tetap tersedia).
        onPress: () => {
          if (session.store.getState().past.at(-1) === entry) session.undo();
        },
      },
      timeout: 8000,
    });
  };

  return (
    // `main` tidak punya tinggi eksplisit; absolute inset-0 membuat Studio mengisi seluruh area (tanpa gulir halaman).
    <div className="absolute inset-0">
      <StudioLayout
        mode={mode}
        layout={layout}
        onLayoutChange={(patch) => studioLayoutStore.set(patch)}
        titleBar={titleBar}
        chat={
          <ChatPanel
            doc={doc}
            projectId={projectId}
            controller={controller}
            selection={selection}
            session={session}
            onReveal={reveal}
          />
        }
        preview={
          <PreviewPanel
            doc={doc}
            controller={controller}
            timeline={timeline}
            reducedMotion={reducedMotion}
            selection={selection}
            onSelect={setSelection}
            onEdit={(label, recipe, gesture) => void session.apply(label, recipe, gesture ? { gesture } : undefined)}
            onEndGesture={() => session.endGesture()}
            voiceLevel={audioEngine.voiceLevelAtGlobalFrame}
            assetUrl={assetUrl}
            generating={generating}
            codeEnabled={codeAccess.enabled}
          />
        }
        inspector={
          <InspectorPanel
            doc={doc}
            controller={controller}
            selection={selection}
            onEdit={(label, recipe, gesture) => void session.apply(label, recipe, gesture ? { gesture } : undefined)}
            onEndGesture={() => session.endGesture()}
            codeAccess={codeAccess}
          />
        }
        layers={
          <LayerPanel
            doc={doc}
            controller={controller}
            selection={selection}
            onSelect={setSelection}
            onEdit={(label, recipe) => void session.apply(label, recipe)}
          />
        }
        timeline={
          <TimelinePanel
            doc={doc}
            controller={controller}
            selectedSceneId={selected}
            onSelectScene={setSelectedSceneId}
            onTrim={onTrim}
            onTrimEnd={() => session.endGesture()}
            onMove={onMove}
            onRemove={onRemove}
            storyboardHref={`/project/${projectId}/storyboard`}
            thumbnails={thumbnails}
            isGenerating={generating !== undefined}
            audioControls={{
              projectId,
              doc,
              mix,
              onMixChange,
              onEdit: (label, recipe, gesture) => void session.apply(label, recipe, gesture ? { gesture } : undefined),
              onSyncExternalDoc: (next) =>
                void session.apply(t('studio.audio.tracksHeading'), (d) => {
                  d.audio = next.audio;
                  d.assets = next.assets;
                }),
            }}
          />
        }
      />
    </div>
  );
}
