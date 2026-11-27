import { Button, Dialog, TextArea } from '@gerak/ui';
import { codeSourceHash } from '@gerak/engine';
import { CODE_SOURCE_MAX, checkCodeSource, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { codeErrorStore } from '../../../../../sandbox-host/codeErrors';
import type { Recipe } from './fields';
import { setCodeSource } from './inspectorOps';

type CodeEl = Extract<SceneElementData, { type: 'code' }>;
type Edit = (label: string, gesture: string, recipe: Recipe) => void;

/** Tombol + dialog sunting kode elemen code: cek sintaks sebelum simpan; simpan = satu langkah undo. */
export function CodeEditorButton({ sceneId, el, edit }: { sceneId: string; el: CodeEl; edit: Edit }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(el.source);
  const [problem, setProblem] = useState<string | undefined>();
  return (
    <Dialog
      title={t('studio.inspector.code.editorTitle', { name: el.name })}
      size="lg"
      isDismissable={false}
      onOpenChange={(open) => {
        if (open) {
          setDraft(el.source);
          setProblem(undefined);
        }
      }}
      trigger={
        <Button size="sm" variant="secondary">
          {t('studio.inspector.code.edit')}
        </Button>
      }
    >
      {(close) => (
        <div className="flex flex-col gap-3">
          <TextArea label={t('studio.inspector.code.sourceLabel')} value={draft} onChange={setDraft} rows={16} maxLength={CODE_SOURCE_MAX} />
          {problem ? (
            <p role="alert" className="text-body text-ui-danger">
              {problem}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onPress={close}>
              {t('studio.inspector.code.cancel')}
            </Button>
            <Button
              onPress={() => {
                const issue = checkCodeSource(draft);
                if (issue) {
                  setProblem(issue);
                  return;
                }
                if (draft !== el.source) {
                  edit(t('studio.inspector.code.editAction', { name: el.name }), `code-source-${el.id}-${codeSourceHash(draft)}`, (d: ProjectDocumentData) => void setCodeSource(d, sceneId, el.id, draft));
                  codeErrorStore.clear(el.id);
                }
                close();
              }}
            >
              {t('studio.inspector.code.save')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
