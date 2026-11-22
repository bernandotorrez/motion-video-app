import type { ReactNode } from 'react';
import {
  FieldError,
  Input,
  Label,
  Text,
  TextArea as RACTextArea,
  TextField as RACTextField,
  type TextFieldProps as RACTextFieldProps,
} from 'react-aria-components';
import { fieldBox, tv } from '../styles';

const input = tv({
  base: `${fieldBox} outline-none`,
  variants: { size: { md: 'min-h-10 px-3 py-2 text-body', lg: 'min-h-12 px-4 py-3 text-body-lg' } },
  defaultVariants: { size: 'md' },
});

export interface FieldProps extends Omit<RACTextFieldProps, 'className' | 'style' | 'children'> {
  /** Label terlihat (WAJIB: placeholder bukan label). */
  label: ReactNode;
  description?: ReactNode;
  /** Pesan galat; bila diisi, kolom otomatis `invalid` dan pesan dihubungkan lewat `aria-describedby`. */
  errorMessage?: ReactNode;
  placeholder?: string;
  size?: 'md' | 'lg';
}

function Wrapper({ label, description, errorMessage, size, children, isInvalid, ...rest }: FieldProps & { children: ReactNode }) {
  return (
    <RACTextField {...rest} isInvalid={isInvalid || errorMessage !== undefined} className="group flex flex-col gap-1" data-size={size}>
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      {children}
      {description ? (
        <Text slot="description" className="text-caption text-ui-ink-2">
          {description}
        </Text>
      ) : null}
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
    </RACTextField>
  );
}

export function TextField({ size = 'md', placeholder, ...props }: FieldProps) {
  return (
    <Wrapper size={size} {...props}>
      <Input className={input({ size })} {...(placeholder ? { placeholder } : {})} />
    </Wrapper>
  );
}

export interface TextAreaProps extends FieldProps {
  rows?: number;
}

export function TextArea({ size = 'md', placeholder, rows = 4, ...props }: TextAreaProps) {
  return (
    <Wrapper size={size} {...props}>
      <RACTextArea rows={rows} className={`${input({ size })} resize-y`} {...(placeholder ? { placeholder } : {})} />
    </Wrapper>
  );
}
