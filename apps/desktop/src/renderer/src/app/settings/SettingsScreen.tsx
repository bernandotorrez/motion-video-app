import { AlertDialog, Button, NumberField, RadioGroup, Select, Slider, Switch, Tab, TabList, TabPanel, Tabs, TextField, toastQueue } from '@gerak/ui';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { SecretsBackendData, SettingsData, SettingsPatchData } from '@gerak/ipc-contract';
import { invoke } from '../../lib/api';
import { useSettings } from '../../lib/useSettings';
import { applyAppearance } from '../applySettings';
import { connectClaude } from '../connectClaude';

const SECTIONS = ['ai', 'voice', 'render', 'appearance', 'storage', 'usage', 'privacy', 'about'] as const;
type Section = (typeof SECTIONS)[number];
const THEMES = [
  { value: 'system', key: 'themeSystem' },
  { value: 'light', key: 'themeLight' },
  { value: 'dark', key: 'themeDark' },
  { value: 'high-contrast', key: 'themeHc' },
] as const;
const MOTIONS = [
  { value: 'system', key: 'motionSystem' },
  { value: 'on', key: 'motionOn' },
  { value: 'off', key: 'motionOff' },
] as const;
const CRITIC_OPTS = [
  { value: 'off', key: 'criticOff' },
  { value: 'fast', key: 'criticFast' },
  { value: 'full', key: 'criticFull' },
] as const;
const SCALE_MIN = 90;
const SCALE_MAX = 150;
const SCALE_SAVE_DELAY_MS = 250;
const DEFAULT_SECTION: Section = 'ai';
const CLAUDE = 'anthropic';
const INDONESIAN = 'id';
const ENGLISH = 'en';

function Panel({ id, title, children }: { id: Section; title: string; children: ReactNode }) {
  return (
    <TabPanel id={id}>
      <div className="flex min-w-0 max-w-xl flex-col gap-5 p-6">
        <h2 className="font-display text-h2 text-ui-ink">{title}</h2>
        {children}
      </div>
    </TabPanel>
  );
}

function Soon({ milestone }: { milestone: string }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1 rounded-md border-2 border-dashed border-ui-line-strong p-4">
      <p className="text-label font-bold text-ui-ink">{t('settings.soonLabel')}</p>
      <p className="text-body text-ui-ink-2">{t('settings.soon', { milestone })}</p>
    </div>
  );
}

/** Pengaturan (docs/06 §4.11). Perubahan tampilan diterapkan langsung; key dapat diganti/dihapus. */
export function SettingsScreen() {
  const { t } = useTranslation();
  const { settings, update } = useSettings();
  const [section, setSection] = useState<Section>(DEFAULT_SECTION);

  const save = async (patch: SettingsPatchData) => {
    try {
      await update(patch);
    } catch {
      toastQueue.add({ kind: 'error', title: t('settings.errors.save') });
    }
  };

  return (
    <div className="flex flex-col gap-4 p-8">
      <h1 className="font-display text-h1 text-ui-ink">{t('screen.settings.title')}</h1>
      {settings === undefined ? null : (
        <Tabs orientation="vertical" selectedKey={section} onSelectionChange={(k) => setSection(SECTIONS.find((s) => s === k) ?? DEFAULT_SECTION)}>
          <TabList aria-label={t('settings.sections.label')}>
            {SECTIONS.map((s) => (
              <Tab key={s} id={s}>
                {t(`settings.sections.${s}`)}
              </Tab>
            ))}
          </TabList>
          <Panel id="ai" title={t('settings.sections.ai')}>
            <AiSection settings={settings} save={save} />
          </Panel>
          <Panel id="voice" title={t('settings.sections.voice')}>
            <Soon milestone="M4" />
          </Panel>
          <Panel id="render" title={t('settings.sections.render')}>
            <Soon milestone="M3" />
          </Panel>
          <Panel id="appearance" title={t('settings.sections.appearance')}>
            <AppearanceSection settings={settings} save={save} />
          </Panel>
          <Panel id="storage" title={t('settings.sections.storage')}>
            <dl className="flex flex-col gap-3 text-body">
              <div>
                <dt className="text-label font-semibold text-ui-ink">{t('settings.storage.projectsDir')}</dt>
                <dd className="break-all text-ui-ink-2">{settings.projectsDir}</dd>
              </div>
              <div>
                <dt className="text-label font-semibold text-ui-ink">{t('settings.storage.outputDir')}</dt>
                <dd className="break-all text-ui-ink-2">{settings.render.outputDir}</dd>
              </div>
            </dl>
            <p className="text-caption text-ui-ink-2">{t('settings.storage.note')}</p>
          </Panel>
          <Panel id="usage" title={t('settings.sections.usage')}>
            <Soon milestone="M5" />
          </Panel>
          <Panel id="privacy" title={t('settings.sections.privacy')}>
            <div className="flex flex-col gap-2">
              <p className="text-label font-semibold text-ui-ink">{t('settings.privacy.telemetry')}</p>
              <p className="text-body text-ui-ink-2">{t('settings.privacy.off')}</p>
              <p className="text-body text-ui-ink-2">{t('settings.privacy.keys')}</p>
            </div>
          </Panel>
          <Panel id="about" title={t('settings.sections.about')}>
            <AboutSection />
          </Panel>
        </Tabs>
      )}
    </div>
  );
}

