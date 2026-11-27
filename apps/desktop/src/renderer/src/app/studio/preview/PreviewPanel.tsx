import { ASPECTS, framesToTimecode, reframeDocumentForAspect, type ProjectDocumentData, type VideoAspect } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { Button, IconButton, Select, Slider } from '@gerak/ui';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PreviewStage, usePlayer, type PlayerController, type PlayerTimeline } from '../../../studio/player';
import { moveElement, rotateElement, scaleElement, setElementText } from '../canvas/elementOps';
import { CanvasOverlay, selectable } from '../canvas/CanvasOverlay';
import { elementKeyAction } from '../canvas/geometry';
import { stageWidth, transportAction, ZOOM_STEPS, type TransportAction, type Zoom } from './transport';

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />
  </svg>
);
const PATH = {
  prev: 'M4 3v10M13 3 6.5 8 13 13Z',
  next: 'M12 3v10M3 3l6.5 5L3 13Z',
  play: 'M5 3l8 5-8 5Z',
  pause: 'M5 3v10M11 3v10',
  loop: 'M3 7V6a2 2 0 0 1 2-2h7l-2-2m2 2-2 2M13 9v1a2 2 0 0 1-2 2H4l2 2m-2-2 2-2',
  safe: 'M2 3h12v10H2zM4.5 5.5h7v5h-7z',
} as const;

/** Kotak papan catur halus di luar frame (docs/06 §4.5) dari token, bukan warna tetap. */
const CHECKER = {
  backgroundColor: 'var(--color-ui-canvas)',
  backgroundImage:
    'conic-gradient(color-mix(in srgb, var(--color-ui-ink) 6%, transparent) 25%, transparent 0 50%, color-mix(in srgb, var(--color-ui-ink) 6%, transparent) 0 75%, transparent 0)',
  backgroundSize: '20px 20px',
} as const;

const KEYSHORTCUTS = 'Space ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Alt+ArrowLeft Alt+ArrowRight Home End L Tab Escape + - , .';
/** Tekanan tombol beruntun pada elemen terpilih dalam jeda ini menjadi satu langkah undo. */
const KEY_GESTURE_MS = 600;

export interface ElementSelection {
  sceneId: string;
  elementId: string;
}

export interface PreviewGeneratingState {
  stage: string;
  pct: number;
  detail?: string | undefined;
  onCancel?: (() => void) | undefined;
}

export interface PreviewPanelProps {
  doc: ProjectDocumentData;
  /** Pemutar bersama Studio (`usePlayerController`): preview dan timeline memakai playhead yang sama. */
  controller: PlayerController;
  timeline: PlayerTimeline;
  /** Gerak dikurangi: pratinjau tidak pernah diputar otomatis dan pengguna diberi tahu. */
  reducedMotion: boolean;
  selection: ElementSelection | undefined;
  onSelect: (selection: ElementSelection | undefined) => void;
  /** Satu aksi = satu langkah undo; `gesture` yang sama digabung (seret, tombol beruntun). */
  onEdit: (label: string, recipe: (draft: Draft<ProjectDocumentData>) => void, gesture?: string) => void;
  onEndGesture: () => void;
  voiceLevel?: ((frame: number) => number | undefined) | undefined;
  assetUrl?: ((assetId: string) => string | undefined) | undefined;
  generating?: PreviewGeneratingState | undefined;
  /** Jalankan elemen code di pratinjau (false: belum disetujui atau dimatikan di pengaturan). Bawaan true. */
  codeEnabled?: boolean | undefined;
}

