import { AlertDialog, Button, NumberField, Select, TextField } from '@gerak/ui';
import { isAllowedBaseUrl, type AIProfileData, type ChannelOutput, type SettingsData, type SettingsPatchData } from '@gerak/ipc-contract';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';

interface CustomProfilePanelProps {
  settings: SettingsData;
  save: (patch: SettingsPatchData) => Promise<void>;
  acceptInsecure?: boolean;
  onProfileSaved?: (profile: AIProfileData) => void;
}

interface DraftProfile {
  id: string;
  name: string;
  protocol: 'openai-chat' | 'anthropic-messages';
  baseUrl: string;
  apiKey: string;
  plan: string;
  scene: string;
  edit: string;
  light: string;
  vision: string;
  inputPrice?: number;
  outputPrice?: number;
}

function slugId(name: string, existing: readonly AIProfileData[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'custom';
  let candidate = base;
  let n = 2;
  while (existing.some((p) => p.id === candidate)) {
    candidate = `${base.slice(0, 28)}-${n++}`;
  }
  return candidate;
}

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function emptyDraft(): DraftProfile {
  return {
    id: '',
    name: '',
    protocol: 'openai-chat',
    baseUrl: 'https://openrouter.ai/api/v1',
    apiKey: '',
    plan: '',
    scene: '',
    edit: '',
    light: '',
    vision: '',
  };
}

function draftFromProfile(p: AIProfileData): DraftProfile {
  const pricing = p.capabilities?.['pricing'] as { inputPerMTok?: number; outputPerMTok?: number } | undefined;
  return {
    id: p.id,
    name: p.name,
    protocol: p.protocol,
    baseUrl: p.baseUrl,
    apiKey: '',
    plan: p.models.plan,
    scene: p.models.scene,
    edit: p.models.edit,
    light: p.models.light,
    vision: p.models.vision ?? '',
    ...(typeof pricing?.inputPerMTok === 'number' ? { inputPrice: pricing.inputPerMTok } : {}),
    ...(typeof pricing?.outputPerMTok === 'number' ? { outputPrice: pricing.outputPerMTok } : {}),
  };
}

function StatusGlyph({ ok }: { ok: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className={`size-4 shrink-0 ${ok ? 'text-ui-success' : 'text-ui-warning'}`}>
      {ok ? (
        <path fill="currentColor" d="M6.5 11.2 3.3 8l1.1-1.1 2.1 2.1 5.1-5.1 1.1 1.1-6.2 6.2Z" />
      ) : (
        <path fill="currentColor" d="M8 2.5 14.5 13.5h-13L8 2.5Zm-.75 4.25v3h1.5v-3h-1.5Zm0 4v1.5h1.5v-1.5h-1.5Z" />
      )}
    </svg>
  );
}

/** Editor profil penyedia kustom + uji kemampuan (T-178, T-179). Dipakai di Onboarding dan Pengaturan -> AI. */
export function CustomProfilePanel({ settings, save, acceptInsecure = false, onProfileSaved }: CustomProfilePanelProps) {
  const { t } = useTranslation();
  const profiles = settings.ai.profiles;
  const activeProfile = profiles.find((p) => p.id === settings.ai.activeProfileId) ?? profiles[0];

  const [editing, setEditing] = useState<DraftProfile | undefined>(() =>
    profiles.length === 0 ? emptyDraft() : undefined,
  );
  const [confirmHost, setConfirmHost] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [formError, setFormError] = useState<string | undefined>();
  const [probing, setProbing] = useState(false);
  const [probeStatus, setProbeStatus] = useState<string>('');
  const [lastProbe, setLastProbe] = useState<ChannelOutput<'ai:probeProfile'> | undefined>();

  function validateAndAskHost() {
    if (!editing) return;
    if (editing.name.trim() === '' || editing.plan.trim() === '' || editing.scene.trim() === '') {
      setFormError(t('error.ipc.validation'));
      return;
    }
    if (!isAllowedBaseUrl(editing.baseUrl.trim())) {
      setFormError(t('settings.ai.baseUrlInvalid'));
      return;
    }
    setFormError(undefined);
    setConfirmHost(true);
  }

  async function commitSaveProfile() {
    if (!editing) return;
    setConfirmHost(false);
    const id = editing.id || slugId(editing.name, profiles);
    const prev = profiles.find((p) => p.id === id);
    const capabilities: Record<string, unknown> = { ...(prev?.capabilities ?? {}) };
    if (editing.inputPrice !== undefined && editing.outputPrice !== undefined && Number.isFinite(editing.inputPrice) && Number.isFinite(editing.outputPrice)) {
      capabilities['pricing'] = { inputPerMTok: editing.inputPrice, outputPerMTok: editing.outputPrice, currency: 'USD' };
    }
    const nextProfile: AIProfileData = {
      id,
      name: editing.name.trim(),
      protocol: editing.protocol,
      baseUrl: editing.baseUrl.trim().replace(/\/+$/, ''),
      models: {
        plan: editing.plan.trim(),
        scene: editing.scene.trim(),
        edit: (editing.edit.trim() || editing.scene.trim()),
        light: (editing.light.trim() || editing.plan.trim()),
        ...(editing.vision.trim() ? { vision: editing.vision.trim() } : {}),
      },
      ...(Object.keys(capabilities).length > 0 ? { capabilities } : {}),
      ...(prev?.probedAt ? { probedAt: prev.probedAt } : {}),
    };

    if (editing.apiKey.trim().length > 0) {
      await invoke('secrets:set', {
        ref: `profile:${id}`,
        key: editing.apiKey.trim(),
        ...(acceptInsecure ? { acceptInsecure: true } : {}),
      });
    }

    const exists = profiles.some((p) => p.id === id);
    const nextProfiles = exists ? profiles.map((p) => (p.id === id ? nextProfile : p)) : [...profiles, nextProfile];
    await save({ ai: { provider: 'custom', activeProfileId: id, profiles: nextProfiles } });
    setEditing(undefined);
    setLastProbe(undefined);
    onProfileSaved?.(nextProfile);
  }

  async function deleteActiveProfile() {
    if (!activeProfile) return;
    setConfirmDelete(false);
    await invoke('secrets:delete', { ref: `profile:${activeProfile.id}` }).catch(() => undefined);
    const remaining = profiles.filter((p) => p.id !== activeProfile.id);
    await save({
      ai: {
        profiles: remaining,
        ...(remaining[0] ? { activeProfileId: remaining[0].id } : { provider: 'anthropic' }),
      },
    });
    if (remaining.length === 0) setEditing(emptyDraft());
  }

  async function runProbe() {
    if (!activeProfile || probing) return;
    setProbing(true);
    setProbeStatus(t('settings.ai.probeRunning'));
    try {
      const report = await invoke('ai:probeProfile', { profileId: activeProfile.id });
      setLastProbe(report);
      setProbeStatus(t('settings.ai.probeSuccess'));
    } catch {
      setProbeStatus(t('settings.ai.probeFailed'));
    } finally {
      setProbing(false);
    }
  }

  const storedCaps = (lastProbe?.capabilities ?? activeProfile?.capabilities) as
    | {
        streaming?: boolean;
        structured?: 'json_schema' | 'json_object' | 'prompt_only';
        vision?: boolean;
        webSearch?: boolean;
        contextTokens?: number;
        compatibility?: 'good' | 'fair' | 'limited';
        warnings?: string[];
      }
    | undefined;
  const compat = lastProbe?.compatibility ?? storedCaps?.compatibility;
  const compatLabel =
    compat === 'good'
      ? t('settings.ai.compatGood')
      : compat === 'fair'
        ? t('settings.ai.compatFair')
        : compat === 'limited'
          ? t('settings.ai.compatLimited')
          : undefined;

  const handleActiveProfileChange = (k: string | null) => {
    if (typeof k === 'string') {
      setLastProbe(undefined);
      void save({ ai: { provider: 'custom', activeProfileId: k } });
    }
  };
  const protocolOptions = [
    { id: 'openai-chat', label: t('settings.ai.protocolOpenai') },
    { id: 'anthropic-messages', label: t('settings.ai.protocolAnthropic') },
  ];
  const handleProtocolChange = (k: string | null) => {
    if (editing && (k === 'openai-chat' || k === 'anthropic-messages')) {
      setEditing({ ...editing, protocol: k });
    }
  };

  return (
    <section aria-labelledby="custom-provider-heading" className="flex flex-col gap-4 rounded-md border border-ui-line bg-ui-raised p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="custom-provider-heading" className="text-label font-bold text-ui-ink">
          {t('settings.ai.customSectionHeading')}
        </h3>
        <Button variant="secondary" onPress={() => setEditing(emptyDraft())}>
          {t('settings.ai.addProfile')}
        </Button>
      </div>

      {profiles.length > 0 ? (
        <div className="flex flex-col gap-3">
          <Select
            label={t('settings.ai.activeProfile')}
            placeholder={t('settings.ai.activeProfile')}
            options={profiles.map((p) => ({ id: p.id, label: `${p.name} (${hostOf(p.baseUrl)})` }))}
            selectedKey={activeProfile?.id ?? null}
            onSelectionChange={handleActiveProfileChange}
          />

          {activeProfile && !editing ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="primary" isLoading={probing} onPress={() => void runProbe()}>
                {t('settings.ai.probeRun')}
              </Button>
              <Button variant="secondary" onPress={() => setEditing(draftFromProfile(activeProfile))}>
                {t('settings.ai.editProfile')}
              </Button>
              <AlertDialog
                isOpen={confirmDelete}
                onOpenChange={setConfirmDelete}
                trigger={<Button variant="danger">{t('settings.ai.deleteProfile')}</Button>}
                title={t('settings.ai.deleteProfileTitle')}
                confirmLabel={t('settings.ai.removeConfirm')}
                cancelLabel={t('settings.ai.removeCancel')}
                variant="danger"
                onConfirm={() => void deleteActiveProfile()}
              >
                {t('settings.ai.deleteProfileBody')}
              </AlertDialog>
            </div>
          ) : null}
        </div>
      ) : null}

      <p role="status" className="text-caption font-medium text-ui-ink-2">
        {probeStatus}
      </p>

      {activeProfile && storedCaps && !editing ? (
        <div className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-surface p-3">
          {compatLabel ? (
            <div className="flex items-center gap-2 text-label font-bold text-ui-ink">
              <StatusGlyph ok={compat === 'good'} />
              <span>{t('settings.ai.compatBadge', { level: compatLabel })}</span>
            </div>
          ) : null}
          <ul className="grid gap-1.5 text-caption text-ui-ink-2 sm:grid-cols-2">
            <li className="flex items-center gap-2">
              <StatusGlyph ok={Boolean(storedCaps.streaming)} />
              <span>
                {t('settings.ai.capStatus', {
                  name: t('settings.ai.capStreaming'),
                  status: storedCaps.streaming ? t('settings.ai.capSupported') : t('settings.ai.capUnsupported'),
                })}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <StatusGlyph ok={storedCaps.structured === 'json_schema'} />
              <span>{t('settings.ai.capStructured', { mode: storedCaps.structured ?? 'prompt_only' })}</span>
            </li>
            <li className="flex items-center gap-2">
              <StatusGlyph ok={Boolean(storedCaps.vision)} />
              <span>
                {t('settings.ai.capStatus', {
                  name: t('settings.ai.capVision'),
                  status: storedCaps.vision ? t('settings.ai.capSupported') : t('settings.ai.capUnsupported'),
                })}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <StatusGlyph ok={Boolean(storedCaps.webSearch)} />
              <span>
                {t('settings.ai.capStatus', {
                  name: t('settings.ai.capWebSearch'),
                  status: storedCaps.webSearch ? t('settings.ai.capSupported') : t('settings.ai.capUnsupported'),
                })}
              </span>
            </li>
            {typeof storedCaps.contextTokens === 'number' ? (
              <li className="flex items-center gap-2">
                <StatusGlyph ok={storedCaps.contextTokens >= 32_000} />
                <span>{t('settings.ai.capContext', { tokens: storedCaps.contextTokens.toLocaleString() })}</span>
              </li>
            ) : null}
          </ul>
          {storedCaps.structured && storedCaps.structured !== 'json_schema' ? (
            <p className="text-caption text-ui-warning">{t('settings.ai.warnStructured', { mode: storedCaps.structured })}</p>
          ) : null}
          {storedCaps.vision === false ? <p className="text-caption text-ui-warning">{t('settings.ai.warnVision')}</p> : null}
          {typeof storedCaps.contextTokens === 'number' && storedCaps.contextTokens < 32_000 ? (
            <p className="text-caption font-semibold text-ui-danger">{t('settings.ai.warnContextSmall')}</p>
          ) : null}
        </div>
      ) : null}

      {editing ? (
        <div className="flex flex-col gap-3 rounded-md border border-ui-line bg-ui-surface p-4">
          <TextField label={t('settings.ai.profileName')} value={editing.name} onChange={(v) => setEditing({ ...editing, name: v })} />
          <Select
            label={t('settings.ai.protocol')}
            placeholder={t('settings.ai.protocol')}
            options={protocolOptions}
            selectedKey={editing.protocol}
            onSelectionChange={handleProtocolChange}
          />
          <TextField
            label={t('settings.ai.baseUrl')}
            description={t('settings.ai.baseUrlHint')}
            value={editing.baseUrl}
            onChange={(v) => setEditing({ ...editing, baseUrl: v })}
          />
          <TextField
            label={t('settings.ai.customKeyOptional')}
            type="password"
            autoComplete="off"
            spellCheck="false"
            value={editing.apiKey}
            onChange={(v) => setEditing({ ...editing, apiKey: v })}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t('settings.ai.modelPlan')} value={editing.plan} onChange={(v) => setEditing({ ...editing, plan: v })} />
            <TextField label={t('settings.ai.modelScene')} value={editing.scene} onChange={(v) => setEditing({ ...editing, scene: v })} />
            <TextField label={t('settings.ai.modelEdit')} value={editing.edit} onChange={(v) => setEditing({ ...editing, edit: v })} />
            <TextField label={t('settings.ai.modelLight')} value={editing.light} onChange={(v) => setEditing({ ...editing, light: v })} />
          </div>
          <TextField label={t('settings.ai.modelVision')} value={editing.vision} onChange={(v) => setEditing({ ...editing, vision: v })} />
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField
              label={t('settings.ai.priceInput')}
              minValue={0}
              step={0.01}
              value={editing.inputPrice ?? Number.NaN}
              onChange={(v) => setEditing({ ...editing, inputPrice: Number.isNaN(v) ? undefined : v })}
            />
            <NumberField
              label={t('settings.ai.priceOutput')}
              minValue={0}
              step={0.01}
              value={editing.outputPrice ?? Number.NaN}
              onChange={(v) => setEditing({ ...editing, outputPrice: Number.isNaN(v) ? undefined : v })}
            />
          </div>
          {formError ? (
            <p role="alert" className="text-caption font-semibold text-ui-danger">
              {formError}
            </p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" onPress={validateAndAskHost}>
              {t('settings.ai.saveProfile')}
            </Button>
            {profiles.length > 0 ? (
              <Button variant="ghost" onPress={() => setEditing(undefined)}>
                {t('settings.ai.cancelReplace')}
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <AlertDialog
        isOpen={confirmHost}
        onOpenChange={setConfirmHost}
        title={t('settings.ai.confirmHostTitle', { host: hostOf(editing?.baseUrl ?? '') })}
        confirmLabel={t('settings.ai.confirmHostAccept')}
        cancelLabel={t('settings.ai.confirmHostCancel')}
        onConfirm={() => void commitSaveProfile()}
      >
        {t('settings.ai.confirmHostBody', { host: hostOf(editing?.baseUrl ?? '') })}
      </AlertDialog>
    </section>
  );
}