function AiSection({ settings, save }: { settings: SettingsData; save: (p: SettingsPatchData) => Promise<void> }) {
  const { t } = useTranslation();
  const [hasKey, setHasKey] = useState<boolean | undefined>();
  const [backend, setBackend] = useState<SecretsBackendData | undefined>();
  const [replacing, setReplacing] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [acceptInsecure, setAcceptInsecure] = useState(false);
  const [status, setStatus] = useState<'idle' | 'testing'>('idle');
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>();
  const [confirmRemove, setConfirmRemove] = useState(false);

  useEffect(() => {
    let alive = true;
    void invoke('secrets:has', { ref: 'anthropic' }).then((v) => alive && setHasKey(v), () => alive && setHasKey(false));
    void invoke('secrets:status', undefined).then((s) => alive && setBackend(s.backend), () => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function testAndSave() {
    if (status === 'testing') return;
    setStatus('testing');
    setMessage(undefined);
    const result = await connectClaude(newKey, backend === 'basic-text' && acceptInsecure);
    setStatus('idle');
    if (result.ok) {
      setNewKey('');
      setReplacing(false);
      setHasKey(true);
      setMessage({ kind: 'ok', text: t('settings.ai.saved') });
    } else {
      setHasKey(await invoke('secrets:has', { ref: 'anthropic' }).catch(() => false));
      setMessage({ kind: 'error', text: t(result.messageKey) });
    }
  }

  async function remove() {
    setConfirmRemove(false);
    try {
      await invoke('secrets:delete', { ref: 'anthropic' });
      setHasKey(false);
      setMessage({ kind: 'ok', text: t('settings.ai.removed') });
    } catch {
      setMessage({ kind: 'error', text: t('settings.errors.removeKey') });
    }
  }

  const blocked = backend === 'unavailable' || (backend === 'basic-text' && !acceptInsecure);

  return (
    <>
      <RadioGroup
        label={t('settings.ai.provider')}
        description={t('settings.ai.other')}
        value={CLAUDE}
        options={[{ value: CLAUDE, label: t('settings.ai.claude'), description: t('settings.ai.claudeDesc') }]}
      />
      <section aria-labelledby="ai-key" className="flex flex-col gap-3">
        <h3 id="ai-key" className="text-label font-bold text-ui-ink">
          {t('settings.ai.keyHeading')}
        </h3>
        <p className="text-body text-ui-ink-2">{hasKey === undefined ? '' : hasKey ? t('settings.ai.keyConnected') : t('settings.ai.keyMissing')}</p>
        {replacing || hasKey === false ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void testAndSave();
            }}
          >
            <TextField label={t('settings.ai.newKey')} type="password" autoComplete="off" spellCheck="false" value={newKey} onChange={setNewKey} isDisabled={status === 'testing'} />
            {backend === 'basic-text' ? (
              <Switch isSelected={acceptInsecure} onChange={setAcceptInsecure}>
                {t('onboarding.connect.insecureAck')}
              </Switch>
            ) : null}
            <div className="flex gap-3">
              <Button type="submit" variant="primary" isLoading={status === 'testing'} isDisabled={blocked || newKey.trim() === ''}>
                {status === 'testing' ? t('settings.ai.testing') : t('settings.ai.testSave')}
              </Button>
              {hasKey ? (
                <Button
                  variant="ghost"
                  onPress={() => {
                    setReplacing(false);
                    setNewKey('');
                  }}
                >
                  {t('settings.ai.cancelReplace')}
                </Button>
              ) : null}
            </div>
          </form>
        ) : hasKey ? (
          <div className="flex gap-3">
            <Button variant="secondary" onPress={() => setReplacing(true)}>
              {t('settings.ai.replace')}
            </Button>
            <AlertDialog
              isOpen={confirmRemove}
              onOpenChange={setConfirmRemove}
              trigger={<Button variant="danger">{t('settings.ai.remove')}</Button>}
              title={t('settings.ai.removeTitle')}
              confirmLabel={t('settings.ai.removeConfirm')}
              cancelLabel={t('settings.ai.removeCancel')}
              variant="danger"
              onConfirm={() => void remove()}
            >
              {t('settings.ai.removeBody')}
            </AlertDialog>
          </div>
        ) : null}
        <p role="status" className="text-label font-semibold text-ui-success">
          {message?.kind === 'ok' ? message.text : ''}
        </p>
        <p role="alert" className="text-label font-semibold text-ui-danger">
          {message?.kind === 'error' ? message.text : ''}
        </p>
      </section>
      <NumberField
        label={t('settings.ai.parallel')}
        description={t('settings.ai.parallelDesc')}
        minValue={1}
        maxValue={8}
        step={1}
        value={settings.ai.maxParallel}
        onChange={(v) => !Number.isNaN(v) && v !== settings.ai.maxParallel && void save({ ai: { maxParallel: v } })}
      />
      <Select
        label={t('settings.ai.critic')}
        description={t('settings.ai.criticDesc')}
        placeholder={t('settings.ai.criticPlaceholder')}
        options={CRITIC_OPTS.map((o) => ({ id: o.value, label: t(`settings.ai.${o.key}`) }))}
        selectedKey={settings.ai.criticMode}
        onSelectionChange={(k) => {
          if ((k === 'off' || k === 'fast' || k === 'full') && k !== settings.ai.criticMode) void save({ ai: { criticMode: k } });
        }}
      />
    </>
  );
}

