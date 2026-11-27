import { AlertDialog, Button } from '@gerak/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ClaudeCodeStatusData } from '@gerak/ipc-contract';
import { invoke } from '../../lib/api';

type Pending = 'install' | 'update' | 'overwrite';
type Message = { kind: 'ok' | 'error'; text: string };

/** Pengaturan → Claude Code (T-181): status skill, pasang/perbarui dengan persetujuan, dan perintah `claude mcp add` untuk disalin. */
export function ClaudeCodeSection() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ClaudeCodeStatusData | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [pending, setPending] = useState<Pending | undefined>();
  const [message, setMessage] = useState<Message | undefined>();
  const [copied, setCopied] = useState<'ok' | 'failed' | undefined>();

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

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(status.command ?? '');
      setCopied('ok');
    } catch {
      setCopied('failed');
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

  return (
    <div className="flex flex-col gap-5">
      <p className="text-body text-ui-ink-2">{t('settings.claudeCode.intro')}</p>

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
