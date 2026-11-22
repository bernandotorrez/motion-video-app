import type { ReactNode } from 'react';
import { Dialog as RACDialog, DialogTrigger, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { Button, type ButtonVariant } from '../Button/Button';
import { tv } from '../styles';

const modal = tv({
  base: 'w-full rounded-lg border-2 border-ui-line-strong bg-ui-surface text-ui-ink shadow-[0_6px_0_var(--color-shadow-hard)] outline-none',
  variants: { size: { sm: 'max-w-[400px]', md: 'max-w-[560px]', lg: 'max-w-[800px]' } },
  defaultVariants: { size: 'md' },
});

// Scrim dari token kanvas (palet bawaan Tailwind dimatikan, jadi `bg-black/60` tidak ada).
const overlay = 'fixed inset-0 z-50 flex items-center justify-center bg-[color-mix(in_srgb,var(--color-bg-canvas)_78%,transparent)] p-4';

export interface DialogProps {
  /** Pemicu (komponen yang bisa fokus); fokus kembali ke sini saat dialog tertutup. Tanpa pemicu: pakai `isOpen`. */
  trigger?: ReactNode;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Judul terlihat, juga nama aksesibel dialog. */
  title: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Boleh ditutup dengan klik di luar. Bawaan `true`; dialog yang memuat pekerjaan belum tersimpan sebaiknya `false`. */
  isDismissable?: boolean;
  /** Isi; fungsi menerima `close` agar tombol di dalam bisa menutup dialog. */
  children: ReactNode | ((close: () => void) => ReactNode);
}

/** Dialog modal: fokus terkunci di dalam, Esc menutup, fokus kembali ke pemicu (bawaan RAC). */
export function Dialog({ trigger, isOpen, defaultOpen, onOpenChange, title, size, isDismissable = true, children }: DialogProps) {
  return (
    <DialogTrigger {...(isOpen !== undefined ? { isOpen } : {})} {...(defaultOpen !== undefined ? { defaultOpen } : {})} {...(onOpenChange ? { onOpenChange } : {})}>
      {trigger}
      <ModalOverlay isDismissable={isDismissable} className={overlay}>
        <Modal className={modal({ size })}>
          <RACDialog className="flex flex-col gap-4 p-6 outline-none">
            {({ close }) => (
              <>
                <Heading slot="title" className="font-display text-h2 text-ui-ink">
                  {title}
                </Heading>
                {typeof children === 'function' ? children(close) : children}
              </>
            )}
          </RACDialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}

export interface AlertDialogProps {
  trigger?: ReactNode;
  isOpen?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  title: ReactNode;
  /** Penjelasan konsekuensi (apa yang terjadi, bisa dibatalkan atau tidak). */
  children: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  /** `danger` untuk tindakan merusak: fokus awal di Batal agar Enter tidak menghapus tanpa sengaja. */
  variant?: Extract<ButtonVariant, 'primary' | 'danger'>;
  onConfirm: () => void;
}

/** Dialog konfirmasi (`role="alertdialog"`): tidak bisa ditutup dengan klik di luar. */
export function AlertDialog({ trigger, isOpen, defaultOpen, onOpenChange, title, children, confirmLabel, cancelLabel, variant = 'primary', onConfirm }: AlertDialogProps) {
  return (
    <DialogTrigger {...(isOpen !== undefined ? { isOpen } : {})} {...(defaultOpen !== undefined ? { defaultOpen } : {})} {...(onOpenChange ? { onOpenChange } : {})}>
      {trigger}
      <ModalOverlay isDismissable={false} isKeyboardDismissDisabled={false} className={overlay}>
        <Modal className={modal({ size: 'sm' })}>
          <RACDialog role="alertdialog" className="flex flex-col gap-4 p-6 outline-none">
            {({ close }) => (
              <>
                <Heading slot="title" className="font-display text-h2 text-ui-ink">
                  {title}
                </Heading>
                <div className="text-body text-ui-ink-2">{children}</div>
                <div className="flex justify-end gap-3">
                  {/* Fokus awal sengaja diatur (pola WAI-ARIA alertdialog): tombol paling aman untuk tindakan merusak. */}
                  {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
                  <Button variant="secondary" autoFocus={variant === 'danger'} onPress={close}>
                    {cancelLabel}
                  </Button>
                  <Button
                    variant={variant}
                    // eslint-disable-next-line jsx-a11y/no-autofocus
                    autoFocus={variant !== 'danger'}
                    onPress={() => {
                      onConfirm();
                      close();
                    }}
                  >
                    {confirmLabel}
                  </Button>
                </div>
              </>
            )}
          </RACDialog>
        </Modal>
      </ModalOverlay>
    </DialogTrigger>
  );
}