function AppearanceSection({ settings, save }: { settings: SettingsData; save: (p: SettingsPatchData) => Promise<void> }) {
  const { t } = useTranslation();
  const a = settings.appearance;
  const percent = Math.round(a.uiScale * 100);
  // Selama menggeser: nilai sementara (pratinjau langsung); setelah dilepas kembali mengikuti pengaturan tersimpan.
  const [dragging, setDragging] = useState<number | undefined>();
  const draft = dragging ?? percent;
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(percent);

  // Simpan dengan jeda singkat setelah perubahan TERAKHIR (menggeser maupun tombol panah berulang): satu penulisan,
  // dan tidak ada nilai yang "melompat balik" di antara dua perubahan beruntun.
  const commit = (v: number) => {
    latest.current = v;
    clearTimeout(pending.current);
    pending.current = setTimeout(() => {
      void save({ appearance: { uiScale: latest.current / 100 } }).then(() => setDragging(undefined));
    }, SCALE_SAVE_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(pending.current), []);

  const languageOptions = [
    { id: INDONESIAN, label: t('onboarding.welcome.id') },
    { id: ENGLISH, label: t('onboarding.welcome.en') },
  ];
  const chooseLanguage = (id: string | null) => {
    if (id === INDONESIAN || id === ENGLISH) void save({ locale: id });
  };
  const chooseTheme = (v: string) => {
    const theme = THEMES.find((x) => x.value === v)?.value;
    if (theme) void save({ appearance: { theme } });
  };
  const chooseMotion = (v: string) => {
    const reducedMotion = MOTIONS.find((x) => x.value === v)?.value;
    if (reducedMotion) void save({ appearance: { reducedMotion } });
  };

  return (
    <>
      <RadioGroup label={t('settings.appearance.theme')} value={a.theme} onChange={chooseTheme} options={THEMES.map((x) => ({ value: x.value, label: t(`settings.appearance.${x.key}`) }))} />
      <div className="flex flex-col gap-2">
        <Slider
          label={`${t('settings.appearance.scale')} (${draft}${t('settings.appearance.scaleUnit')})`}
          minValue={SCALE_MIN}
          maxValue={SCALE_MAX}
          step={5}
          value={draft}
          onChange={(v) => {
            setDragging(v);
            // Pratinjau langsung; disimpan setelah perubahan terakhir.
            applyAppearance(document.documentElement, { ...a, uiScale: v / 100 });
            commit(v);
          }}
        />
      </div>
      <RadioGroup label={t('settings.appearance.reducedMotion')} value={a.reducedMotion} onChange={chooseMotion} options={MOTIONS.map((x) => ({ value: x.value, label: t(`settings.appearance.${x.key}`) }))} />
      <Select label={t('settings.appearance.language')} placeholder={t('settings.appearance.languagePlaceholder')} options={languageOptions} selectedKey={settings.locale} onSelectionChange={chooseLanguage} />
      <p className="text-caption text-ui-ink-2">{t('settings.appearance.applied')}</p>
    </>
  );
}

function AboutSection() {
  const { t } = useTranslation();
  const [version, setVersion] = useState('');
  useEffect(() => {
    let alive = true;
    void invoke('app:ping', { message: 'versi' }).then((r) => alive && setVersion(r.appVersion), () => undefined);
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div className="flex flex-col gap-2">
      <p className="text-body text-ui-ink">{version ? t('settings.about.version', { version }) : ''}</p>
      <p className="text-body text-ui-ink-2">{t('settings.about.license')}</p>
    </div>
  );
}
