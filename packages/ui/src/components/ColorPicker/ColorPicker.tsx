import type { ReactNode } from 'react';
import { ColorField, ColorSwatch, ColorSwatchPicker, ColorSwatchPickerItem, FieldError, Input, Label, parseColor } from 'react-aria-components';
import { contrastRatio } from './contrast';

export interface Swatch {
  id: string;
  /** Nama untuk pembaca layar (mis. token tema "Aksen"). */
  name: string;
  hex: string;
}

export interface ColorPickerProps {
  /** Label terlihat dan nama aksesibel (WAJIB). */
  label: ReactNode;
  /** Warna `#RRGGBB`. */
  value: string;
  onChange: (hex: string) => void;
  /** Swatch token tema; warna kustom lewat kolom hex. */
  swatches: readonly Swatch[];
  /** Warna latar adegan tempat warna ini dipakai (untuk indikator kontras). */
  background: string;
  /** Ambang kontras: 4,5 (teks normal), 3 (teks besar/komponen). */
  minRatio?: number;
  /** Teks indikator, mis. `(r, ok) => ok ? "Kontras 7,2:1 — lolos" : "Kontras 2,1:1 — terlalu rendah"` (WAJIB; lewat i18n, tidak hanya warna). */
  contrastLabel: (ratio: number, passes: boolean) => string;
  /** Pesan untuk heks yang tidak valid. */
  invalidMessage: string;
  /** Nama kolom heks. */
  hexLabel: string;
  /** Nama grup swatch. */
  swatchesLabel: string;
}

const norm = (hex: string) => (hex.startsWith('#') ? hex : `#${hex}`).toUpperCase();

/** Pemilih warna: swatch token tema + heks kustom, dengan rasio kontras langsung terhadap latar adegan. */
export function ColorPicker({ label, value, onChange, swatches, background, minRatio = 4.5, contrastLabel, invalidMessage, hexLabel, swatchesLabel }: ColorPickerProps) {
  const ratio = contrastRatio(value, background);
  const passes = ratio !== undefined && ratio >= minRatio;
  let color;
  try {
    color = parseColor(norm(value));
  } catch {
    color = undefined;
  }
  return (
    <div role="group" aria-label={typeof label === 'string' ? label : undefined} className="flex w-72 flex-col gap-3">
      <span className="text-label font-semibold text-ui-ink">{label}</span>
      <ColorSwatchPicker aria-label={swatchesLabel} {...(color ? { value: color } : {})} onChange={(c) => onChange(c.toString('hex'))} className="flex flex-wrap gap-2">
        {swatches.map((s) => (
          <ColorSwatchPickerItem
            key={s.id}
            color={s.hex}
            aria-label={s.name}
            className="size-8 cursor-pointer rounded-md border-2 border-ui-line-strong outline-none data-[focus-visible]:ring-2 data-[focus-visible]:ring-ui-focus data-[focus-visible]:ring-offset-2 data-[focus-visible]:ring-offset-ui-surface data-[selected]:border-ui-ink data-[selected]:ring-2 data-[selected]:ring-ui-ink"
          >
            <ColorSwatch className="size-full rounded-[10px]" />
          </ColorSwatchPickerItem>
        ))}
      </ColorSwatchPicker>
      <ColorField
        value={color ?? null}
        onChange={(c) => {
          if (c) onChange(c.toString('hex'));
        }}
        className="flex flex-col gap-1"
        isInvalid={color === undefined}
      >
        <Label className="sr-only">{hexLabel}</Label>
        <Input className="h-10 rounded-md border-2 border-ui-line-strong bg-ui-surface px-3 font-mono text-body text-ui-ink outline-none data-[focused]:border-ui-focus data-[invalid]:border-ui-danger" />
        <FieldError className="text-caption font-semibold text-ui-danger">{invalidMessage}</FieldError>
      </ColorField>
      {ratio !== undefined ? (
        <p data-passes={passes} className={`flex items-center gap-2 text-caption font-semibold ${passes ? 'text-ui-success' : 'text-ui-danger'}`}>
          <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {passes ? <path d="M3 8.5 6.5 12 13 4.5" /> : <path d="M4 4l8 8M12 4l-8 8" />}
          </svg>
          {contrastLabel(ratio, passes)}
        </p>
      ) : null}
    </div>
  );
}
