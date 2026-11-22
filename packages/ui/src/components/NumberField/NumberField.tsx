import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { Button, FieldError, Group, Input, Label, NumberField as RACNumberField, Text, type NumberFieldProps as RACNumberFieldProps } from 'react-aria-components';
import { focusRing } from '../styles';

export interface NumberFieldProps extends Omit<RACNumberFieldProps, 'className' | 'style' | 'children' | 'value' | 'defaultValue' | 'onChange'> {
  /** Label terlihat; satuan sebaiknya ikut di label atau `suffix` ("Durasi (dtk)"). */
  label: ReactNode;
  description?: ReactNode;
  errorMessage?: ReactNode;
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** Satuan yang tampil di kotak (dekoratif; sebut juga di label agar terbaca pembaca layar). */
  suffix?: string;
  /** Kelipatan `Shift+↑/↓` (docs/05: ±10). */
  shiftMultiplier?: number;
}

const clamp = (n: number, min?: number, max?: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));

const Chevron = ({ up }: { up?: boolean }) => (
  <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={up ? 'M2 7.5 6 3.5 10 7.5' : 'M2 4.5 6 8.5 10 4.5'} />
  </svg>
);

/**
 * Isian angka: ↑/↓ ±step, Shift+↑/↓ ±(step × 10), PageUp/PageDown ±langkah besar (bawaan RAC), tombol +/- tidak masuk
 * urutan Tab. Nilai selalu dijepit ke min/max.
 */
export function NumberField({ label, description, errorMessage, value, defaultValue, onChange, suffix, shiftMultiplier = 10, isInvalid, ...rest }: NumberFieldProps) {
  const [internal, setInternal] = useState<number>(defaultValue ?? Number.NaN);
  const current = value ?? internal;
  const step = rest.step ?? 1;
  const set = (n: number) => {
    setInternal(n);
    onChange?.(n);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    e.stopPropagation();
    const base = Number.isNaN(current) ? (rest.minValue ?? 0) : current;
    set(clamp(base + (e.key === 'ArrowUp' ? 1 : -1) * step * shiftMultiplier, rest.minValue, rest.maxValue));
  };
  return (
    <RACNumberField
      {...rest}
      value={current}
      onChange={set}
      isInvalid={isInvalid || errorMessage !== undefined}
      className="group flex flex-col gap-1"
    >
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      <Group className="flex h-10 items-stretch overflow-hidden rounded-md border-2 border-ui-line-strong bg-ui-surface data-[focus-within]:border-ui-focus data-[invalid]:border-ui-danger data-[disabled]:opacity-50">
        <Input onKeyDown={onKeyDown} className="min-w-0 flex-1 bg-transparent px-3 text-body text-ui-ink outline-none" />
        {suffix ? (
          <span aria-hidden="true" className="flex items-center px-1 text-caption text-ui-ink-2">
            {suffix}
          </span>
        ) : null}
        <div className="flex w-8 flex-col border-l-2 border-ui-line-strong">
          <Button slot="increment" className={`flex flex-1 items-center justify-center text-ui-ink data-[hovered]:bg-ui-overlay ${focusRing}`}>
            <Chevron up />
          </Button>
          <Button slot="decrement" className={`flex flex-1 items-center justify-center border-t border-ui-line text-ui-ink data-[hovered]:bg-ui-overlay ${focusRing}`}>
            <Chevron />
          </Button>
        </div>
      </Group>
      {description ? (
        <Text slot="description" className="text-caption text-ui-ink-2">
          {description}
        </Text>
      ) : null}
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
    </RACNumberField>
  );
}
