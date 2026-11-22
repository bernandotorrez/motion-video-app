import type { SceneData, SceneElementData } from '@gerak/scene-spec';
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { angleDelta, center, pickElement, pxToUnits, scaleFactor, type Box, type Candidate } from './geometry';

export interface CanvasOverlayProps {
  /** Elemen DOM yang memuat komposisi (mengandung `[data-gk-el]`). */
  stageRef: RefObject<HTMLElement | null>;
  scene: SceneData | undefined;
  docWidth: number;
  selectedId: string | undefined;
  onSelect: (id: string | undefined) => void;
  onMove: (id: string, dx: number, dy: number, gesture: string) => void;
  onScale: (id: string, factor: number, gesture: string) => void;
  onRotate: (id: string, deg: number, gesture: string) => void;
  onGestureEnd: () => void;
  /** Klik ganda pada elemen teks. */
  onEditText: (id: string) => void;
  editingId: string | undefined;
  onEditEnd: (id: string, value: string | undefined) => void;
}

type Drag = { kind: 'move' | 'scale' | 'rotate'; id: string; last: { x: number; y: number }; origin: { x: number; y: number }; gesture: string; unitPx: number };

const toBox = (r: DOMRect): Box => ({ left: r.left, top: r.top, width: r.width, height: r.height });

/** Elemen tingkat atas yang bisa dipilih di kanvas: terlihat dan tidak terkunci, berurutan belakang → depan. */
export function selectable(scene: SceneData | undefined): SceneElementData[] {
  return (scene?.elements ?? []).filter((e) => e.hidden !== true && e.locked !== true);
}

/** Efek latar yang menutupi area luas tidak ikut diperebutkan oleh klik (tetap bisa dipilih lewat Tab dan daftar lapisan). */
const NOT_CLICKABLE = new Set<SceneElementData['type']>(['particles']);

function measure(stage: HTMLElement | null, scene: SceneData | undefined, forClick = false): Candidate[] {
  if (!stage) return [];
  const out: Candidate[] = [];
  for (const el of selectable(scene)) {
    if (forClick && NOT_CLICKABLE.has(el.type)) continue;
    const node = stage.querySelector<HTMLElement>(`[data-gk-el="${CSS.escape(el.id)}"]`);
    if (!node || getComputedStyle(node).visibility === 'hidden') continue;
    out.push({ id: el.id, box: toBox(node.getBoundingClientRect()) });
  }
  return out;
}

/**
 * Lapisan interaksi di atas preview (docs/05 §7.2): klik memilih elemen paling depan di titik itu, seret badan untuk
 * memindah, pegangan sudut untuk skala dan pegangan atas untuk memutar. Semua gerakan satu gesture = satu langkah undo.
 * Padanan keyboard ada di `PreviewPanel` (panah, + −, , .). Kotak seleksi diposisikan lewat DOM langsung, bukan state.
 */
