import { Button, Select, Switch, TextField } from '@gerak/ui';
import type { BrandKitData } from '@gerak/ipc-contract';
import { contrastRatio } from '@gerak/scene-spec';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';

const FONT_OPTIONS = [
  { id: '"Plus Jakarta Sans", sans-serif', label: 'Plus Jakarta Sans' },
  { id: '"Baloo 2", sans-serif', label: 'Baloo 2' },
  { id: '"Cinzel", Georgia, serif', label: 'Cinzel / Georgia' },
  { id: '"Kalam", cursive', label: 'Kalam' },
];

const DEFAULT_FONT = '"Plus Jakarta Sans", sans-serif';

function emptyBrandKit(): BrandKitData {
  return {
    id: `brand-${Date.now().toString(36)}`,
    name: '',
    palette: {
      primary: '#2563EB',
      secondary: '#1E293B',
      background: '#FFFFFF',
      text: '#0F172A',
      accent: '#F59E0B',
    },
    fonts: { display: DEFAULT_FONT, body: DEFAULT_FONT },
    toneOfVoice: '',
    introTagline: '',
    outroCta: '',
    isDefault: false,
  };
}

/**
 * Layar Brand Kit (`/brand-kit`, T-077): CRUD palet, cek kontras WCAG, font, intro/outro, dan tone/voice untuk prompt AI.
 */
