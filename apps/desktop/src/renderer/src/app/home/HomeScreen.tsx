import { Button, Card, LobbyBackdrop, Mascot, Popover, PromptBox } from '@gerak/ui';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';
import {
  AppError,
  PROMPT_FORMAT_PRESETS,
  type ImprovePromptResultData,
  type ProjectSummaryData,
  type PromptFormatPresetData,
} from '@gerak/ipc-contract';
import { invoke } from '../../lib/api';
import { homeOptionsStore, useHomeOptions } from './homeOptions';
import { OptionsPanel } from './OptionsPanel';
import { TEMPLATES } from './templates';

const MAX_BRIEF = 4000;
const RECENT_LIMIT = 8;
const RESCAN_MIN_INTERVAL_MS = 2000;
const TITLE_MAX = 60;
const MASCOT_HELLO = 'hello' as const;
const MASCOT_THINKING = 'thinking' as const;

const titleFrom = (brief: string): string => {
  const line = brief.trim().split('\n')[0] ?? '';
  return line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX - 1)}…` : line;
};

const isKey = (v: string): boolean => /^[a-z]+(\.[A-Za-z]+)+$/.test(v);

/** Beranda: tulis ide → Buat storyboard (docs/06 §4.2). Opsi terakhir diingat; ⌘/Ctrl+Enter memulai; ⌘/Ctrl+N fokus ke kotak. */
export function HomeScreen() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const options = useHomeOptions();
  const [brief, setBrief] = useState('');
  const [autoTitle, setAutoTitle] = useState<string | undefined>();
  const [formatPreset, setFormatPreset] = useState<PromptFormatPresetData>('none');
  const [improving, setImproving] = useState(false);
  const [proposal, setProposal] = useState<ImprovePromptResultData | undefined>();
  const [error, setError] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<ProjectSummaryData[] | undefined>();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    void invoke('project:list', {}).then(
      (list) => alive && setRecent(list.slice(0, RECENT_LIMIT)),
      () => alive && setRecent([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  // Proyek bisa dibuat/diubah di luar jendela ini (mis. Claude Code lewat mode MCP): saat jendela kembali fokus, pindai folder
  // proyek lalu muat ulang daftar. Jeda minimal agar fokus berulang (alt-tab) tidak membanjiri pemindaian.
  useEffect(() => {
    let alive = true;
    let last = Date.now();
    const onFocus = () => {
      if (Date.now() - last < RESCAN_MIN_INTERVAL_MS) return;
      last = Date.now();
      void invoke('project:rescan', undefined)
        .then(() => invoke('project:list', {}))
        .then(
          (list) => alive && setRecent(list.slice(0, RECENT_LIMIT)),
          () => undefined,
        );
    };
    window.addEventListener('focus', onFocus);
    return () => {
      alive = false;
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // ⌘/Ctrl+N: fokus ke PromptBox.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        root.current?.querySelector('textarea')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function create() {
    if (busy) return;
    const text = brief.trim();
    if (text === '') return setError(t('home.emptyBrief'));
    setError(undefined);
    setBusy(true);
    let projectId: string | undefined;
    try {
      const project = await invoke('project:create', {
        title: autoTitle?.trim() || titleFrom(text),
        brief: text,
        language: options.language,
        audience: options.audience,
        aspect: options.aspect,
        themeId: options.themeId,
      });
      projectId = project.id;
      const { jobId } = await invoke('ai:plan', { projectId, durationSec: options.durationSec, audience: options.audience, language: options.language, quality: 'balanced', replace: false });
      void navigate(`/project/${projectId}/storyboard`, { state: { jobId } });
    } catch (e) {
      // Proyek yatim (rencana gagal sebelum mulai, mis. key belum ada) dibuang agar daftar proyek tidak penuh sampah.
      if (projectId) await invoke('project:delete', { id: projectId }).catch(() => undefined);
      const key = e instanceof AppError ? e.userMessage : '';
      setError(t(isKey(key) ? key : 'home.errors.createFailed'));
      setBusy(false);
    }
  }

  const applyTemplate = (id: (typeof TEMPLATES)[number]['id']) => {
    const tpl = TEMPLATES.find((x) => x.id === id)!;
    setBrief(t(`home.templates.${id}.brief`));
    setAutoTitle(undefined);
    setProposal(undefined);
    homeOptionsStore.set({ themeId: tpl.themeId, aspect: tpl.aspect, durationSec: tpl.durationSec });
    setError(undefined);
    root.current?.querySelector('textarea')?.focus();
  };

  async function improvePrompt() {
    const text = brief.trim();
    if (!text || improving) return;
    setError(undefined);
    setImproving(true);
    try {
      const res = await invoke('ai:improvePrompt', {
        brief: text,
        language: options.language,
        audience: options.audience,
        formatPreset,
      });
      setProposal(res);
    } catch (e) {
      const key = e instanceof AppError ? e.userMessage : '';
      setError(t(isKey(key) ? key : 'home.improveFailed'));
    } finally {
      setImproving(false);
    }
  }

  const applyProposal = () => {
    if (!proposal) return;
    setBrief(proposal.improvedBrief);
    setAutoTitle(proposal.suggestedTitle);
    setProposal(undefined);
  };
  const dismissProposal = () => setProposal(undefined);
  const pickFormat = (preset: PromptFormatPresetData) => () => setFormatPreset(preset);

  const ratioLabel = options.aspect;

  return (
    <div ref={root} className="relative isolate min-h-full">
      <LobbyBackdrop />
      <div className="mx-auto flex max-w-3xl flex-col gap-8 p-8">
        <div className="flex items-center justify-between gap-4">
          <h1 className="font-display text-display text-ui-ink">{t('home.heading')}</h1>
          <Mascot expression={busy ? MASCOT_THINKING : MASCOT_HELLO} animate className="hidden sm:block" />
        </div>

      <div className="flex flex-col gap-3">
        <PromptBox
          label={t('home.promptLabel')}
          value={brief}
          onChange={(v) => {
            setBrief(v);
            setAutoTitle(undefined);
            if (error) setError(undefined);
          }}
          onSubmit={() => void create()}
          isSubmitting={busy}
          placeholder={t('home.promptPlaceholder')}
          hint={t('home.hint')}
          maxLength={MAX_BRIEF}
          counterLabel={(count, max) => t('home.counter', { count, max })}
          {...(error ? { errorMessage: error } : {})}
        />
        <div role="group" aria-label={t('home.formatPresetGroup')} className="flex flex-wrap items-center gap-2">
          {PROMPT_FORMAT_PRESETS.map((preset) => (
            <Button
              key={preset}
              size="sm"
              variant={formatPreset === preset ? 'secondary' : 'ghost'}
              aria-pressed={formatPreset === preset}
              onPress={pickFormat(preset)}
            >
              {t(`home.formats.${preset}`)}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Popover aria-label={t('home.optionsTitle')} placement="bottom start" trigger={<Button variant="tertiary">{t('home.chip', { ratio: ratioLabel, seconds: options.durationSec, theme: t(`theme.${options.themeId}`) })}</Button>}>
              <OptionsPanel options={options} onChange={(patch) => homeOptionsStore.set(patch)} brief={brief} />
            </Popover>
            <Button variant="secondary" isDisabled={brief.trim() === '' || busy} isLoading={improving} onPress={() => void improvePrompt()}>
              {improving ? t('home.improvingPrompt') : t('home.improvePrompt')}
            </Button>
          </div>
          <Button variant="primary" size="lg" isLoading={busy} isDisabled={busy} onPress={() => void create()}>
            {busy ? t('home.creating') : t('home.create')}
          </Button>
        </div>
        {proposal ? (
          <section aria-label={t('home.improveProposal')} className="flex flex-col gap-2 rounded-lg border-2 border-ui-accent bg-ui-raised p-4">
            <p className="text-label font-bold text-ui-ink">{t('home.improveProposal')}</p>
            <p className="text-caption font-semibold text-ui-accent-text">{t('home.suggestedTitle', { title: proposal.suggestedTitle })}</p>
            <p className="text-body text-ui-ink">{proposal.improvedBrief}</p>
            <ul className="list-disc pl-5 text-caption text-ui-ink-2">
              {proposal.rationales.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
            <div className="flex justify-end gap-2">
              <Button size="sm" variant="ghost" onPress={dismissProposal}>
                {t('home.rejectImproved')}
              </Button>
              <Button size="sm" variant="primary" onPress={applyProposal}>
                {t('home.applyImproved')}
              </Button>
            </div>
          </section>
        ) : null}
      </div>

      <section aria-labelledby="home-templates" className="flex flex-col gap-3">
        <h2 id="home-templates" className="font-display text-h2 text-ui-ink">
          {t('home.templates.heading')}
        </h2>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {TEMPLATES.map((tpl) => (
            <li key={tpl.id}>
              <Card variant="cream" onPress={() => applyTemplate(tpl.id)}>
                <span className="text-label font-bold">{t(`home.templates.${tpl.id}.title`)}</span>
                <span className="text-caption">{t(`theme.${tpl.themeId}`)}</span>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="home-recent" className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between">
          <h2 id="home-recent" className="font-display text-h2 text-ui-ink">
            {t('home.recent.heading')}
          </h2>
          <Link to="/projects" className="text-label font-semibold text-ui-accent-text underline outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface">
            {t('home.recent.seeAll')}
          </Link>
        </div>
        {recent === undefined ? null : recent.length === 0 ? (
          <p className="text-body text-ui-ink-2">{t('home.recent.empty')}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {recent.map((p) => (
              <li key={p.id}>
                <Card onPress={() => void navigate(`/project/${p.id}/studio`)}>
                  <span className="text-label font-bold">{p.title}</span>
                  <span className="text-caption text-ui-ink-2">{t('home.recent.meta', { ratio: p.aspect, seconds: Math.round(p.durationSec) })}</span>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}

