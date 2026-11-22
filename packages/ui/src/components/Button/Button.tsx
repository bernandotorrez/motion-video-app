import { Button as RACButton, type ButtonProps as RACButtonProps } from 'react-aria-components';
import { focusRing, tv } from '../styles';

export const button = tv({
  base:
    'inline-flex items-center justify-center gap-2 font-semibold text-label select-none rounded-md ' +
    'border-2 border-ui-shadow-hard transition-[transform,box-shadow,background-color] duration-150 ' +
    `${focusRing} data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[pending]:cursor-progress`,
  variants: {
    variant: {
      primary:
        'bg-ui-accent text-ui-on-accent shadow-[0_4px_0_var(--color-shadow-hard)] data-[hovered]:bg-ui-accent-hover ' +
        'data-[pressed]:translate-y-[3px] data-[pressed]:shadow-[0_1px_0_var(--color-shadow-hard)]',
      secondary:
        'bg-ui-raised text-ui-ink border-ui-line-strong shadow-[0_3px_0_var(--color-shadow-hard)] data-[hovered]:bg-ui-overlay ' +
        'data-[pressed]:translate-y-[2px] data-[pressed]:shadow-[0_1px_0_var(--color-shadow-hard)]',
      tertiary: 'border-dashed border-ui-line-strong bg-transparent text-ui-ink data-[hovered]:bg-ui-overlay',
      ghost: 'border-transparent bg-transparent text-ui-ink data-[hovered]:bg-ui-overlay',
      danger:
        'bg-ui-danger text-ui-on-danger shadow-[0_4px_0_var(--color-shadow-hard)] ' +
        'data-[pressed]:translate-y-[3px] data-[pressed]:shadow-[0_1px_0_var(--color-shadow-hard)]',
    },
    size: { sm: 'h-8 px-3', md: 'h-10 px-4', lg: 'h-12 px-6 text-body-lg' },
  },
  defaultVariants: { variant: 'secondary', size: 'md' },
});

export type ButtonVariant = 'primary' | 'secondary' | 'tertiary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends Omit<RACButtonProps, 'className' | 'style'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Memuat: aksi ditahan (`aria-disabled`, fokus tetap), `aria-busy`; label tetap terbaca (pemanggil mengganti teksnya, mis. "Membuat…"). */
  isLoading?: boolean;
}

export function Spinner() {
  return <span aria-hidden="true" className="inline-block size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />;
}

export function Button({ variant, size, isLoading, children, ...rest }: ButtonProps) {
  return (
    <RACButton
      {...rest}
      // `isPending` menahan aksi tetapi menjaga fokus di tombol (tidak hilang saat ditekan); RAC tidak meneruskan
      // `aria-busy`, jadi dipasang lewat `render`.
      isPending={isLoading}
      render={(props) => <button {...props} aria-busy={isLoading || undefined} />}
      className={button({ variant, size })}
    >
      {(renderProps) => (
        <>
          {isLoading ? <Spinner /> : null}
          {typeof children === 'function' ? children(renderProps) : children}
        </>
      )}
    </RACButton>
  );
}
