/** Gaya bersama komponen (docs/05 §6): fokus selalu terlihat, target ≥ 32 px, token saja (tanpa hex). */
import { createTV } from 'tailwind-variants/config';

/**
 * `tv` yang paham token ukuran font kita (`text-label`, `text-body-lg`, …). Tanpa ini tailwind-merge menganggapnya warna
 * teks dan membuang `text-ui-on-accent` saat bertabrakan (kontras rusak, ditemukan axe di browser nyata).
 */
export const FONT_SIZE_TOKENS = ['display', 'h1', 'h2', 'h3', 'body', 'body-lg', 'label', 'caption', 'annotation'] as const;
export const tv = createTV({ twMergeConfig: { extend: { classGroups: { 'font-size': [{ text: [...FONT_SIZE_TOKENS] }] } } } });

/** Cincin fokus RAC (`data-focus-visible`): kontras ≥ 3:1 di ketiga tema (token `focus`). */
export const focusRing =
  'outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-ui-focus data-[focus-visible]:ring-offset-2 data-[focus-visible]:ring-offset-ui-surface';

/** Kotak isian bersama (TextField, Select, ComboBox). */
export const fieldBox =
  'w-full rounded-md border-2 border-ui-line-strong bg-ui-surface text-ui-ink placeholder:text-ui-ink-muted ' +
  'data-[focus-visible]:border-ui-focus data-[focused]:border-ui-focus data-[invalid]:border-ui-danger ' +
  'data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[readonly]:bg-ui-canvas';