/** Preview + transport (docs/06 §4.5): kanvas, zoom, area aman, putar/jeda, adegan, loop, slider posisi dan pintasan. */
export function PreviewPanel({ doc, controller, timeline, reducedMotion, selection, onSelect, onEdit, onEndGesture, voiceLevel, assetUrl, generating, codeEnabled }: PreviewPanelProps) {
  const { t } = useTranslation();
  const [viewAspect, setViewAspect] = useState<VideoAspect | undefined>();
  const activeAspect = viewAspect ?? doc.settings.aspect;
  const displayDoc = useMemo(
    () => (activeAspect === doc.settings.aspect ? doc : reframeDocumentForAspect(doc, activeAspect)),
    [doc, activeAspect],
  );
  const { fps, width: docW, height: docH } = displayDoc.settings;
  const player = usePlayer(controller);
  const [zoom, setZoom] = useState<Zoom>('fit');
  const [safeArea, setSafeArea] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const [areaSize, setAreaSize] = useState({ width: 480, height: 480 });

  useEffect(() => {
    const node = area.current;
    if (!node) return;
    const measure = () => {
      const r = node.getBoundingClientRect();
      // Sisakan bantalan p-4 di tiap sisi.
      if (r.width > 0 && r.height > 0) setAreaSize({ width: Math.max(1, r.width - 32), height: Math.max(1, r.height - 32) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const stage = useRef<HTMLDivElement>(null);
  const keyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const editingRef = useRef<string | undefined>(undefined);
  const [editingId, setEditingId] = useState<string | undefined>();
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => () => clearTimeout(keyTimer.current), []);

  const scene = displayDoc.scenes[controller.sceneIndex];
  const choices = selectable(scene);
  const active = scene && selection?.sceneId === scene.id ? choices.find((e) => e.id === selection.elementId) : undefined;
  const select = (id: string | undefined) => {
    onSelect(id && scene ? { sceneId: scene.id, elementId: id } : undefined);
    const el = id ? choices.find((e) => e.id === id) : undefined;
    setAnnouncement(el ? t('studio.canvas.selected', { name: el.name }) : t('studio.canvas.deselected'));
  };
  const edit = (label: string, recipe: (d: Draft<ProjectDocumentData>) => void, gesture: string, keyboard: boolean) => {
    onEdit(label, recipe, gesture);
    if (!keyboard) return;
    clearTimeout(keyTimer.current);
    keyTimer.current = setTimeout(onEndGesture, KEY_GESTURE_MS);
  };
  const doMove = (id: string, dx: number, dy: number, gesture: string, keyboard = false) => {
    const sid = scene!.id;
    edit(t('studio.canvas.actions.move', { name: nameOf(id) }), (d) => void moveElement(d, sid, id, dx, dy), gesture, keyboard);
  };
  const doScale = (id: string, factor: number, gesture: string, keyboard = false) => {
    const sid = scene!.id;
    edit(t('studio.canvas.actions.scale', { name: nameOf(id) }), (d) => void scaleElement(d, sid, id, factor), gesture, keyboard);
  };
  const doRotate = (id: string, deg: number, gesture: string, keyboard = false) => {
    const sid = scene!.id;
    edit(t('studio.canvas.actions.rotate', { name: nameOf(id) }), (d) => void rotateElement(d, sid, id, deg), gesture, keyboard);
  };
  const nameOf = (id: string) => scene?.elements.find((e) => e.id === id)?.name ?? '';
  const startEdit = (id: string) => {
    select(id);
    editingRef.current = id;
    setEditingId(id);
  };
  const endEdit = (id: string, value: string | undefined) => {
    if (editingRef.current !== id) return; // blur setelah Enter/Esc: sudah ditangani
    editingRef.current = undefined;
    setEditingId(undefined);
    if (value !== undefined && scene) {
      const sid = scene.id;
      onEdit(t('studio.canvas.actions.text', { name: nameOf(id) }), (d) => void setElementText(d, sid, id, value));
    }
    stage.current?.focus();
  };

  const empty = timeline.total === 0;
  const sceneIndex = controller.sceneIndex;
  const time = framesToTimecode(player.frame, fps);
  const total = framesToTimecode(timeline.total, fps);
  const positionText = (frame: number) => {
    const idx = [...timeline.starts].reverse().findIndex((s) => s <= frame);
    const scene = idx === -1 ? 0 : timeline.starts.length - 1 - idx;
    return t('studio.preview.positionText', { scene: scene + 1, scenes: timeline.starts.length, time: framesToTimecode(frame, fps), total });
  };

  const run = (a: TransportAction) => {
    switch (a.type) {
      case 'toggle':
        controller.toggle();
        break;
      case 'seekBy':
        controller.seekBy(a.frames);
        break;
      case 'scene':
        controller.seekToScene(sceneIndex + a.delta);
        break;
      case 'start':
        controller.seek(0);
        break;
      case 'end':
        controller.seek(controller.lastFrame);
        break;
      case 'loopScene':
        toggleLoop();
        break;
    }
  };
  const stepScene = (delta: -1 | 1) => run({ type: 'scene', delta });
  const toggleLoop = () => {
    if (player.loop) {
      controller.setLoopRange(undefined);
      controller.setLoop(false);
    } else controller.loopScene(controller.sceneIndex);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // Hanya saat fokus tepat di kanvas: Spasi/panah pada tombol dan slider tetap milik kontrol itu sendiri.
    if (e.target !== e.currentTarget || empty) return;
    // Tab berpindah antar elemen sesuai urutan z; di ujung daftar Tab keluar dari kanvas seperti biasa.
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey && choices.length > 0) {
      const at = active ? choices.findIndex((c) => c.id === active.id) : -1;
      const next = at + (e.shiftKey ? -1 : 1);
      if (next >= 0 && next < choices.length) {
        e.preventDefault();
        select(choices[next]!.id);
      }
      return;
    }
    if (active) {
      const k = elementKeyAction(e);
      if (k) {
        e.preventDefault();
        const gesture = `key-${k.type}-${active.id}`;
        if (k.type === 'move') doMove(active.id, k.dx, k.dy, gesture, true);
        else if (k.type === 'scale') doScale(active.id, k.factor, gesture, true);
        else if (k.type === 'rotate') doRotate(active.id, k.deg, gesture, true);
        else if (k.type === 'edit') {
          if (active.type === 'text') startEdit(active.id);
        } else select(undefined);
        return;
      }
    }
    const action = transportAction(e, fps);
    if (!action) return;
    e.preventDefault();
    run(action);
  };

  const width = stageWidth(zoom, { width: docW, height: docH }, areaSize);
  const zoomOptions = ZOOM_STEPS.map((id) => ({ id, label: id === 'fit' ? t('studio.preview.zoomFit') : `${id}%` }));
  const aspectOptions = ASPECTS.map((id) => ({ id, label: id }));
  const onAspectChange = (k: string | null) => {
    const next = ASPECTS.find((a) => a === k);
    setViewAspect(next === doc.settings.aspect ? undefined : next);
  };

  const generatingStageText = generating
    ? generating.stage === 'repair'
      ? t('studio.preview.generating.repair')
      : generating.stage === 'critic'
        ? t('studio.preview.generating.critic')
        : t('studio.preview.generating.animate')
    : '';
  const generatingPct = generating ? Math.min(100, Math.max(0, Math.round(generating.pct))) : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {generating && !empty ? (
        <div role="status" aria-live="polite" className="flex shrink-0 items-center gap-3 border-b-2 border-ui-line bg-ui-surface px-3 py-2">
          <span aria-hidden="true" className="size-3.5 shrink-0 rounded-full border-2 border-ui-accent border-t-transparent motion-safe:animate-spin" />
          <span className="truncate text-label font-semibold text-ui-ink">
            {generatingStageText}
            {generating.detail ? ` (${generating.detail})` : ''}
          </span>
          <div className="h-2 w-28 shrink-0 overflow-hidden rounded-full bg-ui-overlay">
            <div className="h-full bg-ui-accent transition-[width] duration-300" style={{ width: `${generatingPct}%` }} />
          </div>
          <span className="shrink-0 text-caption font-semibold tabular-nums text-ui-ink-2">{generatingPct}%</span>
          {generating.onCancel ? (
            <Button size="sm" variant="secondary" onPress={generating.onCancel}>
              {t('studio.preview.generating.cancel')}
            </Button>
          ) : null}
        </div>
      ) : null}
      {reducedMotion ? (
        <p role="status" className="shrink-0 border-b-2 border-ui-line bg-ui-overlay px-3 py-2 text-caption font-semibold text-ui-ink">
          {t('studio.preview.reducedMotion')}
        </p>
      ) : null}
      <div ref={area} className="relative flex min-h-0 flex-1 items-center justify-center overflow-auto p-4" style={CHECKER}>
        {generating && empty ? (
          <div
            role="status"
            aria-live="polite"
            className="flex w-full max-w-md flex-col items-center gap-3 rounded-lg border-2 border-ui-line bg-ui-surface p-6 text-center shadow-lg"
          >
            <span aria-hidden="true" className="size-8 rounded-full border-3 border-ui-accent border-t-transparent motion-safe:animate-spin" />
            <p className="font-display text-h3 text-ui-ink">{generatingStageText}</p>
            <div className="w-full space-y-1">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-ui-overlay">
                <div className="h-full bg-ui-accent transition-[width] duration-300" style={{ width: `${generatingPct}%` }} />
              </div>
              <p className="text-caption font-semibold tabular-nums text-ui-ink-2">
                {generating.detail ? `${generating.detail} · ` : ''}
                {generatingPct}%
              </p>
            </div>
            <p className="text-body text-ui-ink-2">{t('studio.preview.generating.hint')}</p>
            {generating.onCancel ? (
              <Button size="sm" variant="secondary" onPress={generating.onCancel}>
                {t('studio.preview.generating.cancel')}
              </Button>
            ) : null}
          </div>
        ) : (
          /* Kanvas fokusable: pintasan transport aktif hanya saat fokus di sini (WCAG 2.1.4). */
          /* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- widget pemutar dengan keyboard sendiri */
          <div
            role="group"
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            aria-label={t('studio.preview.canvas')}
            aria-keyshortcuts={KEYSHORTCUTS}
            onKeyDown={onKeyDown}
            ref={stage}
            className="relative m-auto shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-canvas"
            style={{ width }}
          >
            <PreviewStage
              controller={controller}
              doc={displayDoc}
              initialWidth={width}
              showSafeArea={safeArea}
              {...(voiceLevel ? { voiceLevel } : {})}
              {...(assetUrl ? { assetUrl } : {})}
              {...(codeEnabled === false ? { codeEnabled: false } : {})}
            />
            {empty ? null : (
              <CanvasOverlay
                stageRef={stage}
                scene={scene}
                docWidth={docW}
                selectedId={active?.id}
                onSelect={(id) => {
                  select(id);
                  stage.current?.focus();
                }}
                onMove={(id, dx, dy, g) => doMove(id, dx, dy, g)}
                onScale={(id, f, g) => doScale(id, f, g)}
                onRotate={(id, deg, g) => doRotate(id, deg, g)}
                onGestureEnd={onEndGesture}
                onEditText={startEdit}
                editingId={editingId}
                onEditEnd={endEdit}
              />
            )}
          </div>
        )}
      </div>
      <div role="group" aria-label={t('studio.preview.transport')} className="flex shrink-0 flex-wrap items-end gap-3 border-t-2 border-ui-line bg-ui-surface px-3 py-2">
        <div className="flex items-center gap-1">
          <IconButton aria-label={t('studio.preview.prevScene')} icon={<Icon d={PATH.prev} />} shortcut="Alt+←" isDisabled={empty} onPress={() => stepScene(-1)} />
          <IconButton
            aria-label={player.playing ? t('studio.preview.pause') : t('studio.preview.play')}
            icon={<Icon d={player.playing ? PATH.pause : PATH.play} />}
            shortcut="Space"
            variant="secondary"
            isDisabled={empty}
            onPress={() => controller.toggle()}
          />
          <IconButton aria-label={t('studio.preview.nextScene')} icon={<Icon d={PATH.next} />} shortcut="Alt+→" isDisabled={empty} onPress={() => stepScene(1)} />
          <IconButton aria-label={t('studio.preview.loop')} icon={<Icon d={PATH.loop} />} shortcut="L" isDisabled={empty} isSelected={player.loop} onChange={() => toggleLoop()} />
        </div>
        <div className="min-w-48 flex-1">
          <Slider
            label={t('studio.preview.position')}
            minValue={0}
            maxValue={Math.max(1, timeline.total - 1)}
            step={1}
            value={Math.min(player.frame, Math.max(1, timeline.total - 1))}
            isDisabled={empty}
            valueText={positionText}
            onChange={(v) => controller.seek(v)}
          />
        </div>
        <p className="sr-only" aria-live="off">
          {time} / {total}
        </p>
        <p role="status" className="sr-only">
          {announcement}
        </p>
        <Select
          label={t('studio.preview.viewAs')}
          placeholder={t('studio.preview.viewAs')}
          options={aspectOptions}
          selectedKey={activeAspect}
          onSelectionChange={onAspectChange}
        />
        <Select
          label={t('studio.preview.zoom')}
          placeholder={t('studio.preview.zoom')}
          options={zoomOptions}
          selectedKey={zoom}
          onSelectionChange={(k) => {
            const next = ZOOM_STEPS.find((z) => z === k);
            if (next) setZoom(next);
          }}
        />
        <IconButton aria-label={t('studio.preview.safeArea')} icon={<Icon d={PATH.safe} />} isSelected={safeArea} onChange={setSafeArea} />
      </div>
    </div>
  );
}
