import type { ReactNode } from 'react';
import { Button as RACButton, ToggleButton as RACToggleButton } from 'react-aria-components';
import { focusRing, tv } from '../styles';

const card = tv({
  base: `block w-full rounded-lg border-2 text-left ${focusRing}`,
  variants: {
    variant: {
      sticker: 'border-ui-shadow-hard bg-ui-raised text-ui-ink shadow-[0_4px_0_var(--color-shadow-hard)]',
      cream: 'border-ui-shadow-hard bg-ui-cream text-ui-ink-on-cream shadow-[0_4px_0_var(--color-shadow-hard)]',
      featured: 'border-ui-accent bg-ui-raised text-ui-ink shadow-[0_4px_0_var(--color-accent)]',
    },
    interactive: {
      true: 'cursor-pointer transition-transform duration-150 data-[hovered]:-translate-y-0.5 data-[pressed]:translate-y-[2px] data-[pressed]:shadow-[0_1px_0_var(--color-shadow-hard)] data-[selected]:ring-2 data-[selected]:ring-ui-accent',
      false: '',
    },
  },
  defaultVariants: { variant: 'sticker', interactive: false },
});

export interface CardProps {
  variant?: 'sticker' | 'cream' | 'featured';
  /** Kartu menjadi SATU target tekan (aksi sekunder ditaruh di menu, bukan di dalam kartu). */
  onPress?: () => void;
  /** Kartu pilihan (`aria-pressed`): untuk template/tema yang dipilih. */
  isSelected?: boolean;
  onSelectedChange?: (selected: boolean) => void;
  /** Nama aksesibel bila isi kartu tidak cukup menjelaskan. */
  'aria-label'?: string;
  children: ReactNode;
}

/** Kartu. Statis (`div`) bila tidak ada `onPress`/`isSelected`; selain itu satu tombol utuh. */
export function Card({ variant, onPress, isSelected, onSelectedChange, 'aria-label': label, children }: CardProps) {
  const content = <span className="flex flex-col gap-2 p-4">{children}</span>;
  if (isSelected !== undefined || onSelectedChange) {
    return (
      <RACToggleButton {...(isSelected !== undefined ? { isSelected } : {})} {...(onSelectedChange ? { onChange: onSelectedChange } : {})} {...(label ? { 'aria-label': label } : {})} className={card({ variant, interactive: true })}>
        {content}
      </RACToggleButton>
    );
  }
  if (onPress) {
    return (
      <RACButton onPress={onPress} {...(label ? { 'aria-label': label } : {})} className={card({ variant, interactive: true })}>
        {content}
      </RACButton>
    );
  }
  return <div {...(label ? { role: 'group', 'aria-label': label } : {})} className={card({ variant, interactive: false })}>{content}</div>;
}
