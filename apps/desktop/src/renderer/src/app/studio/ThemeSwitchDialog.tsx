import { Button, Dialog, Select } from '@gerak/ui';
import { ALL_THEMES, analyzeThemeSwitch, getTheme, switchProjectTheme, type ThemeId } from '@gerak/themes';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProjectStore } from './projectStore';

interface ThemeSwitchDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  doc: ProjectDocumentData;
  session: ProjectStore;
}

/**
 * Dialog ganti tema seluruh proyek di Studio (T-076):
 * menganalisis elemen tak terpetakan dan menerapkan pergantian tema dalam 1 langkah riwayat Undo.
 */
export function ThemeSwitchDialog({ isOpen, onOpenChange, doc, session }: ThemeSwitchDialogProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language ?? 'id').startsWith('en') ? 'en' : 'id';
  const [targetId, setTargetId] = useState<ThemeId>(doc.settings.themeId);

  const analysis = analyzeThemeSwitch(doc, targetId);
  const targetTheme = getTheme(targetId);
  const themeOptions = ALL_THEMES.map((th) => ({ id: th.id, label: th.name[lang] }));

  const handleSelect = (k: string | null) => {
    if (typeof k === 'string') setTargetId(k as ThemeId);
  };

  const applySwitch = (close: () => void) => {
    const label = t('studio.themeSwitch.undoAction', { theme: targetTheme?.name[lang] ?? targetId });
    session.apply(label, (draft) => {
      switchProjectTheme(draft, targetId);
    });
    close();
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} title={t('studio.themeSwitch.title')}>
      {(close) => (
        <div className="flex flex-col gap-4">
          <p className="text-body text-ui-ink-2">{t('studio.themeSwitch.description')}</p>

          <Select
            label={t('studio.themeSwitch.selectLabel')}
            placeholder={t('studio.themeSwitch.selectPlaceholder')}
            options={themeOptions}
            selectedKey={targetId}
            onSelectionChange={handleSelect}
          />

          {analysis.unmappedElements.length > 0 ? (
            <div className="rounded-md border border-ui-warn bg-ui-raised p-3 text-caption text-ui-ink">
              <p className="font-bold">{t('studio.themeSwitch.unmappedTitle', { count: analysis.unmappedElements.length })}</p>
              <ul className="mt-1 list-disc pl-5 text-ui-ink-2">
                {analysis.unmappedElements.slice(0, 6).map((item, idx) => (
                  <li key={`${item.sceneId}-${idx}`}>{item.name}</li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="text-caption text-ui-success">
              {t('studio.themeSwitch.allMapped', { count: analysis.mappedAssets.length })}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onPress={close}>
              {t('studio.themeSwitch.cancel')}
            </Button>
            <Button variant="primary" isDisabled={targetId === doc.settings.themeId} onPress={() => applySwitch(close)}>
              {t('studio.themeSwitch.apply')}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
