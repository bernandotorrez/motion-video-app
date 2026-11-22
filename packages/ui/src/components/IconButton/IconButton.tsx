import type { ReactNode } from 'react';
import { Button as RACButton, ToggleButton as RACToggleButton, type ButtonProps as RACButtonProps } from 'react-aria-components';
import { button } from '../Button/Button';
import { Kbd } from '../Kbd/Kbd';
import { Tooltip } from '../Tooltip/Tooltip';

interface Common extends Pick<RACButtonProps, 'isDisabled' | 'onPress' | 'autoFocus' | 'id' | 'excludeFromTabOrder' | 'onFocus' | 'onBlur' | 'aria-describedby'> {
  /** Nama aksesibel: WAJIB (tombol hanya berisi ikon). Juga menjadi isi tooltip. */
  'aria-label': string;
  /** Ikon (SVG dekoratif; `aria-hidden` diurus komponen). */
  icon: ReactNode;
  variant?: 'ghost' | 'secondary';
  /** Shortcut yang ditampilkan di tooltip, mis. `Mod+Z`. */
  shortcut?: string;
  /** Matikan tooltip (mis. di dalam menu yang sudah punya label). */
  noTooltip?: boolean;
}

export type IconButtonProps =
  | (Common & { isSelected?: undefined; defaultSelected?: undefined; onChange?: undefined })
  /** Mode toggle: `aria-pressed` + keadaan terpilih terlihat. */
  | (Common & { isSelected?: boolean; defaultSelected?: boolean; onChange?: (selected: boolean) => void });

const isToggle = (p: IconButtonProps): boolean => p.isSelected !== undefined || p.defaultSelected !== undefined || p.onChange !== undefined;

/** Tombol ikon 32 px, `aria-label` wajib, tooltip label + shortcut (muncul saat hover dan fokus). */
export function IconButton(props: IconButtonProps) {
  const { icon, variant = 'ghost', shortcut, noTooltip, ['aria-label']: label, isSelected, defaultSelected, onChange, ...rest } = props;
  const cls = ({ isSelected: selected }: { isSelected?: boolean }) =>
    `${button({ variant, size: 'sm' })} size-8 !px-0 ${selected ? '!bg-ui-accent !text-ui-on-accent' : ''}`;
  const inner = <span aria-hidden="true" className="inline-flex size-4 items-center justify-center">{icon}</span>;
  const control = isToggle(props) ? (
    <RACToggleButton
      {...rest}
      aria-label={label}
      {...(isSelected !== undefined ? { isSelected } : {})}
      {...(defaultSelected !== undefined ? { defaultSelected } : {})}
      {...(onChange ? { onChange } : {})}
      className={cls}
    >
      {inner}
    </RACToggleButton>
  ) : (
    <RACButton {...rest} aria-label={label} className={cls({})}>
      {inner}
    </RACButton>
  );
  if (noTooltip) return control;
  return (
    <Tooltip
      content={
        <>
          {label}
          {shortcut ? <Kbd keys={shortcut} /> : null}
        </>
      }
    >
      {control}
    </Tooltip>
  );
}
