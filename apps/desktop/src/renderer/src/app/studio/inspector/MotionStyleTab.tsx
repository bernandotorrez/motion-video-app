import { Button, Slider, ToggleButton, ToggleGroup } from '@gerak/ui';
import { DEFAULT_VIBE, MOTION_STYLE_PRESETS, type VibeValues } from '@gerak/engine';
import type { MotionStyleData, ProjectDocumentData, SceneData, SceneElementData } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NumField } from './fields';

export type MotionScope = 'project' | 'scene' | 'element';

const VIBE_KEYS: readonly (keyof VibeValues)[] = ['energy', 'mood', 'tempo', 'camera', 'density', 'texture'];
const SCOPES: readonly MotionScope[] = ['project', 'scene', 'element'];

interface MotionStyleTabProps {
  doc: ProjectDocumentData;
  scene: SceneData | undefined;
  el: SceneElementData | undefined;
  onEdit: (label: string, gesture: string, recipe: (draft: Draft<ProjectDocumentData>) => void) => void;
  onEndGesture: () => void;
  onToggleCompareOriginal?: (holding: boolean) => void;
}

function readScopeStyle(
  scope: MotionScope,
  doc: ProjectDocumentData,
  scene: SceneData | undefined,
  el: SceneElementData | undefined,
): MotionStyleData | undefined {
  if (scope === 'element' && el?.motionStyle) return el.motionStyle;
  if (scope === 'scene' && scene?.motionStyle) return scene.motionStyle;
  return doc.settings.motionStyle;
}

/**
 * Tab Inspector "Gaya Gerak" (T-162): cakupan proyek/adegan/elemen, 6 slider + NumberField, 6 preset chip,
 * ekspor/impor preset JSON, dan bandingkan sebelum/sesudah (tahan tombol B).
 */
