import type { ReactNode } from 'react';
import { Dialog, DialogTrigger, Popover as RACPopover, type PopoverProps as RACPopoverProps } from 'react-aria-components';

export interface PopoverProps extends Pick<RACPopoverProps, 'placement' | 'offset'> {
  /** Pemicu (komponen yang bisa fokus). */
  trigger: ReactNode;
  /** Nama aksesibel isi popover (WAJIB). */
  'aria-label': string;
  children: ReactNode;
}

/** Popover berisi konten bebas (panel kecil): Esc/klik luar menutup, fokus kembali ke pemicu. */
export function Popover({ trigger, children, placement = 'bottom start', offset = 8, 'aria-label': label }: PopoverProps) {
  return (
    <DialogTrigger>
      {trigger}
      <RACPopover placement={placement} offset={offset} className="min-w-48 rounded-md border-2 border-ui-line-strong bg-ui-raised text-ui-ink shadow-[0_4px_0_var(--color-shadow-hard)]">
        <Dialog aria-label={label} className="flex flex-col gap-3 p-4 outline-none">
          {children}
        </Dialog>
      </RACPopover>
    </DialogTrigger>
  );
}
