import { StripList, type StripItem } from '@gerak/ui';
import { framesToTimecode, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import type { PlayerController } from '../../../studio/player';
import { usePlayer } from '../../../studio/player';
import { clampDuration, trimStepFrames } from './sceneOps';
import { AudioTrackRows } from './AudioTrackRows';
import type { Draft } from 'immer';
import type { TrackMixState } from '../../../studio/audio/AudioEngine';

/** Skala timeline: 1 detik = 64 px; kartu tak lebih sempit dari 112 px agar nama dan lencana tetap terbaca. */
export const PX_PER_SECOND = 64;
export const MIN_CARD_WIDTH = 112;
/** Tekanan `[`/`]` beruntun dalam jeda ini menjadi satu langkah undo. */
const KEY_GESTURE_MS = 600;

interface SceneItem extends StripItem {
  scene: SceneData;
  index: number;
}

export interface TimelinePanelProps {
  doc: Pick<ProjectDocumentData, 'scenes' | 'settings'>;
  controller: PlayerController;
  selectedSceneId: string | undefined;
  onSelectScene: (id: string) => void;
  /** `gesture` sama = digabung menjadi satu langkah undo oleh store. */
  onTrim: (id: string, frames: number, gesture: string) => void;
  onTrimEnd: () => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onRemove: (id: string) => void;
  storyboardHref: string;
  /** URL thumbnail per id adegan (T-073); adegan tanpa thumbnail menampilkan kotak kosong. */
  thumbnails?: ReadonlyMap<string, string> | undefined;
  isGenerating?: boolean | undefined;
  audioControls?:
    | {
        projectId: string;
        doc: ProjectDocumentData;
        mix: TrackMixState;
        onMixChange: (patch: Partial<TrackMixState>) => void;
        onEdit: (label: string, recipe: (draft: Draft<ProjectDocumentData>) => void, gesture?: string) => void;
        onSyncExternalDoc?: (next: ProjectDocumentData) => void;
      }
    | undefined;
}

const seconds = (frames: number, fps: number) => (frames / fps).toFixed(1).replace('.', ',');

export function TimelinePanel({ doc, controller, selectedSceneId, onSelectScene, onTrim, onTrimEnd, onMove, onRemove, storyboardHref, thumbnails, isGenerating, audioControls }: TimelinePanelProps) {
  const { t } = useTranslation();
  const { fps } = doc.settings;
  const { frame } = usePlayer(controller);
  const [announcement, setAnnouncement] = useState('');
  const keyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const drag = useRef<{ id: string; startX: number; startFrames: number; gesture: string } | undefined>(undefined);
  const dragCount = useRef(0);
  useEffect(() => () => clearTimeout(keyTimer.current), []);

  const items: SceneItem[] = doc.scenes.map((scene, index) => ({
    id: scene.id,
    textValue: scene.name,
    width: Math.max(MIN_CARD_WIDTH, Math.round((scene.durationInFrames / fps) * PX_PER_SECOND)),
    scene,
    index,
  }));
  const total = doc.scenes.reduce((n, s) => n + s.durationInFrames, 0);
  const playing = controller.sceneIndex;

  const open = (id: string) => {
    onSelectScene(id);
    const index = doc.scenes.findIndex((s) => s.id === id);
    if (index >= 0) controller.seekToScene(index);
  };

  const trimBy = (scene: SceneData, delta: number) => {
    const next = clampDuration(scene.durationInFrames + delta, fps);
    onTrim(scene.id, next, `trim-key-${scene.id}`);
    setAnnouncement(t('studio.timeline.announceTrim', { number: doc.scenes.indexOf(scene) + 1, sec: seconds(next, fps) }));
    clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(onTrimEnd, KEY_GESTURE_MS);
  };

  const onItemKeyDown = (e: KeyboardEvent<HTMLElement>, id: string) => {
    const scene = doc.scenes.find((s) => s.id === id);
    if (!scene) return;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onRemove(id);
    } else if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      const delta = e.key === 'ArrowLeft' ? -1 : 1;
      const index = doc.scenes.findIndex((s) => s.id === id);
      const to = index + delta;
      if (to < 0 || to >= doc.scenes.length) return;
      onMove(id, delta);
      setAnnouncement(t('studio.timeline.announceMove', { pos: to + 1, count: doc.scenes.length }));
    } else if (e.key === '[' || e.key === ']' || e.key === '{' || e.key === '}') {
      e.preventDefault();
      const fine = e.shiftKey || e.key === '{' || e.key === '}';
      const sign = e.key === '[' || e.key === '{' ? -1 : 1;
      trimBy(scene, sign * trimStepFrames(fps, fine));
    }
  };

  // Seret tepi kanan kartu: alternatif non-drag ada lewat `[`/`]` (WCAG 2.5.7).
  const onHandleDown = (e: PointerEvent<HTMLDivElement>, scene: SceneData) => {
    e.stopPropagation();
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragCount.current += 1;
    drag.current = { id: scene.id, startX: e.clientX, startFrames: scene.durationInFrames, gesture: `trim-drag-${dragCount.current}` };
  };
  const onHandleMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const deltaFrames = Math.round(((e.clientX - d.startX) / PX_PER_SECOND) * fps);
    onTrim(d.id, d.startFrames + deltaFrames, d.gesture);
  };
  const onHandleUp = () => {
    if (!drag.current) return;
    drag.current = undefined;
    onTrimEnd();
  };

  if (doc.scenes.length === 0) {
    return (
      <div className="flex size-full flex-col items-center justify-center gap-2 p-4 text-center">
        <p className="text-body text-ui-ink-2">{isGenerating ? t('studio.timeline.generating') : t('studio.timeline.empty')}</p>
        {isGenerating ? null : (
          <Link to={storyboardHref} className="text-label font-semibold text-ui-accent-text underline">
            {t('studio.timeline.openStoryboard')}
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="flex size-full min-h-0 flex-col">
      <p className="shrink-0 px-3 pt-2 text-caption font-semibold tabular-nums text-ui-ink-2">
        {t('studio.timeline.summary', { count: doc.scenes.length, total: framesToTimecode(total, fps) })}
      </p>
      <div className="min-h-0 flex-1">
        <StripList
          aria-label={t('studio.timeline.scenes')}
          items={items}
          selectedId={selectedSceneId}
          onSelectionChange={open}
          onAction={open}
          onItemKeyDown={onItemKeyDown}
          renderItem={({ scene, index }) => {
            const warnings = scene.validation?.warnings.length ?? 0;
            const local = index === playing ? Math.min(1, Math.max(0, (frame - sceneStart(items, index)) / scene.durationInFrames)) : undefined;
            return (
              <>
                {thumbnails?.get(scene.id) ? (
                  <img src={thumbnails.get(scene.id)} alt="" draggable={false} className="h-14 w-full shrink-0 border-b-2 border-ui-line bg-ui-overlay object-contain" />
                ) : (
                  <div aria-hidden="true" className="h-14 w-full shrink-0 border-b-2 border-ui-line bg-ui-overlay" />
                )}
                <div className="flex min-h-0 flex-1 flex-col gap-1 p-2 pr-4">
                  <span className="text-caption font-bold text-ui-ink-2">{t('studio.timeline.scene', { number: index + 1 })}</span>
                  <span className="truncate text-label font-semibold text-ui-ink">{scene.name}</span>
                  <span className="mt-auto flex items-center justify-between gap-1 text-caption tabular-nums text-ui-ink-2">
                    <span>{t('studio.timeline.duration', { sec: seconds(scene.durationInFrames, fps) })}</span>
                    {scene.durationLocked ? <span>{t('studio.timeline.locked')}</span> : null}
                  </span>
                  {warnings > 0 ? (
                    <span className="inline-flex w-fit items-center gap-1 rounded-sm border-2 border-ui-warning px-1 text-caption font-bold text-ui-ink">
                      <span aria-hidden="true">⚠</span> {t('studio.timeline.warnings', { count: warnings })}
                    </span>
                  ) : null}
                </div>
                {local !== undefined ? <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-0.5 bg-ui-accent" style={{ left: `${local * 100}%` }} /> : null}
                <div
                  aria-hidden="true"
                  onPointerDown={(e) => onHandleDown(e, scene)}
                  onPointerMove={onHandleMove}
                  onPointerUp={onHandleUp}
                  onPointerCancel={onHandleUp}
                  className="absolute inset-y-0 right-0 w-2 cursor-col-resize touch-none bg-ui-line-strong hover:bg-ui-accent"
                />
              </>
            );
          }}
        />
      </div>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {audioControls ? (
        <AudioTrackRows
          projectId={audioControls.projectId}
          doc={audioControls.doc}
          currentFrame={frame}
          mix={audioControls.mix}
          onMixChange={audioControls.onMixChange}
          onEdit={audioControls.onEdit}
          {...(audioControls.onSyncExternalDoc ? { onSyncExternalDoc: audioControls.onSyncExternalDoc } : {})}
        />
      ) : null}
    </div>
  );
}

function sceneStart(items: readonly SceneItem[], index: number): number {
  let n = 0;
  for (let i = 0; i < index; i += 1) n += items[i]!.scene.durationInFrames;
  return n;
}
