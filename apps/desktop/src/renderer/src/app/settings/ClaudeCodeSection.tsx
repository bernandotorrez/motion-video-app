import { AlertDialog, Button } from '@gerak/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClaudeCodeStatusData } from '@gerak/ipc-contract';
import { invoke } from '../../lib/api';

type Pending = 'install' | 'update' | 'overwrite';
type Message = { kind: 'ok' | 'error'; text: string };

const STARTER_PROMPTS = ['kawaii', 'history', 'isometric'] as const;

/**
 * Pengaturan → Claude Code, Gemini & Antigravity:
 * - Kartu "Pasang Otomatis (1 Klik)" ramah orang awam (tanpa terminal!)
 * - 3 tombol "Salin Contoh Kalimat Siap Pakai"
 * - Kontrol manual per komponen & perintah `claude mcp add` untuk pengguna lanjutan
 */
export function ClaudeCodeSection() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ClaudeCodeStatusData | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState<Pending | undefined>();
  const [message, setMessage] = useState<Message | undefined>();
  const [easyMsg, setEasyMsg] = useState<Message | undefined>();
  const [easyBusy, setEasyBusy] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'failed' | undefined>();
  const [copiedStarter, setCopiedStarter] = useState<string | undefined>();

  useEffect(() => {
    let alive = true;
    invoke('claudeCode:status', undefined).then(
      (s) => {
        if (alive) setStatus(s);
      },
      () => {
        if (alive) setLoadFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  const reload = async () => {
    try {
      setStatus(await invoke('claudeCode:status', undefined));
    } catch {
      setLoadFailed(true);
    }
  };

  if (loadFailed) {
    return (
      <p role="alert" className="text-body text-ui-danger">
        {t('settings.claudeCode.loadFailed')}
      </p>
    );
  }
  if (!status) {
    return (
      <p role="status" className="text-body text-ui-ink-2">
        {t('settings.claudeCode.loading')}
      </p>
    );
  }

  const run = async (overwrite: boolean) => {
    setMessage(undefined);
    try {
      const res = await invoke('claudeCode:installSkill', { overwrite });
      if (res.written) setMessage({ kind: 'ok', text: res.backupPath ? t('settings.claudeCode.installedBackup', { path: res.backupPath }) : t('settings.claudeCode.installed') });
      else if (res.reason === 'exists-modified') setMessage({ kind: 'error', text: t('settings.claudeCode.refusedModified') });
      await reload();
    } catch {
      setMessage({ kind: 'error', text: t('settings.claudeCode.installFailed') });
    }
  };

  const runEasySetup = async () => {
    if (easyBusy) return;
    setEasyBusy(true);
    setEasyMsg(undefined);
    try {
      const res = await invoke('claudeCode:easySetup', { overwrite: status.state === 'modified' });
      if (res.reason === 'exists-modified') {
        setEasyMsg({ kind: 'error', text: t('settings.claudeCode.refusedModified') });
      } else if (res.claudeMcpConnected) {
        setEasyMsg({ kind: 'ok', text: t('settings.claudeCode.easyDoneAll') });
      } else {
        setEasyMsg({ kind: 'ok', text: t('settings.claudeCode.easyDonePartial') });
      }
      await reload();
    } catch {
      setEasyMsg({ kind: 'error', text: t('settings.claudeCode.installFailed') });
    } finally {
      setEasyBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(status.command ?? '');
      setCopied('ok');
    } catch {
      setCopied('failed');
    }
  };

  const copyStarter = async (key: (typeof STARTER_PROMPTS)[number]) => {
    try {
      await navigator.clipboard.writeText(t(`settings.claudeCode.starters.${key}.prompt`));
      setCopiedStarter(key);
    } catch {
      setCopiedStarter(undefined);
    }
  };

  const stateText = t(`settings.claudeCode.state.${status.state}`, { version: status.version ?? '', bundled: status.bundledVersion });
  const action: { key: Pending; label: string; variant: 'primary' | 'secondary' } | undefined =
    status.state === 'missing'
      ? { key: 'install', label: t('settings.claudeCode.install'), variant: 'primary' }
      : status.state === 'outdated'
        ? { key: 'update', label: t('settings.claudeCode.update'), variant: 'primary' }
        : status.state === 'modified'
          ? { key: 'overwrite', label: t('settings.claudeCode.overwrite'), variant: 'secondary' }
          : undefined;
  const titleKey = { install: 'confirmTitle', update: 'confirmUpdateTitle', overwrite: 'confirmOverwriteTitle' } as const;
  const bodyKey = { install: 'confirmBody', update: 'confirmUpdateBody', overwrite: 'confirmOverwriteBody' } as const;

  const allReady = status.state === 'current' && status.antigravityInstalled === true;

  return (
    <div className="flex flex-col gap-5">
      <p className="text-body text-ui-ink-2">{t('settings.claudeCode.intro')}</p>

      {/* Kartu 1-Klik untuk Orang Awam */}
      <section aria-labelledby="cc-easy" className="flex flex-col gap-3 rounded-md border border-ui-accent bg-ui-raised p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="cc-easy" className="text-label font-bold text-ui-ink">
            {t('settings.claudeCode.easyHeading')}
          </h3>
          {allReady ? (
            <span className="rounded-full bg-ui-surface px-2.5 py-0.5 text-caption font-semibold text-ui-success">
              {t('settings.claudeCode.easyReadyBadge')}
            </span>
          ) : null}
        </div>
        <p className="text-caption text-ui-ink-2">{t('settings.claudeCode.easyDesc')}</p>
        <div>
          <Button variant="primary" isDisabled={easyBusy} onPress={() => void runEasySetup()}>
            {allReady ? t('settings.claudeCode.easyReinstall') : t('settings.claudeCode.easyButton')}
          </Button>
        </div>
        {easyMsg?.kind === 'ok' ? (
          <p role="status" className="text-label font-semibold text-ui-success">
            {easyMsg.text}
          </p>
        ) : null}
        {easyMsg?.kind === 'error' ? (
          <p role="alert" className="text-label font-semibold text-ui-danger">
            {easyMsg.text}
          </p>
        ) : null}
      </section>

      {/* Kartu Contoh Kalimat Siap Pakai */}
      <section aria-labelledby="cc-starters" className="flex flex-col gap-3 rounded-md border border-ui-line bg-ui-raised p-4">
        <h3 id="cc-starters" className="text-label font-bold text-ui-ink">
          {t('settings.claudeCode.startersHeading')}
        </h3>
        <p className="text-caption text-ui-ink-2">{t('settings.claudeCode.startersDesc')}</p>
        <div className="flex flex-col gap-2">
          {STARTER_PROMPTS.map((key) => (
            <div key={key} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-ui-line bg-ui-surface p-3">
              <div className="flex flex-col gap-0.5">
                <span className="text-caption font-bold text-ui-ink">{t(`settings.claudeCode.starters.${key}.title`)}</span>
                <span className="text-caption text-ui-ink-2">{t(`settings.claudeCode.starters.${key}.prompt`)}</span>
              </div>
              <Button variant="secondary" onPress={() => void copyStarter(key)}>
                {copiedStarter === key ? t('settings.claudeCode.starterCopied') : t('settings.claudeCode.starterCopy')}
              </Button>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="cc-skill" className="flex flex-col gap-3 rounded-md border border-ui-line bg-ui-raised p-4">
        <h3 id="cc-skill" className="text-label font-bold text-ui-ink">
          {t('settings.claudeCode.skillHeading')}
        </h3>
        <p className="text-body font-semibold text-ui-ink">{stateText}</p>
        {status.state === 'modified' ? <p className="text-caption text-ui-warning">{t('settings.claudeCode.modifiedWarning')}</p> : null}
        <dl className="text-caption">
          <dt className="font-semibold text-ui-ink">{t('settings.claudeCode.targetLabel')}</dt>
          <dd className="break-all text-ui-ink-2">{status.targetPath}</dd>
        </dl>
        {action ? (
          <div>
            <Button variant={action.variant} onPress={() => setPending(action.key)}>
              {action.label}
            </Button>
          </div>
        ) : null}
        <p role="status" className="text-label font-semibold text-ui-success">
          {message?.kind === 'ok' ? message.text : ''}
        </p>
        <p role="alert" className="text-label font-semibold text-ui-danger">
          {message?.kind === 'error' ? message.text : ''}
        </p>
      </section>

      <section aria-labelledby="cc-command" className="flex flex-col gap-3 rounded-md border border-ui-line bg-ui-raised p-4">
        <h3 id="cc-command" className="text-label font-bold text-ui-ink">
          {t('settings.claudeCode.commandHeading')}
        </h3>
        <p className="text-caption text-ui-ink-2">{t('settings.claudeCode.commandDesc')}</p>
        {status.command === null ? (
          <p className="text-body text-ui-ink-2">{t('settings.claudeCode.commandUnavailable')}</p>
        ) : (
          <>
            <code aria-label={t('settings.claudeCode.commandLabel')} className="block break-all rounded-md border border-ui-line bg-ui-surface p-3 font-mono text-caption text-ui-ink">
              {status.command}
            </code>
            <div>
              <Button variant="secondary" onPress={() => void copy()}>
                {t('settings.claudeCode.copy')}
              </Button>
            </div>
          </>
        )}
        <p role="status" className="text-label font-semibold text-ui-success">
          {copied === 'ok' ? t('settings.claudeCode.copied') : ''}
        </p>
        <p role="alert" className="text-label font-semibold text-ui-danger">
          {copied === 'failed' ? t('settings.claudeCode.copyFailed') : ''}
        </p>
      </section>

      <AlertDialog
        isOpen={pending !== undefined}
        onOpenChange={(open) => !open && setPending(undefined)}
        title={t(`settings.claudeCode.${titleKey[pending ?? 'install']}`)}
        confirmLabel={t('settings.claudeCode.confirm')}
        cancelLabel={t('settings.claudeCode.cancel')}
        variant={pending === 'overwrite' ? 'danger' : 'primary'}
        onConfirm={() => void run(pending === 'overwrite')}
      >
        <span className="break-all">{t(`settings.claudeCode.${bodyKey[pending ?? 'install']}`, { path: status.targetPath })}</span>
      </AlertDialog>
    </div>
  );
}