export function MotionStyleTab({ doc, scene, el, onEdit, onEndGesture, onToggleCompareOriginal }: MotionStyleTabProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language ?? 'id').startsWith('en') ? 'en' : 'id';
  const [scope, setScope] = useState<MotionScope>('project');
  const [comparing, setComparing] = useState(false);
  const [exportedJson, setExportedJson] = useState<string>('');
  const [importError, setImportError] = useState<string>('');

  const activeScope: MotionScope = scope === 'element' && !el ? 'scene' : scope === 'scene' && !scene ? 'project' : scope;
  const currentStyle = readScopeStyle(activeScope, doc, scene, el);
  const currentVibe: VibeValues = currentStyle?.vibe ?? DEFAULT_VIBE;

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
        setComparing(true);
        onToggleCompareOriginal?.(true);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'b') {
        setComparing(false);
        onToggleCompareOriginal?.(false);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [onToggleCompareOriginal]);

  const applyVibePatch = (patch: Partial<VibeValues>, gestureSuffix: string, presetId?: string) => {
    const nextVibe: VibeValues = { ...currentVibe, ...patch };
    const nextStyle: MotionStyleData = {
      vibe: nextVibe,
      ...(presetId ? { presetId } : currentStyle?.presetId && !Object.keys(patch).length ? { presetId: currentStyle.presetId } : {}),
    };
    onEdit(t('studio.inspector.motionStyle.action'), `motion-${activeScope}-${gestureSuffix}`, (draft) => {
      if (activeScope === 'project') {
        draft.settings.motionStyle = nextStyle;
      } else if (activeScope === 'scene' && scene) {
        const s = draft.scenes.find((x) => x.id === scene.id);
        if (s) s.motionStyle = nextStyle;
      } else if (activeScope === 'element' && scene && el) {
        const s = draft.scenes.find((x) => x.id === scene.id);
        const target = s?.elements.find((x) => x.id === el.id);
        if (target) target.motionStyle = nextStyle;
      }
    });
  };

  const handleScopeChange = (keys: Set<unknown> | 'all') => {
    if (keys === 'all') return;
    const hit = SCOPES.find((s) => keys.has(s));
    if (hit) setScope(hit);
  };

  const handlePresetPress = (id: string, vibe: VibeValues) => () => {
    applyVibePatch(vibe, `preset-${id}`, id);
    onEndGesture();
  };

  const handleSliderChange = (key: keyof VibeValues) => (val: number) => {
    applyVibePatch({ [key]: val }, key);
  };

  const handleNumCommit = (key: keyof VibeValues) => (val: number) => {
    applyVibePatch({ [key]: Math.max(0, Math.min(100, val)) }, key);
    onEndGesture();
  };

  const handleExportJson = () => {
    setImportError('');
    setExportedJson(JSON.stringify({ vibe: currentVibe, presetId: currentStyle?.presetId }, null, 2));
  };

  const handleImportJson = () => {
    try {
      const parsed = JSON.parse(exportedJson || '{}') as { vibe?: Partial<VibeValues>; presetId?: string };
      if (!parsed.vibe || typeof parsed.vibe.energy !== 'number') {
        setImportError(t('studio.inspector.motionStyle.importError'));
        return;
      }
      setImportError('');
      applyVibePatch(parsed.vibe, 'import', parsed.presetId);
      onEndGesture();
    } catch {
      setImportError(t('studio.inspector.motionStyle.importError'));
    }
  };

  const handleCompareDown = () => {
    setComparing(true);
    onToggleCompareOriginal?.(true);
  };
  const handleCompareUp = () => {
    setComparing(false);
    onToggleCompareOriginal?.(false);
  };

  return (
    <div className="flex flex-col gap-4 pt-3">
      <div className="flex flex-col gap-1">
        <span className="text-label font-semibold text-ui-ink">{t('studio.inspector.motionStyle.scopeLabel')}</span>
        <ToggleGroup
          aria-label={t('studio.inspector.motionStyle.scopeLabel')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[activeScope]}
          onSelectionChange={handleScopeChange}
        >
          <ToggleButton id="project">{t('studio.inspector.motionStyle.scopes.project')}</ToggleButton>
          <ToggleButton id="scene" isDisabled={!scene}>
            {t('studio.inspector.motionStyle.scopes.scene')}
          </ToggleButton>
          <ToggleButton id="element" isDisabled={!el}>
            {t('studio.inspector.motionStyle.scopes.element')}
          </ToggleButton>
        </ToggleGroup>
      </div>

      <div className="flex flex-col gap-2">
        <span className="text-label font-semibold text-ui-ink">{t('studio.inspector.motionStyle.presetsLabel')}</span>
        <div className="flex flex-wrap gap-1.5">
          {MOTION_STYLE_PRESETS.map((p) => (
            <Button
              key={p.id}
              size="sm"
              variant={currentStyle?.presetId === p.id ? 'primary' : 'secondary'}
              onPress={handlePresetPress(p.id, p.vibe)}
            >
              {p.name[lang]}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {VIBE_KEYS.map((k) => {
          const val = Math.round(currentVibe[k]);
          return (
            <div key={k} className="grid grid-cols-[1fr_84px] items-end gap-2">
              <Slider
                label={t(`studio.inspector.motionStyle.vibe.${k}`)}
                minValue={0}
                maxValue={100}
                step={1}
                value={val}
                valueText={(v) => t('studio.inspector.motionStyle.valuePercent', { value: Math.round(v) })}
                onChange={handleSliderChange(k)}
                onChangeEnd={onEndGesture}
              />
              <NumField
                label={t(`studio.inspector.motionStyle.vibeNum.${k}`)}
                value={val}
                min={0}
                max={100}
                onCommit={handleNumCommit(k)}
              />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-ui-line bg-ui-raised p-2">
        <button
          type="button"
          onMouseDown={handleCompareDown}
          onMouseUp={handleCompareUp}
          onMouseLeave={handleCompareUp}
          className="rounded-sm border border-ui-line bg-ui-surface px-2.5 py-1 text-caption font-semibold text-ui-ink outline-none focus-visible:ring-2 focus-visible:ring-ui-focus"
        >
          {comparing ? t('studio.inspector.motionStyle.comparingActive') : t('studio.inspector.motionStyle.compareHold')}
        </button>
        <Button size="sm" variant="ghost" onPress={handleExportJson}>
          {t('studio.inspector.motionStyle.exportPreset')}
        </Button>
        <Button size="sm" variant="ghost" onPress={handleImportJson}>
          {t('studio.inspector.motionStyle.importPreset')}
        </Button>
      </div>

      {exportedJson ? (
        <textarea
          aria-label={t('studio.inspector.motionStyle.presetJsonLabel')}
          value={exportedJson}
          onChange={(e) => setExportedJson(e.target.value)}
          rows={4}
          className="w-full rounded-md border border-ui-line bg-ui-canvas p-2 font-mono text-caption text-ui-ink"
        />
      ) : null}
      {importError ? (
        <p role="alert" className="text-caption font-semibold text-ui-danger">
          {importError}
        </p>
      ) : null}
    </div>
  );
}
