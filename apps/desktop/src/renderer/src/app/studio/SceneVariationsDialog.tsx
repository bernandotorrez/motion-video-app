import type { GenerateVariationsResultData } from '@gerak/ipc-contract';
import type { ProjectDocumentData, SceneData } from '@gerak/scene-spec';
import { Button, Dialog, toastQueue } from '@gerak/ui';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { invoke } from '../../lib/api';
import type { ProjectStore } from './projectStore';

export interface SceneVariationsDialogProps {
  projectId: string;
  doc: ProjectDocumentData;
  session: ProjectStore;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Dialog Pilih 3 Variasi Adegan (T-079): menampilkan 3 kandidat variasi berdampingan dan menerapkan pilihan dalam 1 langkah Undo.
 */
export function SceneVariationsDialog({ projectId, doc, session, isOpen, onOpenChange }: SceneVariationsDialogProps) {
  const { t } = useTranslation();
  const [state, setState] = useState<{
    key: string;
    error: boolean;
    variations: GenerateVariationsResultData['variations'];
  }>({ key: '', error: false, variations: [] });

  const targetScene = doc.scenes[0];
  const storyboardId = targetScene?.storyboardId ?? doc.storyboard[0]?.id;
  const reqKey = isOpen && storyboardId ? `${projectId}:${storyboardId}` : '';

  useEffect(() => {
    if (!reqKey || !storyboardId) return;
    let alive = true;
    invoke('ai:generateVariations', { projectId, storyboardId }).then(
      (res) => {
        if (!alive) return;
        setState({ key: reqKey, error: false, variations: res.variations });
      },
      () => {
        if (!alive) return;
        setState({ key: reqKey, error: true, variations: [] });
      },
    );
    return () => {
      alive = false;
    };
  }, [reqKey, projectId, storyboardId]);

  const loading = Boolean(reqKey) && state.key !== reqKey;
  const error = !loading && state.key === reqKey && state.error;
  const variations = state.key === reqKey ? state.variations : [];

  const applyVariation = (candidate: SceneData, close: () => void) => () => {
    session.apply(t('studio.variations.applyAction'), (draft) => {
      const idx = draft.scenes.findIndex((s) => s.storyboardId === candidate.storyboardId);
      if (idx >= 0) draft.scenes[idx] = candidate;
      else draft.scenes.push(candidate);
    });
    toastQueue.add({ kind: 'info', title: t('studio.variations.applyAction') });
    close();
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} title={t('studio.variations.title')} size="lg">
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-body text-ui-ink-2">{t('studio.variations.description')}</p>
          {loading ? (
            <p role="status" className="text-body text-ui-ink-2">
              {t('studio.variations.loading')}
            </p>
          ) : null}
          {error ? (
            <p role="alert" className="text-body text-ui-danger">
              {t('studio.variations.failed')}
            </p>
          ) : null}
          {!loading && !error && variations.length > 0 ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {variations.map((v) => {
                const sec = Math.round(v.scene.durationInFrames / Math.max(1, doc.settings.fps));
                return (
                  <div
                    key={v.id}
                    className="flex flex-col justify-between gap-3 rounded-md border-2 border-ui-line bg-ui-raised p-3"
                  >
                    <div className="flex flex-col gap-1.5">
                      <p className="font-display text-label font-bold text-ui-ink">{v.label}</p>
                      <p className="text-caption text-ui-ink-2">{v.styleNote}</p>
                      <p className="text-caption font-semibold text-ui-ink-2">
                        {t('studio.variations.elementsMeta', {
                          recipe: v.scene.recipe,
                          elements: v.scene.elements.length,
                          seconds: sec,
                        })}
                      </p>
                    </div>
                    <Button size="sm" onPress={applyVariation(v.scene, close)}>
                      {t('studio.variations.pick')}
                    </Button>
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="flex justify-end">
            <Button variant="ghost" onPress={close}>
              {t('studio.variations.close')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
