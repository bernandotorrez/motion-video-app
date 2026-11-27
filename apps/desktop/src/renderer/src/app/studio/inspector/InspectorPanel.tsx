import { Button, ColorPicker, Select, Slider, Switch, Tab, TabList, TabPanel, Tabs, TextArea, ToggleButton, ToggleGroup, type Swatch } from '@gerak/ui';
import { AMBIENT_PRESETS, NAMED_EASINGS, RECIPE_IDS, THEME_IDS, type ProjectDocumentData, type SceneData, type SceneElementData } from '@gerak/scene-spec';
import { resolveThemeColorFor } from '@gerak/themes';
import { useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import type { PlayerController } from '../../../studio/player';
import { locate } from '../canvas/elementOps';
import { trimScene } from '../timeline/sceneOps';
import { CommitTextField, EasingCurve, NumField, useGestureEdit, type Recipe } from './fields';
import { CodeStyle, type CodeAccess } from './CodeStyle';
import { DetailEditor } from './DetailEditor';
import { MotionStyleTab } from './MotionStyleTab';
import {
  addSceneAmbient, DIRECTIONAL_TRANSITIONS, ENTRY_PRESETS, MAX_AMBIENT_PER_SCENE, RANGES, removeSceneAmbient,
  setAnimation, setCaptionPosition, setCaptionsEnabled, setDurationLocked, setElementTiming, setProjectTitle, setSceneAmbientIntensity,
  setSceneBackgroundColor, setSceneLook, setSceneName, setSceneRecipe, setSceneTransition, setShapeStyle, setStoryboardNarration,
  setTextStyle, setThemeId, setTransformValue, TEXTURE_KINDS, TRANSITION_TYPES, type AnimationPatch, type TextureKind, type TransformField,
} from './inspectorOps';

export interface InspectorSelection {
  sceneId: string;
  elementId: string;
}

export interface InspectorPanelProps {
  doc: ProjectDocumentData;
  controller: PlayerController;
  selection: InspectorSelection | undefined;
  onEdit: (label: string, recipe: Recipe, gesture?: string) => void;
  onEndGesture: () => void;
  /** Hak & kepercayaan elemen code; tanpa ini elemen code diperlakukan sebagai Gratis + dipercaya. */
  codeAccess?: CodeAccess;
}

type TabKey = 'project' | 'scene' | 'element' | 'style' | 'motion';

/** Swatch bawaan sementara sampai katalog tema nyata ada (token `$…` belum bisa diresolusi ke warna). */
const SWATCHES: readonly Swatch[] = [
  { id: 'white', name: 'Putih', hex: '#FFFFFF' },
  { id: 'ink', name: 'Tinta', hex: '#0C2A33' },
  { id: 'orange', name: 'Jingga', hex: '#FF9A52' },
  { id: 'teal', name: 'Hijau toska', hex: '#2FB7A8' },
  { id: 'yellow', name: 'Kuning', hex: '#F2C94C' },
  { id: 'red', name: 'Merah', hex: '#E4572E' },
  { id: 'blue', name: 'Biru', hex: '#4D7CFE' },
  { id: 'purple', name: 'Ungu', hex: '#9B5DE5' },
];
const isHex = (c: string | undefined): c is string => c !== undefined && /^#[0-9A-Fa-f]{6}$/.test(c);
const WEIGHTS = [100, 200, 300, 400, 500, 600, 700, 800, 900] as const;
const CAPTION_POSITIONS = ['bottom', 'center', 'top'] as const;
const DIRECTIONS = ['left', 'right', 'up', 'down'] as const;
const ALIGNS = ['left', 'center', 'right'] as const;
const FALLBACK_COLOR = '#FFFFFF';
const NO_PRESET = 'none';
const DEFAULT_EASING = 'linear';
const OPACITY_PERCENT = 100;
/** Nilai bawaan engine bila properti transform tidak ditulis di dokumen: kolom menampilkan nilai efektif, bukan kosong. */
const TRANSFORM_DEFAULTS: Record<TransformField, number | undefined> = { x: 0, y: 0, width: undefined, height: undefined, rotation: 0, scale: 1, opacity: 1 };

/** Kolom warna dengan indikator kontras. Token tema (`$…`) diresolusi lewat palet `@gerak/themes`. */
function ColorField({ label, value, background, themeId, onChange }: { label: string; value: string | undefined; background: string | undefined; themeId: string; onChange: (hex: string) => void }) {
  const { t } = useTranslation();
  const resolvedVal = value ? resolveThemeColorFor(themeId, value) : undefined;
  const resolvedBg = background ? resolveThemeColorFor(themeId, background) : undefined;
  const unresolvedToken = value !== undefined && !isHex(resolvedVal);
  const unresolvedBg = !isHex(resolvedBg);
  return (
    <div className="flex flex-col gap-1">
      <ColorPicker
        label={label}
        value={isHex(resolvedVal) ? resolvedVal : FALLBACK_COLOR}
        onChange={onChange}
        swatches={SWATCHES}
        background={isHex(resolvedBg) ? resolvedBg : FALLBACK_COLOR}
        contrastLabel={(ratio, ok) => t(ok ? 'studio.inspector.contrastOk' : 'studio.inspector.contrastLow', { ratio: ratio.toFixed(1).replace('.', ',') })}
        invalidMessage={t('studio.inspector.errors.hex')}
        hexLabel={t('studio.inspector.hex')}
        swatchesLabel={t('studio.inspector.swatches')}
      />
      {unresolvedToken ? <p className="text-caption text-ui-ink-2">{t('studio.inspector.tokenColor', { token: value })}</p> : null}
      {unresolvedBg ? <p className="text-caption text-ui-ink-2">{t('studio.inspector.tokenBackground')}</p> : null}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-b-2 border-ui-line pb-4 last:border-b-0">
      <h3 className="text-label font-bold text-ui-ink">{title}</h3>
      {children}
    </section>
  );
}

/**
 * Inspector (docs/06 §4.5, T-070): Proyek · Adegan · Elemen · Gaya. Perubahan langsung diterapkan ke dokumen (pratinjau ikut
 * berubah di render yang sama) sebagai langkah undo berlabel; nilai tak valid ditolak dengan pesan.
 */
export function InspectorPanel({ doc, controller, selection, onEdit, onEndGesture, codeAccess }: InspectorPanelProps) {
  const { t } = useTranslation();
  const sceneIndex = useSyncExternalStore(controller.subscribe, () => controller.sceneIndex, () => 0);
  const scene = doc.scenes[sceneIndex];
  const found = scene && selection?.sceneId === scene.id ? locate(doc, scene.id, selection.elementId)?.element : undefined;
  const [picked, setPicked] = useState<TabKey | undefined>();
  const tab: TabKey = picked === 'element' || picked === 'style' ? (found ? picked : 'scene') : (picked ?? (found ? 'element' : 'scene'));
  const edit = useGestureEdit(onEdit, onEndGesture);

  return (
    <Tabs selectedKey={tab} onSelectionChange={(k) => setPicked(k as TabKey)}>
      <TabList aria-label={t('studio.inspector.tabs')}>
        <Tab id="project">{t('studio.inspector.project')}</Tab>
        <Tab id="scene">{t('studio.inspector.scene')}</Tab>
        <Tab id="element" isDisabled={!found}>{t('studio.inspector.element')}</Tab>
        <Tab id="style" isDisabled={!found}>{t('studio.inspector.style')}</Tab>
        <Tab id="motion">{t('studio.inspector.motion')}</Tab>
      </TabList>
      <TabPanel id="project">
        <ProjectTab doc={doc} edit={edit} />
      </TabPanel>
      <TabPanel id="scene">{scene ? <SceneTab doc={doc} scene={scene} edit={edit} onEndGesture={onEndGesture} /> : <p className="text-body text-ui-ink-2">{t('studio.inspector.noScene')}</p>}</TabPanel>
      <TabPanel id="element">{scene && found ? <ElementTab scene={scene} el={found} edit={edit} /> : null}</TabPanel>
      <TabPanel id="style">{scene && found ? <StyleTab themeId={doc.settings.themeId} scene={scene} el={found} edit={edit} codeAccess={codeAccess} /> : null}</TabPanel>
      <TabPanel id="motion">
        <MotionStyleTab doc={doc} scene={scene} el={found} onEdit={edit} onEndGesture={onEndGesture} />
        {scene && found ? <DetailEditor sceneId={scene.id} el={found} onEdit={edit} /> : null}
      </TabPanel>
    </Tabs>
  );
}

type Edit = ReturnType<typeof useGestureEdit>;

function ProjectTab({ doc, edit }: { doc: ProjectDocumentData; edit: Edit }) {
  const { t } = useTranslation();
  const onTitle = (v: string) => edit(t('studio.inspector.actions.projectTitle'), 'project-title', (d) => void setProjectTitle(d, v));
  const onTheme = (k: string | null) => {
    if (k) edit(t('studio.inspector.actions.theme'), 'theme', (d) => void setThemeId(d, k));
  };
  const onCaptions = (on: boolean) => edit(t('studio.inspector.actions.captions'), 'captions', (d) => void setCaptionsEnabled(d, on));
  const onCaptionPosition = (k: string | null) => {
    const position = CAPTION_POSITIONS.find((x) => x === k);
    if (position) edit(t('studio.inspector.actions.captionPosition'), 'caption-position', (d) => void setCaptionPosition(d, position));
  };
  const themeOptions = THEME_IDS.map((id) => ({ id, label: id }));
  const positionOptions = CAPTION_POSITIONS.map((id) => ({ id, label: t(`studio.inspector.captionPositions.${id}`) }));
  return (
    <div className="flex flex-col gap-4 pt-3">
      <CommitTextField label={t('studio.inspector.projectTitle')} value={doc.meta.title} maxLength={120} onCommit={onTitle} />
      <Select label={t('studio.inspector.theme')} placeholder={t('studio.inspector.theme')} options={themeOptions} selectedKey={doc.settings.themeId} onSelectionChange={onTheme} />
      <dl className="grid grid-cols-2 gap-2 text-body">
        <dt className="text-ui-ink-2">{t('studio.inspector.aspect')}</dt>
        <dd className="font-semibold text-ui-ink">{`${doc.settings.width} × ${doc.settings.height}`}</dd>
        <dt className="text-ui-ink-2">{t('studio.inspector.fps')}</dt>
        <dd className="font-semibold text-ui-ink">{doc.settings.fps}</dd>
      </dl>
      <p className="text-caption text-ui-ink-2">{t('studio.inspector.fixedAfterCreate')}</p>
      <Switch isSelected={doc.captions.enabled} onChange={onCaptions}>
        {t('studio.inspector.captions')}
      </Switch>
      <Select
        label={t('studio.inspector.captionPosition')}
        placeholder={t('studio.inspector.captionPosition')}
        isDisabled={!doc.captions.enabled}
        options={positionOptions}
        selectedKey={doc.captions.style.position}
        onSelectionChange={onCaptionPosition}
      />
    </div>
  );
}

function SceneTab({ doc, scene, edit, onEndGesture }: { doc: ProjectDocumentData; scene: SceneData; edit: Edit; onEndGesture: () => void }) {
  const { t } = useTranslation();
  const { fps } = doc.settings;
  const card = doc.storyboard.find((c) => c.id === scene.storyboardId);
  const bg = scene.background.kind === 'solid' ? scene.background.color : undefined;
  const tr = scene.transitionIn;
  const sid = scene.id;
  const [newAmbient, setNewAmbient] = useState<string>(AMBIENT_PRESETS[0]);
  const act = (key: string) => t(`studio.inspector.actions.${key}`, { name: scene.name });
  const lookAction = act('sceneLook');
  const ambientAction = act('sceneAmbient');
  const onName = (v: string) => edit(act('sceneName'), `scene-name-${sid}`, (d) => void setSceneName(d, sid, v));
  const onRecipe = (k: string | null) => {
    if (k) edit(act('sceneRecipe'), `scene-recipe-${sid}`, (d) => void setSceneRecipe(d, sid, k));
  };
  const onDuration = (frames: number) => edit(t('studio.timeline.actions.trim', { name: scene.name }), `scene-duration-${sid}`, (d) => void trimScene(d, sid, frames));
  const onLock = (on: boolean) => edit(act('durationLock'), `scene-lock-${sid}`, (d) => void setDurationLocked(d, sid, on));
  const onBackground = (hex: string) => edit(act('background'), `scene-bg-${sid}`, (d) => void setSceneBackgroundColor(d, sid, hex));
  const onTransitionType = (k: string | null) => {
    const type = TRANSITION_TYPES.find((x) => x === k);
    if (type) edit(act('transition'), `scene-transition-${sid}`, (d) => void setSceneTransition(d, sid, { type }));
  };
  const onTransitionDuration = (duration: number) => edit(act('transition'), `scene-transition-d-${sid}`, (d) => void setSceneTransition(d, sid, { duration }));
  const onDirection = (k: string | null) => {
    const direction = DIRECTIONS.find((x) => x === k);
    if (direction) edit(act('transition'), `scene-transition-dir-${sid}`, (d) => void setSceneTransition(d, sid, { direction }));
  };
  const onNarration = (v: string) => {
    if (card) edit(act('narration'), `narration-${card.id}`, (d) => void setStoryboardNarration(d, card.id, v));
  };
  const typeOptions = TRANSITION_TYPES.filter((x) => x !== 'match-cut').map((id) => ({ id, label: t(`studio.inspector.transitions.${id}`) }));
  const directionOptions = DIRECTIONS.map((id) => ({ id, label: t(`studio.inspector.directions.${id}`) }));
  const recipeOptions = RECIPE_IDS.map((id) => ({ id, label: t(`studio.inspector.recipes.${id}`) }));
  const textureOptions = TEXTURE_KINDS.map((id) => ({ id, label: t(`studio.inspector.look.textures.${id}`) }));
  const ambientOptions = AMBIENT_PRESETS.map((id) => ({ id, label: t(`studio.inspector.ambient.presets.${id}`) }));
  const frameToSec = (f: number) => f / fps;
  const secToFrame = (s: number) => Math.round(s * fps);
  const grainPct = Math.round((scene.look?.grain?.amount ?? 0) * 100);
  const vignettePct = Math.round((scene.look?.vignette?.strength ?? 0) * 100);
  const bloomPct = Math.round((scene.look?.bloom?.intensity ?? 0) * 100);
  const textureKind: TextureKind = scene.look?.texture?.kind ?? 'none';
  const texturePct = Math.round((scene.look?.texture?.opacity ?? 0) * 100);
  const pctText = (v: number) => `${Math.round(v)}%`;
  return (
    <div className="flex flex-col gap-5 pt-3">
      <Section title={t('studio.inspector.general')}>
        <CommitTextField label={t('studio.inspector.sceneName')} value={scene.name} maxLength={80} onCommit={onName} />
        <Select label={t('studio.inspector.recipe')} placeholder={t('studio.inspector.recipe')} options={recipeOptions} selectedKey={scene.recipe} onSelectionChange={onRecipe} />
        <NumField
          label={t('studio.inspector.sceneDuration')}
          value={scene.durationInFrames}
          min={Math.max(1, Math.round(fps / 2))}
          max={RANGES.sceneDuration[1]}
          step={0.5}
          suffix={t('studio.inspector.secUnit')}
          toDisplay={frameToSec}
          fromDisplay={secToFrame}
          onCommit={onDuration}
        />
        <Switch isSelected={scene.durationLocked} onChange={onLock}>
          {t('studio.inspector.lockDuration')}
        </Switch>
      </Section>
      {scene.background.kind === 'solid' ? (
        <Section title={t('studio.inspector.background')}>
          <ColorField label={t('studio.inspector.backgroundColor')} value={bg} background={undefined} themeId={doc.settings.themeId} onChange={onBackground} />
        </Section>
      ) : null}
      <Section title={t('studio.inspector.look.section')}>
        <Slider
          label={t('studio.inspector.look.grain')}
          minValue={0}
          maxValue={100}
          step={5}
          value={grainPct}
          valueText={pctText}
          onChange={(v) => edit(lookAction, `look-grain-${sid}`, (d) => void setSceneLook(d, sid, { grainAmount: v / 100 }))}
          onChangeEnd={onEndGesture}
        />
        <Slider
          label={t('studio.inspector.look.vignette')}
          minValue={0}
          maxValue={100}
          step={5}
          value={vignettePct}
          valueText={pctText}
          onChange={(v) => edit(lookAction, `look-vignette-${sid}`, (d) => void setSceneLook(d, sid, { vignetteStrength: v / 100 }))}
          onChangeEnd={onEndGesture}
        />
        <Slider
          label={t('studio.inspector.look.bloom')}
          minValue={0}
          maxValue={300}
          step={5}
          value={bloomPct}
          valueText={pctText}
          onChange={(v) => edit(lookAction, `look-bloom-${sid}`, (d) => void setSceneLook(d, sid, { bloomIntensity: v / 100 }))}
          onChangeEnd={onEndGesture}
        />
        <Select
          label={t('studio.inspector.look.textureKind')}
          placeholder={t('studio.inspector.look.textureKind')}
          options={textureOptions}
          selectedKey={textureKind}
          onSelectionChange={(k) => {
            const kind = TEXTURE_KINDS.find((x) => x === k);
            if (kind) edit(lookAction, `look-tex-kind-${sid}`, (d) => void setSceneLook(d, sid, { textureKind: kind, ...(kind === 'none' ? { textureOpacity: 0 } : scene.look?.texture?.opacity ? {} : { textureOpacity: 0.25 }) }));
          }}
        />
        <Slider
          label={t('studio.inspector.look.textureOpacity')}
          minValue={0}
          maxValue={100}
          step={5}
          isDisabled={textureKind === 'none'}
          value={texturePct}
          valueText={pctText}
          onChange={(v) => edit(lookAction, `look-tex-op-${sid}`, (d) => void setSceneLook(d, sid, { textureOpacity: v / 100 }))}
          onChangeEnd={onEndGesture}
        />
      </Section>
      <Section title={t('studio.inspector.ambient.section')}>
        {scene.ambient.length === 0 ? (
          <p className="text-caption text-ui-ink-2">{t('studio.inspector.ambient.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {scene.ambient.map((item, idx) => {
              const name = t(`studio.inspector.ambient.presets.${item.preset}`);
              return (
                <li key={`${item.preset}-${idx}`} className="flex flex-col gap-2 rounded-md border-2 border-ui-line bg-ui-raised p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-label font-semibold text-ui-ink">{name}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-label={t('studio.inspector.ambient.remove', { name })}
                      onPress={() => {
                        edit(ambientAction, `ambient-rm-${sid}-${idx}`, (d) => void removeSceneAmbient(d, sid, idx));
                        onEndGesture();
                      }}
                    >
                      ×
                    </Button>
                  </div>
                  <Slider
                    label={t('studio.inspector.ambient.intensity', { name })}
                    minValue={0}
                    maxValue={100}
                    step={5}
                    value={Math.round(item.intensity * 100)}
                    valueText={pctText}
                    onChange={(v) => edit(ambientAction, `ambient-int-${sid}-${idx}`, (d) => void setSceneAmbientIntensity(d, sid, idx, v / 100))}
                    onChangeEnd={onEndGesture}
                  />
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <Select
              label={t('studio.inspector.ambient.presetLabel')}
              placeholder={t('studio.inspector.ambient.presetLabel')}
              options={ambientOptions}
              selectedKey={newAmbient}
              onSelectionChange={(k) => k && setNewAmbient(k)}
            />
          </div>
          <Button
            variant="secondary"
            size="md"
            isDisabled={scene.ambient.length >= MAX_AMBIENT_PER_SCENE}
            onPress={() => {
              edit(ambientAction, `ambient-add-${sid}`, (d) => void addSceneAmbient(d, sid, newAmbient));
              onEndGesture();
            }}
          >
            {t('studio.inspector.ambient.add')}
          </Button>
        </div>
      </Section>
      <Section title={t('studio.inspector.transitionIn')}>
        <Select label={t('studio.inspector.transitionType')} placeholder={t('studio.inspector.transitionType')} options={typeOptions} selectedKey={tr?.type ?? null} onSelectionChange={onTransitionType} />
        {tr && tr.type !== 'cut' ? (
          <NumField
            label={t('studio.inspector.transitionDuration')}
            value={tr.duration}
            min={RANGES.transitionDuration[0]}
            max={RANGES.transitionDuration[1]}
            step={0.1}
            suffix={t('studio.inspector.secUnit')}
            toDisplay={frameToSec}
            fromDisplay={secToFrame}
            onCommit={onTransitionDuration}
          />
        ) : null}
        {tr && DIRECTIONAL_TRANSITIONS.includes(tr.type) ? (
          <Select label={t('studio.inspector.direction')} placeholder={t('studio.inspector.direction')} options={directionOptions} selectedKey={tr.direction ?? DIRECTIONS[0]} onSelectionChange={onDirection} />
        ) : null}
      </Section>
      <Section title={t('studio.inspector.narration')}>
        {card ? <TextArea label={t('studio.inspector.narrationText')} value={card.narration} rows={5} maxLength={3000} onChange={onNarration} /> : <p className="text-body text-ui-ink-2">{t('studio.inspector.noNarration')}</p>}
      </Section>
    </div>
  );
}

function ElementTab({ scene, el, edit }: { scene: SceneData; el: SceneElementData; edit: Edit }) {
  const { t } = useTranslation();
  const locked = el.locked === true;
  const sid = scene.id;
  const eid = el.id;
  const act = (key: string) => t(`studio.inspector.actions.${key}`, { name: el.name });
  const num = (field: TransformField, step = 1, extra: { toDisplay?: (v: number) => number; fromDisplay?: (v: number) => number; suffix?: string } = {}) => {
    const onCommit = (v: number) => edit(act('element'), `${field}-${eid}`, (d) => void setTransformValue(d, sid, eid, field, v));
    return <NumField label={t(`studio.inspector.fields.${field}`)} value={el.transform[field] ?? TRANSFORM_DEFAULTS[field]} min={RANGES[field][0]} max={RANGES[field][1]} step={step} disabled={locked} {...extra} onCommit={onCommit} />;
  };
  const timing = (field: 'from' | 'duration', value: number) => {
    const onCommit = (v: number) => edit(act('element'), `${field}-${eid}`, (d) => void setElementTiming(d, sid, eid, field, v));
    return <NumField label={t(`studio.inspector.fields.${field}`)} value={value} min={RANGES[field][0]} max={RANGES[field][1]} disabled={locked} suffix={t('studio.inspector.frameUnit')} onCommit={onCommit} />;
  };
  const presetOptions = ENTRY_PRESETS.map((id) => ({ id, label: t(`studio.inspector.presets.${id}`, { defaultValue: id }) }));
  const easingOptions = NAMED_EASINGS.map((id) => ({ id, label: id }));
  const anim = (kind: 'enter' | 'exit') => {
    const a = el[kind];
    const editAnim = (key: string, patch: AnimationPatch) => edit(act(kind), `${kind}-${key}-${eid}`, (d) => void setAnimation(d, sid, eid, kind, patch));
    const onPreset = (k: string | null) => {
      const preset = ENTRY_PRESETS.find((x) => x === k);
      if (preset) editAnim('preset', { preset });
    };
    const onEasing = (k: string | null) => {
      if (k) editAnim('easing', { easing: k });
    };
    const onDuration = (duration: number) => editAnim('duration', { duration });
    const easing = a?.easing ?? DEFAULT_EASING;
    const knownEasing = (NAMED_EASINGS as readonly string[]).includes(easing) ? easing : null;
    return (
      <Section title={t(`studio.inspector.${kind}`)}>
        <Select label={t('studio.inspector.preset')} placeholder={t('studio.inspector.preset')} isDisabled={locked} options={presetOptions} selectedKey={a?.preset ?? NO_PRESET} onSelectionChange={onPreset} />
        {a ? (
          <>
            <NumField
              label={t('studio.inspector.animDuration')}
              value={a.duration}
              min={RANGES.animDuration[0]}
              max={RANGES.animDuration[1]}
              disabled={locked}
              suffix={t('studio.inspector.frameUnit')}
              onCommit={onDuration}
            />
            <Select label={t('studio.inspector.easing')} placeholder={t('studio.inspector.easing')} isDisabled={locked} options={easingOptions} selectedKey={knownEasing} onSelectionChange={onEasing} />
            <EasingCurve easing={easing} label={t('studio.inspector.curve', { easing })} />
          </>
        ) : null}
      </Section>
    );
  };
  const xField = num('x');
  const yField = num('y');
  const rotationField = num('rotation', 1, { suffix: '°' });
  const scaleField = num('scale', 0.05);
  const opacityField = num('opacity', 5, { toDisplay: (v) => v * OPACITY_PERCENT, fromDisplay: (v) => v / OPACITY_PERCENT, suffix: '%' });
  const fromField = timing('from', el.from);
  const durationField = timing('duration', el.duration ?? Math.max(1, scene.durationInFrames - el.from));
  const enterSection = anim('enter');
  const exitSection = anim('exit');
  return (
    <div className="flex flex-col gap-5 pt-3">
      <p className="text-label font-semibold text-ui-ink">{el.name}</p>
      {locked ? <p role="status" className="rounded-sm border-2 border-ui-line-strong p-2 text-caption text-ui-ink">{t('studio.inspector.lockedNote')}</p> : null}
      <Section title={t('studio.inspector.positionSection')}>
        <div className="grid grid-cols-2 gap-3">
          {xField}
          {yField}
          {rotationField}
          {scaleField}
        </div>
        <div className="grid grid-cols-2 gap-3">{opacityField}</div>
      </Section>
      <Section title={t('studio.inspector.timing')}>
        <div className="grid grid-cols-2 gap-3">
          {fromField}
          {durationField}
        </div>
      </Section>
      {enterSection}
      {exitSection}
    </div>
  );
}

const NO_CODE_ACCESS: CodeAccess = { pro: false, trusted: true, onTrust: () => undefined };

function StyleTab({ themeId, scene, el, edit, codeAccess }: { themeId: string; scene: SceneData; el: SceneElementData; edit: Edit; codeAccess?: CodeAccess | undefined }) {
  const { t } = useTranslation();
  const locked = el.locked === true;
  const sid = scene.id;
  const eid = el.id;
  const bg = scene.background.kind === 'solid' ? scene.background.color : undefined;
  const act = (what: string) => t('studio.inspector.actions.style', { name: el.name, what: t(`studio.inspector.fields.${what}`) });

  if (el.type === 'text') {
    const s = el.style;
    const onSize = (size: number) => edit(act('fontSize'), `size-${eid}`, (d) => void setTextStyle(d, sid, eid, { size }));
    const onWeight = (k: string | null) => {
      if (k) edit(act('weight'), `weight-${eid}`, (d) => void setTextStyle(d, sid, eid, { weight: Number(k) }));
    };
    const onAlign = (keys: Set<unknown> | 'all') => {
      const align = ALIGNS.find((a) => keys !== 'all' && keys.has(a));
      if (align) edit(act('align'), `align-${eid}`, (d) => void setTextStyle(d, sid, eid, { align }));
    };
    const onColor = (hex: string) => edit(act('color'), `color-${eid}`, (d) => void setTextStyle(d, sid, eid, { color: hex }));
    const weightOptions = WEIGHTS.map((w) => ({ id: String(w), label: String(w) }));
    return (
      <div className="flex flex-col gap-4 pt-3">
        <div className="grid grid-cols-2 gap-3">
          <NumField label={t('studio.inspector.fields.fontSize')} value={s.size} min={RANGES.fontSize[0]} max={RANGES.fontSize[1]} disabled={locked} onCommit={onSize} />
          <Select label={t('studio.inspector.fields.weight')} placeholder={t('studio.inspector.fields.weight')} isDisabled={locked} options={weightOptions} selectedKey={String(s.weight)} onSelectionChange={onWeight} />
        </div>
        <div className="flex flex-col gap-1">
          <span className="text-label font-semibold text-ui-ink">{t('studio.inspector.fields.align')}</span>
          <ToggleGroup aria-label={t('studio.inspector.fields.align')} selectionMode="single" disallowEmptySelection isDisabled={locked} selectedKeys={[s.align]} onSelectionChange={onAlign}>
            {ALIGNS.map((a) => (
              <ToggleButton key={a} id={a}>
                {t(`studio.inspector.aligns.${a}`)}
              </ToggleButton>
            ))}
          </ToggleGroup>
        </div>
        <ColorField label={t('studio.inspector.fields.color')} value={s.color} background={bg} themeId={themeId} onChange={onColor} />
      </div>
    );
  }
  if (el.type === 'shape') {
    const onFill = (hex: string) => edit(act('fill'), `fill-${eid}`, (d) => void setShapeStyle(d, sid, eid, { fill: hex }));
    const onStroke = (hex: string) => edit(act('stroke'), `stroke-${eid}`, (d) => void setShapeStyle(d, sid, eid, { stroke: hex }));
    const onStrokeWidth = (strokeWidth: number) => edit(act('strokeWidth'), `stroke-width-${eid}`, (d) => void setShapeStyle(d, sid, eid, { strokeWidth }));
    return (
      <div className="flex flex-col gap-4 pt-3">
        <ColorField label={t('studio.inspector.fields.fill')} value={el.fill} background={bg} themeId={themeId} onChange={onFill} />
        <ColorField label={t('studio.inspector.fields.stroke')} value={el.stroke} background={bg} themeId={themeId} onChange={onStroke} />
        <NumField label={t('studio.inspector.fields.strokeWidth')} value={el.strokeWidth ?? 0} min={RANGES.strokeWidth[0]} max={RANGES.strokeWidth[1]} disabled={locked} onCommit={onStrokeWidth} />
      </div>
    );
  }
  if (el.type === 'code') {
    return (
      <CodeStyle
        sceneId={sid}
        el={el}
        access={codeAccess ?? NO_CODE_ACCESS}
        edit={edit}
        renderColor={(label, value, onChange, disabled) => (disabled ? <p className="text-caption text-ui-ink-2">{`${label}: ${value}`}</p> : <ColorField label={label} value={value} background={bg} themeId={themeId} onChange={onChange} />)}
      />
    );
  }
  return <p className="pt-3 text-body text-ui-ink-2">{t('studio.inspector.noStyle', { type: t(`studio.layers.types.${el.type}`, { defaultValue: el.type }) })}</p>;
}
