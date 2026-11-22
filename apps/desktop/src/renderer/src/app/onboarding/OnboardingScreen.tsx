import { Button, IllustratedTile, LobbyBackdrop, Mascot, RadioGroup, Switch, TextField } from '@gerak/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';
import type { SecretsBackendData } from '@gerak/ipc-contract';
import { invoke } from '../../lib/api';
import { connectClaude } from '../connectClaude';
import { EXTERNAL_LINKS } from '../externalLinks';
import { StepFrame } from './StepFrame';

const CLAUDE = 'anthropic';
const INDONESIAN = 'id';
const ENGLISH = 'en';
const TILE_KEY = 'key' as const;
type LocaleCode = typeof INDONESIAN | typeof ENGLISH;

type Test = { kind: 'idle' } | { kind: 'testing' } | { kind: 'ok' } | { kind: 'error'; message: string };

export function OnboardingScreen() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [apiKey, setApiKey] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [test, setTest] = useState<Test>({ kind: 'idle' });
  const [backend, setBackend] = useState<SecretsBackendData | undefined>();
  const [acceptInsecure, setAcceptInsecure] = useState(false);

  useEffect(() => {
    document.title = `${t('onboarding.title')} · ${t('app.title')}`;
  }, [t, i18n.language]);

  // Penyimpanan rahasia: Linux tanpa keyring butuh persetujuan eksplisit sebelum key disimpan.
  useEffect(() => {
    let alive = true;
    void invoke('secrets:status', undefined).then((s) => alive && setBackend(s.backend), () => undefined);
    return () => {
      alive = false;
    };
  }, []);

  async function testAndSave() {
    if (test.kind === 'testing') return;
    if (apiKey.trim().length === 0) return setTest({ kind: 'error', message: t('onboarding.connect.needKey') });
    setTest({ kind: 'testing' });
    const result = await connectClaude(apiKey, backend === 'basic-text' && acceptInsecure);
    if (result.ok) {
      setApiKey(''); // key tidak perlu bertahan di memori UI setelah tersimpan
      return setTest({ kind: 'ok' });
    }
    setTest({ kind: 'error', message: t(result.messageKey) });
  }

  const clearError = () => setTest({ kind: 'idle' });

  async function finish() {
    await invoke('settings:set', { onboardingCompleted: true });
    void navigate('/', { replace: true });
  }

  async function chooseLanguage(locale: string) {
    if (locale !== 'id' && locale !== 'en') return;
    await i18n.changeLanguage(locale);
    document.documentElement.lang = locale;
    await invoke('settings:set', { locale });
  }

  const back = (to: number) => (
    <Button variant="ghost" onPress={() => setStep(to)}>
      {t('onboarding.back')}
    </Button>
  );

  const currentLocale: LocaleCode = i18n.language === ENGLISH ? ENGLISH : INDONESIAN;
  const localeOptions = [
    { value: INDONESIAN, label: t('onboarding.welcome.id') },
    { value: ENGLISH, label: t('onboarding.welcome.en') },
  ];

  const providerOptions = [
    { value: CLAUDE, label: t('onboarding.connect.claude'), description: t('onboarding.connect.claudeDesc') },
    { value: 'google', label: t('onboarding.connect.gemini'), description: t('onboarding.connect.soon'), isDisabled: true },
    { value: 'custom', label: t('onboarding.connect.custom'), description: t('onboarding.connect.soon'), isDisabled: true },
  ];

  let content;
  if (step === 1) {
    content = (
      <StepFrame step={1} heading={t('onboarding.welcome.heading')} onSubmit={() => setStep(2)} footer={<><span /><Button type="submit" variant="primary">{t('onboarding.next')}</Button></>}>
        <p className="text-body-lg text-ui-ink-2">{t('onboarding.welcome.body')}</p>
        <RadioGroup
          label={t('onboarding.welcome.languageLabel')}
          value={currentLocale}
          onChange={(v) => void chooseLanguage(v)}
          orientation="horizontal"
          options={localeOptions}
        />
      </StepFrame>
    );
  } else if (step === 2) {
    const connected = test.kind === 'ok';
    const blocked = backend === 'unavailable' || (backend === 'basic-text' && !acceptInsecure);
    content = (
      <StepFrame
        step={2}
        heading={t('onboarding.connect.heading')}
        onSubmit={() => (connected ? setStep(3) : void testAndSave())}
        footer={
          <>
            {back(1)}
            {connected ? (
              <Button type="submit" variant="primary">
                {t('onboarding.next')}
              </Button>
            ) : (
              <Button type="submit" variant="primary" isLoading={test.kind === 'testing'} isDisabled={blocked}>
                {test.kind === 'testing' ? t('onboarding.connect.testing') : t('onboarding.connect.testSave')}
              </Button>
            )}
          </>
        }
      >
        <RadioGroup
          label={t('onboarding.connect.providerLabel')}
          value={CLAUDE}
          options={providerOptions}
        />
        {connected ? null : (
          <>
            <TextField
              label={t('onboarding.connect.keyLabel')}
              description={t('onboarding.connect.keyDesc')}
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck="false"
              value={apiKey}
              onChange={(v) => {
                setApiKey(v);
                if (test.kind === 'error') clearError();
              }}
              isDisabled={test.kind === 'testing'}
              {...(test.kind === 'error' ? { isInvalid: true } : {})}
            />
            <Switch isSelected={showKey} onChange={setShowKey}>
              {t('onboarding.connect.showKey')}
            </Switch>
            <a href={EXTERNAL_LINKS.anthropicKeys} target="_blank" rel="noopener noreferrer" className="w-fit text-label font-semibold text-ui-accent-text underline outline-none focus-visible:ring-2 focus-visible:ring-ui-focus focus-visible:ring-offset-2 focus-visible:ring-offset-ui-surface">
              {t('onboarding.connect.howTo')} <span className="sr-only">{t('onboarding.connect.opensBrowser')}</span>
            </a>
            {backend === 'basic-text' ? (
              <Switch isSelected={acceptInsecure} onChange={setAcceptInsecure}>
                {t('onboarding.connect.insecureAck')}
              </Switch>
            ) : null}
            {backend === 'basic-text' || backend === 'unavailable' ? <p className="text-caption text-ui-ink-2">{t(backend === 'unavailable' ? 'error.secrets.unavailable' : 'error.secrets.insecure')}</p> : null}
            <div className="flex items-center gap-3 rounded-md border border-ui-line bg-ui-raised p-3">
              <IllustratedTile name={TILE_KEY} size="sm" />
              <p className="text-caption text-ui-ink-2">{t('onboarding.connect.privacy')}</p>
            </div>
          </>
        )}
        {/* Galat dibacakan langsung (alert); sukses sopan (status). Keduanya teks, bukan hanya warna. */}
        <div role="status" className="text-label font-semibold text-ui-success">
          {connected ? t('onboarding.connect.connected') : ''}
        </div>
        <div role="alert" className="text-label font-semibold text-ui-danger">
          {test.kind === 'error' ? (
            <>
              <p>{test.message}</p>
              <p className="font-medium text-ui-ink-2">{t('onboarding.connect.hint')}</p>
            </>
          ) : null}
        </div>
      </StepFrame>
    );
  } else if (step === 3) {
    content = (
      <StepFrame step={3} heading={t('onboarding.voice.heading')} onSubmit={() => setStep(4)} footer={<>{back(2)}<Button type="submit" variant="primary">{t('onboarding.skip')}</Button></>}>
        <p className="text-body-lg text-ui-ink-2">{t('onboarding.voice.body')}</p>
      </StepFrame>
    );
  } else {
    content = (
      <StepFrame step={4} heading={t('onboarding.finish.heading')} onSubmit={() => void finish()} footer={<>{back(3)}<Button type="submit" variant="primary">{t('onboarding.start')}</Button></>}>
        <p className="text-body-lg text-ui-ink-2">{t('onboarding.finish.body')}</p>
      </StepFrame>
    );
  }

  const mascotExpression =
    step === 2 && test.kind === 'error'
      ? 'oops'
      : step === 2 && test.kind === 'testing'
        ? 'thinking'
        : step === 2 && test.kind === 'ok'
          ? 'wow'
          : step === 4
            ? 'wow'
            : 'hello';

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden p-6">
      <LobbyBackdrop />
      <div className="relative w-full max-w-xl rounded-lg border-2 border-ui-line-strong bg-ui-surface p-8 shadow-[0_6px_0_var(--color-shadow-hard)]">
        <Mascot
          expression={mascotExpression}
          animate
          className="pointer-events-none absolute -right-7 -top-11 hidden sm:block"
        />
        {content}
      </div>
    </main>
  );
}