export function CanvasOverlay({ stageRef, scene, docWidth, selectedId, onSelect, onMove, onScale, onRotate, onGestureEnd, onEditText, editingId, onEditEnd }: CanvasOverlayProps) {
  const { t } = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const counter = useRef(0);
  const selected = selectedId ? selectable(scene).find((e) => e.id === selectedId) : undefined;

  // Tempatkan kotak seleksi (dan editor teks) pada kotak DOM elemen sebenarnya, termasuk animasi dan kamera.
  useLayoutEffect(() => {
    const host = root.current?.getBoundingClientRect();
    const hit = selected ? measure(stageRef.current, scene).find((c) => c.id === selected.id) : undefined;
    const place = (node: HTMLElement | null, pad: number) => {
      if (!node) return;
      if (!host || !hit) {
        node.style.display = 'none';
        return;
      }
      node.style.display = '';
      node.style.left = `${hit.box.left - host.left - pad}px`;
      node.style.top = `${hit.box.top - host.top - pad}px`;
      node.style.width = `${hit.box.width + pad * 2}px`;
      node.style.height = `${hit.box.height + pad * 2}px`;
    };
    place(box.current, 2);
    if (editor.current) {
      place(editor.current, 0);
      editor.current.style.minWidth = '160px';
      editor.current.style.minHeight = '40px';
    }
  });

  useLayoutEffect(() => {
    if (!editingId) return;
    editor.current?.focus();
    editor.current?.select();
  }, [editingId]);

  const pointer = (e: PointerEvent) => ({ x: e.clientX, y: e.clientY });
  const unitPx = () => (root.current && docWidth > 0 ? root.current.getBoundingClientRect().width / docWidth : 0);
  const begin = (kind: Drag['kind'], id: string, e: PointerEvent<HTMLElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    counter.current += 1;
    const hit = measure(stageRef.current, scene).find((c) => c.id === id);
    drag.current = { kind, id, last: pointer(e), origin: hit ? center(hit.box) : pointer(e), gesture: `${kind}-${counter.current}`, unitPx: unitPx() };
  };

  const onRootDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || editingId) return;
    const id = pickElement(measure(stageRef.current, scene, true), e.clientX, e.clientY);
    onSelect(id);
    if (id) begin('move', id, e);
  };
  const onMoveEvent = (e: PointerEvent<HTMLElement>) => {
    const d = drag.current;
    if (!d || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const now = pointer(e);
    if (d.kind === 'move') onMove(d.id, pxToUnits(now.x - d.last.x, d.unitPx), pxToUnits(now.y - d.last.y, d.unitPx), d.gesture);
    else if (d.kind === 'scale') onScale(d.id, scaleFactor(d.origin, d.last, now), d.gesture);
    else onRotate(d.id, angleDelta(d.origin, d.last, now), d.gesture);
    d.last = now;
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = undefined;
    onGestureEnd();
  };

  const handleDown = (kind: 'scale' | 'rotate', e: PointerEvent<HTMLElement>) => {
    if (!selected) return;
    e.stopPropagation();
    e.preventDefault();
    begin(kind, selected.id, e);
  };
  const onScaleDown = (e: PointerEvent<HTMLElement>) => handleDown('scale', e);
  const onRotateDown = (e: PointerEvent<HTMLElement>) => handleDown('rotate', e);

  const onEditorKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!editingId) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onEditEnd(editingId, undefined);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      e.stopPropagation();
      onEditEnd(editingId, e.currentTarget.value);
    } else e.stopPropagation(); // Spasi/panah/huruf di editor tidak boleh memicu pintasan kanvas
  };

  const editing = editingId ? selectable(scene).find((e) => e.id === editingId) : undefined;
  const corner = 'pointer-events-auto absolute size-3 rounded-sm border-2 border-ui-accent bg-ui-surface';

  return (
    // role=presentation: lapisan ini hanya penangkap pointer; padanan keyboard ada di kanvas induk.
    <div
      ref={root}
      role="presentation"
      className="absolute inset-0 touch-none"
      onPointerDown={onRootDown}
      onPointerMove={onMoveEvent}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onDoubleClick={(e) => {
        const id = pickElement(measure(stageRef.current, scene, true), e.clientX, e.clientY);
        const el = id ? selectable(scene).find((x) => x.id === id) : undefined;
        if (el?.type === 'text') onEditText(el.id);
      }}
    >
      {selected ? (
        <div ref={box} aria-hidden="true" className="pointer-events-none absolute border-2 border-ui-accent">
          <span className={`${corner} -left-1.5 -top-1.5 cursor-nwse-resize`} onPointerDown={onScaleDown} onPointerMove={onMoveEvent} onPointerUp={onUp} onPointerCancel={onUp} />
          <span className={`${corner} -right-1.5 -top-1.5 cursor-nesw-resize`} onPointerDown={onScaleDown} onPointerMove={onMoveEvent} onPointerUp={onUp} onPointerCancel={onUp} />
          <span className={`${corner} -bottom-1.5 -left-1.5 cursor-nesw-resize`} onPointerDown={onScaleDown} onPointerMove={onMoveEvent} onPointerUp={onUp} onPointerCancel={onUp} />
          <span className={`${corner} -bottom-1.5 -right-1.5 cursor-nwse-resize`} onPointerDown={onScaleDown} onPointerMove={onMoveEvent} onPointerUp={onUp} onPointerCancel={onUp} />
          <span
            className={`${corner} -top-6 left-1/2 -translate-x-1/2 cursor-grab rounded-full`}
            onPointerDown={onRotateDown}
            onPointerMove={onMoveEvent}
            onPointerUp={onUp}
            onPointerCancel={onUp}
          />
        </div>
      ) : null}
      {editing && editing.type === 'text' ? (
        <textarea
          ref={editor}
          aria-label={t('studio.canvas.editText')}
          defaultValue={editing.text}
          maxLength={2000}
          onKeyDown={onEditorKey}
          onBlur={(e) => editingId && onEditEnd(editingId, e.currentTarget.value)}
          className="absolute resize-none rounded-sm border-2 border-ui-accent bg-ui-surface p-1 text-body text-ui-ink outline-none"
        />
      ) : null}
    </div>
  );
}
