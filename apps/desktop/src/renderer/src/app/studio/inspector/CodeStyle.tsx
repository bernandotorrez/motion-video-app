import { Button, Switch } from '@gerak/ui';
import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';
import { useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { codeErrorStore } from '../../../../../sandbox-host/codeErrors';
import { CommitTextField, NumField, type Recipe } from './fields';
import { CodeEditorButton } from './CodeEditorButton';
import { setCodeProp } from './inspectorOps';

type CodeEl = Extract<SceneElementData, { type: 'code' }>;
type Edit = (label: string, gesture: string, recipe: Recipe) => void;

/** Hak & kepercayaan elemen code di Studio. Penegakan Pro tetap di main (ekspor/AI); UI hanya mencerminkan. */
export interface CodeAccess {
  pro: boolean;
  /** false = proyek dari sumber luar yang kodenya belum disetujui untuk dijalankan. */
  trusted: boolean;
  onTrust: () => void;
}

const isColor = (v: string) => /^(\$[a-zA-Z0-9]+|#[0-9a-fA-F]{3,8})$/.test(v);

/** Tab gaya elemen code (spec custom-code-scene §5.5): props bertipe, sunting kode, galat runtime, Pro & kepercayaan. */
export function CodeStyle({ sceneId, el, access, edit, renderColor }: { sceneId: string; el: CodeEl; access: CodeAccess; edit: Edit; renderColor: (label: string, value: string, onChange: (v: string) => void, disabled: boolean) => ReactNode }) {
  const { t } = useTranslation();
  const locked = el.locked === true || !access.pro;
  const error = useSyncExternalStore(codeErrorStore.subscribe, () => codeErrorStore.get(el.id), () => undefined);
  const act = (what: string) => t('studio.inspector.actions.style', { name: el.name, what });
  const setProp = (name: string, value: number | string | boolean) =>
    edit(act(name), `code-prop-${el.id}-${name}`, (d: ProjectDocumentData) => void setCodeProp(d, sceneId, el.id, name, value));

  const askAi = () => {
    if (!error) return;
    const text = t('studio.inspector.code.askAiPrompt', { name: el.name, phase: error.phase, message: error.message });
    window.dispatchEvent(new CustomEvent('gerak:chat-prefill', { detail: text }));
  };

  return (
    <div className="flex flex-col gap-4 pt-3">
      <div className="flex items-center gap-2">
        <span className="text-label font-semibold text-ui-ink">{t('studio.inspector.code.title')}</span>
        <span className="rounded-sm border border-ui-line px-1.5 text-caption font-semibold text-ui-ink">{t('studio.inspector.code.proBadge')}</span>
      </div>
      {!access.pro ? <p className="text-caption text-ui-ink-2">{t('studio.inspector.code.proHint')}</p> : null}

      {!access.trusted ? (
        <div className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-raised p-2.5">
          <p className="text-body text-ui-ink">{t('studio.inspector.code.untrusted')}</p>
          <Button size="sm" variant="secondary" onPress={access.onTrust}>
            {t('studio.inspector.code.trust')}
          </Button>
        </div>
      ) : null}

      {error ? (
        <div role="status" className="flex flex-col gap-2 rounded-md border border-ui-line bg-ui-raised p-2.5">
          <p className="text-body text-ui-ink">{t('studio.inspector.code.error', { phase: error.phase, message: error.message })}</p>
          <Button size="sm" variant="secondary" onPress={askAi}>
            {t('studio.inspector.code.askAi')}
          </Button>
        </div>
      ) : null}

      {(el.props ?? []).length > 0 ? (
        <div className="flex flex-col gap-3">
          {(el.props ?? []).map((p) => {
            if (typeof p.value === 'number') return <NumField key={p.name} label={p.name} value={p.value} min={-1e6} max={1e6} step={0.1} disabled={locked} onCommit={(v) => setProp(p.name, v)} />;
            if (typeof p.value === 'boolean') {
              return (
                <Switch key={p.name} isSelected={p.value} isDisabled={locked} onChange={(v) => setProp(p.name, v)}>
                  {p.name}
                </Switch>
              );
            }
            if (isColor(p.value)) return <div key={p.name}>{renderColor(p.name, p.value, (v) => setProp(p.name, v), locked)}</div>;
            return <CommitTextField key={p.name} label={p.name} value={p.value} maxLength={200} disabled={locked} onCommit={(v) => setProp(p.name, v)} />;
          })}
        </div>
      ) : null}

      {access.pro && el.locked !== true ? <CodeEditorButton sceneId={sceneId} el={el} edit={edit} /> : null}
    </div>
  );
}
