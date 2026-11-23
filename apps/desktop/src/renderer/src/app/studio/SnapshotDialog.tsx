import type { ProjectSnapshotSummaryData } from '@gerak/ipc-contract';
import { Button, Dialog, TextField, toastQueue } from '@gerak/ui';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatRelative } from '../../i18n/format';
import type { Locale } from '../../i18n';
import { invoke } from '../../lib/api';
import type { ProjectStore } from './projectStore';

export interface SnapshotDialogProps {
  projectId: string;
  session: ProjectStore;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Dialog Riwayat Versi Snapshot (`history/`, T-078): simpan manual & pulihkan tanpa merusak undo stack. */
export function SnapshotDialog({ projectId, session, isOpen, onOpenChange }: SnapshotDialogProps) {
  const { t, i18n } = useTranslation();
  const locale = (i18n.language === 'en' ? 'en' : 'id') as Locale;
  const [snapshots, setSnapshots] = useState<ProjectSnapshotSummaryData[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [label, setLabel] = useState('');
  const [busyId, setBusyId] = useState<string | undefined>();

  const load = useCallback(async () => {
    try {
      const list = await invoke('project:listSnapshots', { id: projectId });
      setSnapshots(list);
    } catch {
      setSnapshots([]);
    } finally {
      setLoaded(true);
    }
  }, [projectId]);

  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    invoke('project:listSnapshots', { id: projectId }).then(
      (list) => {
        if (!alive) return;
        setSnapshots(list);
        setLoaded(true);
      },
      () => {
        if (!alive) return;
        setSnapshots([]);
        setLoaded(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [isOpen, projectId]);
  const loading = isOpen && !loaded;

  const onSaveSnapshot = async () => {
    try {
      const doc = session.store.getState().doc;
      await invoke('project:createSnapshot', {
        id: projectId,
        ...(label.trim() ? { label: label.trim() } : {}),
        ...(doc ? { doc } : {}),
      });
      setLabel('');
      await load();
      toastQueue.add({ kind: 'info', title: t('studio.snapshots.savedToast') });
    } catch {
      toastQueue.add({ kind: 'error', title: t('studio.snapshots.saveFailed') });
    }
  };

  const onRestore = (snapshotId: string, close: () => void) => async () => {
    setBusyId(snapshotId);
    try {
      const restored = await invoke('project:restoreSnapshot', { id: projectId, snapshotId });
      // Terapkan lewat session.apply agar aksi pemulihan bisa di-Undo 1 langkah di Studio.
      session.apply(t('studio.snapshots.restoreAction'), (draft) => {
        draft.meta = restored.meta;
        draft.settings = restored.settings;
        draft.storyboard = restored.storyboard;
        draft.scenes = restored.scenes;
        draft.audio = restored.audio;
        draft.captions = restored.captions;
        draft.assets = restored.assets;
      });
      toastQueue.add({ kind: 'info', title: t('studio.snapshots.restoredToast') });
      close();
    } catch {
      toastQueue.add({ kind: 'error', title: t('studio.snapshots.restoreFailed') });
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} title={t('studio.snapshots.title')} size="md">
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-body text-ui-ink-2">{t('studio.snapshots.description')}</p>
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField
                label={t('studio.snapshots.labelField')}
                placeholder={t('studio.snapshots.labelPlaceholder')}
                value={label}
                maxLength={80}
                onChange={setLabel}
              />
            </div>
            <Button onPress={() => void onSaveSnapshot()}>{t('studio.snapshots.saveButton')}</Button>
          </div>
          {loading ? (
            <p role="status" className="text-body text-ui-ink-2">
              {t('studio.snapshots.loading')}
            </p>
          ) : snapshots.length === 0 ? (
            <p className="text-body text-ui-ink-2">{t('studio.snapshots.empty')}</p>
          ) : (
            <ul className="flex max-h-72 flex-col gap-2 overflow-y-auto" aria-label={t('studio.snapshots.listLabel')}>
              {snapshots.map((snap) => (
                <li
                  key={snap.id}
                  className="flex items-center justify-between gap-3 rounded-md border border-ui-line bg-ui-raised px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-label font-semibold text-ui-ink">
                      {snap.label ?? formatRelative(new Date(snap.createdAt), new Date(), locale)}
                    </p>
                    <p className="text-caption text-ui-ink-2">
                      {t('studio.snapshots.meta', {
                        scenes: snap.sceneCount,
                        time: new Date(snap.createdAt).toLocaleTimeString(),
                      })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    isLoading={busyId === snap.id}
                    onPress={() => void onRestore(snap.id, close)()}
                  >
                    {t('studio.snapshots.restoreButton')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-end">
            <Button variant="ghost" onPress={close}>
              {t('studio.snapshots.close')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
