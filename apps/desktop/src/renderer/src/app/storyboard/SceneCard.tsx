import { IconButton, Menu, NumberField, TextArea, TextField } from '@gerak/ui';
import type { KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { StoryboardSceneData } from '@gerak/scene-spec';
import { checkNarration } from './narration';

export interface SceneCardProps {
  scene: StoryboardSceneData;
  /** 0-based. */
  index: number;
  total: number;
  language: string;
  audience: string;
  /** Terkunci (AI sedang bekerja) atau sedang ditulis ulang. */
  isLocked: boolean;
  isRegenerating: boolean;
  onChange: (patch: Partial<StoryboardSceneData>) => void;
  onMove: (delta: -1 | 1) => void;
  onAction: (action: 'regenerate' | 'regenerateVoice' | 'duplicate' | 'delete' | 'insertAfter') => void;
  onDragStart: () => void;
  onDropOn: () => void;
}

const Grip = () => (
  <svg viewBox="0 0 16 16" fill="currentColor">
    <circle cx="5" cy="3.500" r="1.200" /><circle cx="11" cy="3.500" r="1.200" /><circle cx="5" cy="8" r="1.200" /><circle cx="11" cy="8" r="1.200" /><circle cx="5" cy="12.500" r="1.200" /><circle cx="11" cy="12.500" r="1.200" />
  </svg>
);
const Dots = () => (
  <svg viewBox="0 0 16 16" fill="currentColor">
    <circle cx="3" cy="8" r="1.500" /><circle cx="8" cy="8" r="1.500" /><circle cx="13" cy="8" r="1.500" />
  </svg>
);

/** Kartu satu adegan storyboard (docs/06 §4.4): edit inline, hitung kata → detik dengan peringatan teks, menu aksi, pegangan pindah. */
export function SceneCard({ scene, index, total, language, audience, isLocked, isRegenerating, onChange, onMove, onAction, onDragStart, onDropOn }: SceneCardProps) {
  const { t } = useTranslation();
  const number = index + 1;
  const check = checkNarration(scene.narration, scene.targetDurationSec, language, audience);
  const disabled = isLocked || isRegenerating;
  const menuItems = [
    { id: 'regenerate', label: t('storyboard.menu.regenerate') },
    { id: 'regenerateVoice', label: t('storyboard.regenerateVoice'), isDisabled: scene.narration.trim() === '' },
    { id: 'duplicate', label: t('storyboard.menu.duplicate') },
    { id: 'insertAfter', label: t('storyboard.menu.insertAfter') },
    { id: 'moveUp', label: t('storyboard.menu.moveUp'), isDisabled: index === 0, separatorBefore: true },
    { id: 'moveDown', label: t('storyboard.menu.moveDown'), isDisabled: index === total - 1 },
    { id: 'delete', label: t('storyboard.menu.delete'), isDanger: true, separatorBefore: true },
  ];

  const onHandleKey = (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    onMove(e.key === 'ArrowUp' ? -1 : 1);
  };

  return (
    // Seret-lepas hanyalah alternatif pointer; pemindahan lewat keyboard (pegangan Alt+↑/↓ dan menu) selalu tersedia (WCAG 2.5.7).
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <article
      aria-label={t('storyboard.card.label', { number })}
      aria-busy={isRegenerating || undefined}
      draggable={!disabled}
      onDragStart={onDragStart}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        onDropOn();
      }}
      data-scene-id={scene.id}
      className="flex flex-col gap-3 rounded-lg border-2 border-ui-line-strong bg-ui-raised p-4 shadow-[0_3px_0_var(--color-shadow-hard)]"
    >
      <header className="flex items-center gap-2">
        <button
          type="button"
          aria-label={t('storyboard.card.handle', { number })}
          aria-describedby={`${scene.id}-handle-hint`}
          disabled={disabled}
          onKeyDown={onHandleKey}
          className="flex size-8 cursor-grab items-center justify-center rounded-md text-ui-ink-2 outline-none hover:bg-ui-overlay focus-visible:ring-2 focus-visible:ring-ui-focus disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span aria-hidden="true" className="size-4">
            <Grip />
          </span>
        </button>
        <span id={`${scene.id}-handle-hint`} className="sr-only">
          {t('storyboard.card.handleHint')}
        </span>
        <p className="font-display text-h3 text-ui-ink">{t('storyboard.card.label', { number })}</p>
        {scene.status === 'error' ? <span className="text-caption font-semibold text-ui-danger">{t('storyboard.card.error')}</span> : null}
        <div className="ml-auto">
          <Menu
            aria-label={t('storyboard.card.menu', { number })}
            trigger={<IconButton aria-label={t('storyboard.card.menu', { number })} icon={<Dots />} noTooltip isDisabled={disabled} />}
            onAction={(id) => {
              if (id === 'moveUp') onMove(-1);
              else if (id === 'moveDown') onMove(1);
              else onAction(id as 'regenerate' | 'regenerateVoice' | 'duplicate' | 'delete' | 'insertAfter');
            }}
            items={menuItems}
          />
        </div>
      </header>

      <TextField label={t('storyboard.card.title')} value={scene.title} maxLength={80} isDisabled={disabled} onChange={(title) => onChange({ title })} />
      <div className="flex flex-col gap-1">
        <TextArea
          label={t('storyboard.card.narration')}
          rows={3}
          value={scene.narration}
          isDisabled={disabled}
          onChange={(narration) => onChange({ narration })}
          description={
            <span data-too-long={check.tooLong || undefined} className={check.tooLong ? 'font-semibold text-ui-warning' : ''}>
              {check.tooLong
                ? `⚠ ${t('storyboard.card.tooLong', { words: check.words, seconds: check.seconds, duration: scene.targetDurationSec })}`
                : t('storyboard.card.words', { words: check.words, seconds: check.seconds })}
            </span>
          }
        />
      </div>
      <TextField label={t('storyboard.card.onScreen')} value={scene.onScreenText ?? ''} maxLength={300} isDisabled={disabled} onChange={(v) => onChange({ onScreenText: v })} />
      <TextArea label={t('storyboard.card.visual')} rows={2} value={scene.visualIntent} isDisabled={disabled} onChange={(visualIntent) => onChange({ visualIntent })} />
      <div className="w-40">
        <NumberField label={t('storyboard.card.duration')} minValue={1} maxValue={120} step={1} value={scene.targetDurationSec} isDisabled={disabled} onChange={(v) => !Number.isNaN(v) && onChange({ targetDurationSec: v })} />
      </div>
    </article>
  );
}
