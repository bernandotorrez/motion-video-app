import type { ReactNode } from 'react';
import { FieldError, Label, Radio, RadioGroup as RACRadioGroup, Text, type RadioGroupProps as RACRadioGroupProps } from 'react-aria-components';

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  isDisabled?: boolean;
}

export interface RadioGroupProps extends Omit<RACRadioGroupProps, 'className' | 'style' | 'children'> {
  label: ReactNode;
  description?: ReactNode;
  errorMessage?: ReactNode;
  options: readonly RadioOption[];
}

/** Pilihan tunggal. Keyboard: ↑/↓ (atau ←/→) memindah sekaligus memilih; Tab masuk/keluar grup satu kali. */
export function RadioGroup({ label, description, errorMessage, options, isInvalid, ...rest }: RadioGroupProps) {
  return (
    <RACRadioGroup {...rest} isInvalid={isInvalid || errorMessage !== undefined} className="flex flex-col gap-2">
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      {description ? (
        <Text slot="description" className="text-caption text-ui-ink-2">
          {description}
        </Text>
      ) : null}
      <div className="flex flex-col gap-2 group-data-[orientation=horizontal]:flex-row">
        {options.map((o) => (
          <Radio
            key={o.value}
            value={o.value}
            {...(o.isDisabled ? { isDisabled: true } : {})}
            className="group flex cursor-pointer items-start gap-3 text-body text-ui-ink data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
          >
            <span
              aria-hidden="true"
              className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-ui-line-strong bg-ui-surface group-data-[focus-visible]:ring-2 group-data-[focus-visible]:ring-ui-focus group-data-[focus-visible]:ring-offset-2 group-data-[focus-visible]:ring-offset-ui-surface group-data-[selected]:border-ui-accent"
            >
              <span className="size-2.5 scale-0 rounded-full bg-ui-accent transition-transform group-data-[selected]:scale-100" />
            </span>
            <span className="flex flex-col">
              <span>{o.label}</span>
              {o.description ? <span className="text-caption text-ui-ink-2">{o.description}</span> : null}
            </span>
          </Radio>
        ))}
      </div>
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
    </RACRadioGroup>
  );
}