export function BrandKitScreen() {
  const { t, i18n } = useTranslation();
  const [kits, setKits] = useState<BrandKitData[]>([]);
  const [draft, setDraft] = useState<BrandKitData>(emptyBrandKit);
  const [status, setStatus] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    document.title = `${t('brandKit.title')} · ${t('app.title')}`;
  }, [t, i18n.language]);

  useEffect(() => {
    let alive = true;
    void invoke('brandKit:list', undefined).then(
      (res) => {
        if (!alive) return;
        setKits(res.kits);
        if (res.kits[0]) setDraft(res.kits[0]);
      },
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);

  const HEX6 = /^#[0-9A-Fa-f]{6}$/;
  const ratio =
    HEX6.test(draft.palette.text) && HEX6.test(draft.palette.background)
      ? contrastRatio(draft.palette.text, draft.palette.background)
      : 0;
  const contrastPass = ratio >= 4.5;

  const setColor = (field: keyof BrandKitData['palette'], value: string) => {
    setDraft((prev) => ({ ...prev, palette: { ...prev.palette, [field]: value } }));
  };

  async function saveKit() {
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    setStatus('');
    try {
      const res = await invoke('brandKit:save', draft);
      const listRes = await invoke('brandKit:list', undefined);
      setKits(listRes.kits);
      setDraft(res.kit);
      setStatus(t('brandKit.saved'));
    } catch {
      setStatus(t('brandKit.saveError'));
    } finally {
      setSaving(false);
    }
  }

  async function deleteKit(id: string) {
    setStatus('');
    await invoke('brandKit:delete', { id });
    const listRes = await invoke('brandKit:list', undefined);
    setKits(listRes.kits);
    setDraft(listRes.kits[0] ?? emptyBrandKit());
    setStatus(t('brandKit.deleted'));
  }

  const handleDisplayFontChange = (k: string | null) => {
    if (typeof k === 'string') setDraft((p) => ({ ...p, fonts: { ...p.fonts, display: k } }));
  };
  const handleBodyFontChange = (k: string | null) => {
    if (typeof k === 'string') setDraft((p) => ({ ...p, fonts: { ...p.fonts, body: k } }));
  };

  const onPrimary = (v: string) => setColor('primary', v);
  const onSecondary = (v: string) => setColor('secondary', v);
  const onBackground = (v: string) => setColor('background', v);
  const onText = (v: string) => setColor('text', v);
  const onAccent = (v: string) => setColor('accent', v);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6 p-6 md:p-8">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-h1 text-ui-ink">{t('brandKit.title')}</h1>
        <p className="text-body text-ui-ink-2">{t('brandKit.subtitle')}</p>
      </header>

      <div className="grid gap-6 md:grid-cols-[240px_1fr]">
        <aside className="flex flex-col gap-3 rounded-lg border border-ui-line bg-ui-raised p-4">
          <Button variant="secondary" onPress={() => setDraft(emptyBrandKit())}>
            {t('brandKit.newBtn')}
          </Button>
          {kits.length === 0 ? (
            <p className="text-caption text-ui-ink-2">{t('brandKit.emptyList')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {kits.map((kit) => (
                <li key={kit.id}>
                  <button
                    type="button"
                    onClick={() => setDraft(kit)}
                    className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-label outline-none focus-visible:ring-2 focus-visible:ring-ui-focus ${draft.id === kit.id ? 'border-ui-accent bg-ui-surface font-bold text-ui-ink' : 'border-ui-line bg-ui-surface text-ui-ink-2'}`}
                  >
                    <span className="truncate">{kit.name}</span>
                    {kit.isDefault ? <span className="ml-2 text-caption text-ui-accent">{t('brandKit.defaultBadge')}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <form
          className="flex flex-col gap-4 rounded-lg border border-ui-line bg-ui-surface p-5"
          onSubmit={(e) => {
            e.preventDefault();
            void saveKit();
          }}
        >
          <TextField label={t('brandKit.name')} value={draft.name} onChange={(name) => setDraft({ ...draft, name })} />

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <TextField label={t('brandKit.colorPrimary')} value={draft.palette.primary} onChange={onPrimary} />
            <TextField label={t('brandKit.colorSecondary')} value={draft.palette.secondary} onChange={onSecondary} />
            <TextField label={t('brandKit.colorBackground')} value={draft.palette.background} onChange={onBackground} />
            <TextField label={t('brandKit.colorText')} value={draft.palette.text} onChange={onText} />
            <TextField label={t('brandKit.colorAccent')} value={draft.palette.accent} onChange={onAccent} />
          </div>

          <p className={`rounded-sm border px-3 py-2 text-caption font-semibold ${contrastPass ? 'border-ui-success bg-ui-raised text-ui-success' : 'border-ui-danger bg-ui-raised text-ui-danger'}`}>
            {contrastPass
              ? t('brandKit.contrastPass', { ratio: ratio.toFixed(2) })
              : t('brandKit.contrastFail', { ratio: ratio.toFixed(2) })}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <Select
              label={t('brandKit.fontDisplay')}
              placeholder={t('brandKit.fontPlaceholder')}
              options={FONT_OPTIONS}
              selectedKey={draft.fonts.display}
              onSelectionChange={handleDisplayFontChange}
            />
            <Select
              label={t('brandKit.fontBody')}
              placeholder={t('brandKit.fontPlaceholder')}
              options={FONT_OPTIONS}
              selectedKey={draft.fonts.body}
              onSelectionChange={handleBodyFontChange}
            />
          </div>

          <TextField label={t('brandKit.toneOfVoice')} value={draft.toneOfVoice} onChange={(toneOfVoice) => setDraft({ ...draft, toneOfVoice })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t('brandKit.introTagline')} value={draft.introTagline ?? ''} onChange={(introTagline) => setDraft({ ...draft, introTagline })} />
            <TextField label={t('brandKit.outroCta')} value={draft.outroCta ?? ''} onChange={(outroCta) => setDraft({ ...draft, outroCta })} />
          </div>

          <Switch isSelected={draft.isDefault} onChange={(isDefault) => setDraft({ ...draft, isDefault })}>
            {t('brandKit.setDefault')}
          </Switch>

          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" isLoading={saving} isDisabled={draft.name.trim() === ''}>
              {t('brandKit.saveBtn')}
            </Button>
            {kits.some((k) => k.id === draft.id) ? (
              <Button variant="danger" onPress={() => void deleteKit(draft.id)}>
                {t('brandKit.deleteBtn')}
              </Button>
            ) : null}
            <p role="status" className="text-caption font-semibold text-ui-ink-2">
              {status}
            </p>
          </div>
        </form>
      </div>
    </div>
  );
}
