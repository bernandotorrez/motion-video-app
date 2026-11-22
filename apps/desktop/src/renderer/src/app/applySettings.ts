import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { SettingsData } from '@gerak/ipc-contract';
import { useSettings } from '../lib/useSettings';

const THEME_ATTR: Record<SettingsData['appearance']['theme'], string | undefined> = { system: undefined, light: 'light', dark: 'dark', 'high-contrast': 'hc' };

/**
 * Menerapkan pengaturan tampilan ke `<html>`: tema (`data-theme`; "sistem" = tanpa atribut sehingga CSS mengikuti OS),
 * skala UI (`--ui-scale`), dan kurangi gerak (`data-reduced-motion`; "sistem" = tanpa atribut → media query OS).
 */
export function applyAppearance(root: HTMLElement, appearance: SettingsData['appearance']): void {
  const theme = THEME_ATTR[appearance.theme];
  if (theme) root.dataset['theme'] = theme;
  else delete root.dataset['theme'];
  root.style.setProperty('--ui-scale', String(appearance.uiScale));
  if (appearance.reducedMotion === 'system') delete root.dataset['reducedMotion'];
  else root.dataset['reducedMotion'] = appearance.reducedMotion === 'on' ? 'true' : 'false';
}

/** Pasang di akar aplikasi: perubahan pengaturan (dari layar mana pun/jendela mana pun) langsung diterapkan, tanpa muat ulang. */
export function useApplySettings(): void {
  const { settings } = useSettings();
  const { i18n } = useTranslation();
  const appearance = settings?.appearance;
  const locale = settings?.locale;

  useEffect(() => {
    if (appearance) applyAppearance(document.documentElement, appearance);
  }, [appearance]);

  useEffect(() => {
    if (locale && i18n.language !== locale) void i18n.changeLanguage(locale);
  }, [locale, i18n]);
}
