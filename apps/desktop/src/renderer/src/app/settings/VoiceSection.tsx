import { AlertDialog, Button, RadioGroup, Select, Slider, Switch, TextField } from '@gerak/ui';
import type { ChannelOutput, SecretsBackendData, SettingsData, SettingsPatchData } from '@gerak/ipc-contract';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';
import { connectSecret } from '../connectClaude';

interface VoiceSectionProps {
  settings: SettingsData;
  save: (patch: SettingsPatchData) => Promise<void>;
}

/** Memutar buffer audio base64 (WAV/MP3) di browser/Electron tanpa ketergantungan eksternal. */
export function playBase64Sample(base64Audio: string, mime: 'audio/mpeg' | 'audio/wav', onEnded?: () => void): () => void {
  const bytes = Uint8Array.from(atob(base64Audio), (c) => c.charCodeAt(0));
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const el = new Audio(url);
  el.addEventListener('ended', () => {
    URL.revokeObjectURL(url);
    onEnded?.();
  });
  void el.play().catch(() => onEnded?.());
  return () => {
    el.pause();
    URL.revokeObjectURL(url);
  };
}

/** Panel pengaturan TTS (T-097, T-098, T-100): penyedia suara, key ElevenLabs, pemilih suara & kecepatan, pratinjau sampel. */
export function VoiceSection({ settings, save }: VoiceSectionProps) {
  const { t } = useTranslation();
  const provider = settings.tts.provider;
  const speedPercent = Math.round(settings.tts.speed * 100);

  const [hasKeyState, setHasKeyState] = useState<boolean | undefined>();
  const hasKey = provider === 'elevenlabs' ? hasKeyState : undefined;
  const [backend, setBackend] = useState<SecretsBackendData | undefined>();
  const [replacing, setReplacing] = useState(false);
  const [newKey, setNewKey] = useState('');
  const [acceptInsecure, setAcceptInsecure] = useState(false);
  const [keyStatus, setKeyStatus] = useState<'idle' | 'testing'>('idle');
  const [keyMessage, setKeyMessage] = useState<{ kind: 'ok' | 'error'; text: string } | undefined>();
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [voicesState, setVoicesState] = useState<{ provider: string; voices: ChannelOutput<'tts:listVoices'>['voices'] }>({
    provider: 'none',
    voices: [],
  });
  const voices = provider === 'none' || voicesState.provider !== provider ? [] : voicesState.voices;
  const [sampling, setSampling] = useState(false);
  const [sampleError, setSampleError] = useState<string | undefined>();
  const stopSampleRef = useRef<(() => void) | undefined>(undefined);

  useEffect(() => () => stopSampleRef.current?.(), []);

  useEffect(() => {
    let alive = true;
    void invoke('secrets:status', undefined).then((s) => alive && setBackend(s.backend), () => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (provider !== 'elevenlabs') return;
    let alive = true;
    void invoke('secrets:has', { ref: 'elevenlabs' }).then(
      (v) => alive && setHasKeyState(v),
      () => alive && setHasKeyState(false),
    );
    return () => {
      alive = false;
    };
  }, [provider]);

  const loadVoices = async (kind: 'elevenlabs' | 'gemini') => {
    try {
      const res = await invoke('tts:listVoices', { provider: kind, language: settings.locale });
      setVoicesState({ provider: kind, voices: res.voices });
      if (!settings.tts.voiceId && res.voices[0]) {
        await save({ tts: { voiceId: res.voices[0].id } });
      }
    } catch {
      setVoicesState({ provider: kind, voices: [] });
    }
  };

  useEffect(() => {
    if (provider === 'none') return;
    if (provider !== 'gemini' && !hasKey) return;
    let alive = true;
    void invoke('tts:listVoices', { provider, language: settings.locale }).then(
      (res) => {
        if (!alive) return;
        setVoicesState({ provider, voices: res.voices });
        if (!settings.tts.voiceId && res.voices[0]) {
          void save({ tts: { voiceId: res.voices[0].id } });
        }
      },
      () => {
        if (alive) setVoicesState({ provider, voices: [] });
      },
    );
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [provider, hasKey]);

  async function saveElevenLabsKey() {
    if (keyStatus === 'testing') return;
    setKeyStatus('testing');
    setKeyMessage(undefined);
    const res = await connectSecret('elevenlabs', newKey, backend === 'basic-text' && acceptInsecure);
    setKeyStatus('idle');
    if (res.ok) {
      setNewKey('');
      setReplacing(false);
      setHasKeyState(true);
      setKeyMessage({ kind: 'ok', text: t('settings.ai.saved') });
      void loadVoices('elevenlabs');
    } else {
      setHasKeyState(await invoke('secrets:has', { ref: 'elevenlabs' }).catch(() => false));
      setKeyMessage({ kind: 'error', text: t(res.messageKey) });
    }
  }

  async function removeElevenLabsKey() {
    setConfirmRemove(false);
    await invoke('secrets:delete', { ref: 'elevenlabs' }).catch(() => undefined);
    setHasKeyState(false);
    setKeyMessage({ kind: 'ok', text: t('settings.ai.removed') });
  }

  async function previewSample() {
    if (provider === 'none' || sampling) return;
    stopSampleRef.current?.();
    setSampling(true);
    setSampleError(undefined);
    try {
      const voiceId = settings.tts.voiceId || voices[0]?.id || (provider === 'gemini' ? 'Kore' : 'EXAVITQu4vr4xnSDxMaL');
      const res = await invoke('tts:previewVoice', {
        provider,
        voiceId,
        speed: settings.tts.speed,
        language: settings.locale,
      });
      stopSampleRef.current = playBase64Sample(res.base64Audio, res.mime, () => setSampling(false));
    } catch {
      setSampling(false);
      setSampleError(t('settings.voice.sampleError'));
    }
  }

  const blocked = backend === 'unavailable' || (backend === 'basic-text' && !acceptInsecure);
  const voiceProviderOptions = [
    { value: 'none', label: t('settings.voice.none'), description: t('settings.voice.noneDesc') },
    { value: 'gemini', label: t('settings.voice.gemini'), description: t('settings.voice.geminiDesc') },
    { value: 'elevenlabs', label: t('settings.voice.elevenlabs'), description: t('settings.voice.elevenlabsDesc') },
  ];
  const handleProviderChange = (v: string) => {
    if ((v === 'none' || v === 'elevenlabs' || v === 'gemini') && v !== provider) {
      void save({ tts: { provider: v } });
    }
  };

  return (
    <>
      <RadioGroup
        label={t('settings.voice.provider')}
        value={provider}
        onChange={handleProviderChange}
        options={voiceProviderOptions}
      />

      {provider === 'gemini' ? (
        <p className="text-caption text-ui-ink-2">{t('settings.voice.geminiKeyNote')}</p>
      ) : null}

      {provider === 'elevenlabs' ? (
        <section aria-labelledby="voice-key-heading" className="flex flex-col gap-3 rounded-md border border-ui-line bg-ui-raised p-4">
          <h3 id="voice-key-heading" className="text-label font-bold text-ui-ink">
            {t('settings.voice.elevenKeyHeading')}
          </h3>
          <p className="text-body text-ui-ink-2">{hasKey === undefined ? '' : hasKey ? t('settings.ai.keyConnected') : t('settings.ai.keyMissing')}</p>
          {replacing || hasKey === false ? (
            <form
              className="flex flex-col gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                void saveElevenLabsKey();
              }}
            >
              <TextField label={t('settings.ai.newKey')} type="password" autoComplete="off" spellCheck="false" value={newKey} onChange={setNewKey} isDisabled={keyStatus === 'testing'} />
              {backend === 'basic-text' ? (
                <Switch isSelected={acceptInsecure} onChange={setAcceptInsecure}>
                  {t('onboarding.connect.insecureAck')}
                </Switch>
              ) : null}
              <div className="flex gap-3">
                <Button type="submit" variant="primary" isLoading={keyStatus === 'testing'} isDisabled={blocked || newKey.trim() === ''}>
                  {t('settings.ai.testSave')}
                </Button>
                {hasKey ? (
                  <Button variant="ghost" onPress={() => { setReplacing(false); setNewKey(''); }}>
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
                onConfirm={() => void removeElevenLabsKey()}
              >
                {t('settings.ai.removeBody')}
              </AlertDialog>
            </div>
          ) : null}
          <p role="status" className="text-label font-semibold text-ui-success">
            {keyMessage?.kind === 'ok' ? keyMessage.text : ''}
          </p>
          <p role="alert" className="text-label font-semibold text-ui-danger">
            {keyMessage?.kind === 'error' ? keyMessage.text : ''}
          </p>
        </section>
      ) : null}

      {provider !== 'none' ? (
        <div className="flex flex-col gap-4 rounded-md border border-ui-line bg-ui-raised p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <Select
                label={t('settings.voice.voiceLabel')}
                placeholder={t('settings.voice.voicePlaceholder')}
                options={voices.map((v) => ({ id: v.id, label: v.name }))}
                selectedKey={settings.tts.voiceId ?? voices[0]?.id ?? null}
                onSelectionChange={(k) => {
                  if (typeof k === 'string') void save({ tts: { voiceId: k } });
                }}
              />
            </div>
            <Button variant="ghost" onPress={() => void loadVoices(provider)}>
              {t('settings.voice.refreshVoices')}
            </Button>
          </div>
          <Slider
            label={t('settings.voice.speed', { speed: (speedPercent / 100).toFixed(2) })}
            minValue={70}
            maxValue={130}
            step={5}
            value={speedPercent}
            onChange={(v) => void save({ tts: { speed: Math.round(v) / 100 } })}
          />
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" isLoading={sampling} onPress={() => void previewSample()}>
              {sampling ? t('settings.voice.samplePlaying') : t('settings.voice.sampleBtn')}
            </Button>
            {sampleError ? (
              <p role="alert" className="text-caption font-semibold text-ui-danger">
                {sampleError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
