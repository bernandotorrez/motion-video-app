import { Button } from '@gerak/ui';
import type { KeyframeData, ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumField } from './fields';

type KeyframesRecord = NonNullable<SceneElementData['keyframes']>;
let copiedKeyframes: KeyframesRecord | undefined;

export function clearCopiedKeyframes() {
  copiedKeyframes = undefined;
}

interface DetailEditorProps {
  sceneId: string;
  el: SceneElementData;
  onEdit: (label: string, gesture: string, recipe: (draft: Draft<ProjectDocumentData>) => void) => void;
}

const BEZIER_RE = /cubic-bezier\(\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*,\s*([\d.-]+)\s*\)/i;
const DEFAULT_BEZIER: [number, number, number, number] = [0.22, 1, 0.36, 1];
const TRACK_KEYS = ['opacity', 'scale', 'x', 'y', 'rotation'] as const;

function parseBezier(easing: string | undefined): [number, number, number, number] {
  if (!easing) return DEFAULT_BEZIER;
  const m = BEZIER_RE.exec(easing);
  if (!m) return DEFAULT_BEZIER;
  return [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
}

/**
 * Editor Detail (T-163): Kurva Bezier numerik + preview SVG, Track Keyframe per properti + Copy/Paste antar elemen,
 * serta waypoint Motion Path keyboard-accessible (WCAG 2.5.7).
 */
export function DetailEditor({ sceneId, el, onEdit }: DetailEditorProps) {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [x1, y1, x2, y2] = parseBezier(el.enter?.easing);
  const pathD = `M 8 72 C ${Math.round(8 + x1 * 84)} ${Math.round(72 - y1 * 64)}, ${Math.round(8 + x2 * 84)} ${Math.round(72 - y2 * 64)}, 92 8`;

  const commitBezier = (index: 0 | 1 | 2 | 3) => (val: number) => {
    const next: [number, number, number, number] = [x1, y1, x2, y2];
    next[index] = Number(Math.max(-0.5, Math.min(2, val)).toFixed(2));
    const easing = `cubic-bezier(${next[0]}, ${next[1]}, ${next[2]}, ${next[3]})`;
    onEdit(t('studio.inspector.detail.bezierAction'), `bezier-${el.id}-${index}`, (d) => {
      const s = d.scenes.find((x) => x.id === sceneId);
      const target = s?.elements.find((x) => x.id === el.id);
      if (target) {
        target.enter = {
          preset: target.enter?.preset ?? 'fade',
          duration: target.enter?.duration ?? 20,
          easing,
        };
      }
    });
  };

  const addKeyframe = (prop: (typeof TRACK_KEYS)[number]) => () => {
    const atFrame = el.from + 30;
    const defaultValue = prop === 'opacity' || prop === 'scale' ? 1 : 0;
    onEdit(t('studio.inspector.detail.addKeyframeAction'), `kf-add-${el.id}`, (d) => {
      const s = d.scenes.find((x) => x.id === sceneId);
      const target = s?.elements.find((x) => x.id === el.id);
      if (!target) return;
      target.keyframes = target.keyframes ?? {};
      const list = [...((target.keyframes[prop] as KeyframeData[] | undefined) ?? [])];
      list.push({ frame: atFrame, value: defaultValue });
      list.sort((a, b) => a.frame - b.frame);
      target.keyframes[prop] = list;
    });
    setStatus(t('studio.inspector.detail.kfAdded', { prop }));
  };

  const handleCopyKeyframes = () => {
    copiedKeyframes = el.keyframes ? (JSON.parse(JSON.stringify(el.keyframes)) as KeyframesRecord) : {};
    setStatus(t('studio.inspector.detail.copied'));
  };

  const handlePasteKeyframes = () => {
    if (!copiedKeyframes) return;
    const clone = JSON.parse(JSON.stringify(copiedKeyframes)) as KeyframesRecord;
    onEdit(t('studio.inspector.detail.pasteAction'), `kf-paste-${el.id}`, (d) => {
      const s = d.scenes.find((x) => x.id === sceneId);
      const target = s?.elements.find((x) => x.id === el.id);
      if (target) target.keyframes = clone;
    });
    setStatus(t('studio.inspector.detail.pasted'));
  };

  const nudgeWaypoint = (idx: number, dx: number, dy: number) => () => {
    if (el.type !== 'route') return;
    onEdit(t('studio.inspector.detail.pathAction'), `path-${el.id}-${idx}`, (d) => {
      const s = d.scenes.find((x) => x.id === sceneId);
      const target = s?.elements.find((x) => x.id === el.id);
      if (target?.type === 'route' && target.points[idx]) {
        const pt = target.points[idx]!;
        target.points[idx] = [pt[0] + dx, pt[1] + dy];
      }
    });
  };

  const activeTracks = el.keyframes ? Object.keys(el.keyframes) : [];

  return (
    <section aria-labelledby="detail-editor-heading" className="mt-2 flex flex-col gap-3 border-t-2 border-ui-line pt-3">
      <h3 id="detail-editor-heading" className="text-label font-bold text-ui-ink">
        {t('studio.inspector.detail.heading')}
      </h3>

      {/* Kurva Bezier + 4 input angka aksesibel */}
      <div className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-raised p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-caption font-semibold text-ui-ink">{t('studio.inspector.detail.bezierLabel')}</span>
          <svg aria-hidden="true" viewBox="0 0 100 80" className="h-12 w-16 rounded-sm border border-ui-line bg-ui-surface text-ui-accent">
            <path d={pathD} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          <NumField label={t('studio.inspector.detail.x1')} value={x1} min={0} max={1} step={0.05} onCommit={commitBezier(0)} />
          <NumField label={t('studio.inspector.detail.y1')} value={y1} min={-0.5} max={2} step={0.05} onCommit={commitBezier(1)} />
          <NumField label={t('studio.inspector.detail.x2')} value={x2} min={0} max={1} step={0.05} onCommit={commitBezier(2)} />
          <NumField label={t('studio.inspector.detail.y2')} value={y2} min={-0.5} max={2} step={0.05} onCommit={commitBezier(3)} />
        </div>
      </div>

      {/* Track Keyframe + Copy/Paste */}
      <div className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-raised p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-caption font-semibold text-ui-ink">{t('studio.inspector.detail.keyframesLabel')}</span>
          <div className="flex gap-1.5">
            <Button size="sm" variant="ghost" onPress={handleCopyKeyframes}>
              {t('studio.inspector.detail.copyKf')}
            </Button>
            <Button size="sm" variant="ghost" onPress={handlePasteKeyframes}>
              {t('studio.inspector.detail.pasteKf')}
            </Button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TRACK_KEYS.map((prop) => (
            <Button key={prop} size="sm" variant="secondary" onPress={addKeyframe(prop)}>
              {t('studio.inspector.detail.addKfProp', { prop })}
            </Button>
          ))}
        </div>
        {activeTracks.length > 0 ? (
          <p className="text-caption text-ui-ink-2">
            {t('studio.inspector.detail.activeTracks', { tracks: activeTracks.join(', ') })}
          </p>
        ) : null}
      </div>

      {/* Motion path non-drag waypoint nudge untuk Route */}
      {el.type === 'route' ? (
        <div className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-raised p-2.5">
          <span className="text-caption font-semibold text-ui-ink">{t('studio.inspector.detail.pathLabel')}</span>
          <ul className="flex flex-col gap-1.5">
            {el.points.map((pt, i) => (
              <li key={i} className="flex items-center justify-between gap-2 text-caption">
                <span className="tabular-nums text-ui-ink">{t('studio.inspector.detail.pointLabel', { index: i + 1, x: Math.round(pt[0]), y: Math.round(pt[1]) })}</span>
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" onPress={nudgeWaypoint(i, -10, 0)}>{t('studio.inspector.detail.nudgeLeft')}</Button>
                  <Button size="sm" variant="ghost" onPress={nudgeWaypoint(i, 10, 0)}>{t('studio.inspector.detail.nudgeRight')}</Button>
                  <Button size="sm" variant="ghost" onPress={nudgeWaypoint(i, 0, -10)}>{t('studio.inspector.detail.nudgeUp')}</Button>
                  <Button size="sm" variant="ghost" onPress={nudgeWaypoint(i, 0, 10)}>{t('studio.inspector.detail.nudgeDown')}</Button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <p role="status" className="sr-only">
        {status}
      </p>
    </section>
  );
}
