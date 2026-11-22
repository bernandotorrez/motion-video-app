import type { ReactNode } from 'react';
import type * as React from 'react';
import { Menu as RACMenu, MenuItem, MenuTrigger, Popover, Separator, type Key } from 'react-aria-components';
import { Kbd } from '../Kbd/Kbd';
import { tv } from '../styles';

export interface MenuEntry {
  id: string;
  label: string;
  /** Pintasan yang ditampilkan (`Mod+D`); hanya tampilan, penanganan tombolnya ada di pemanggil. */
  shortcut?: string;
  /** Tindakan merusak: warna bahaya. */
  isDanger?: boolean;
  isDisabled?: boolean;
  /** Garis pemisah SEBELUM item ini. */
  separatorBefore?: boolean;
}

export interface MenuProps {
  /** Pemicu: komponen yang bisa fokus (Button/IconButton). Enter/Spasi/↓ membuka menu. */
  trigger: ReactNode;
  /** Nama aksesibel daftar menu (WAJIB). */
  'aria-label': string;
  items: readonly MenuEntry[];
  onAction: (id: string) => void;
}

/** `Mod+Shift+Z` → `Control+Shift+Z` (nilai `aria-keyshortcuts`: Control/Meta/Alt/Shift; `Mod` dipetakan ke Control). */
export const ariaShortcut = (shortcut: string): string => shortcut.split('+').map((k) => (k === 'Mod' ? 'Control' : k === 'Cmd' ? 'Meta' : k === 'Esc' ? 'Escape' : k)).join('+');

const item = tv({
  base: 'flex cursor-pointer items-center justify-between gap-6 rounded-sm px-3 py-2 text-body outline-none data-[focused]:bg-ui-overlay data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
  variants: { danger: { true: 'text-ui-danger', false: 'text-ui-ink' } },
  defaultVariants: { danger: false },
});

/** Menu aksi: ↑/↓ memindah, huruf pertama (typeahead), Enter/Spasi memilih, Esc menutup dan mengembalikan fokus ke pemicu. */
export function Menu({ trigger, items, onAction, 'aria-label': label }: MenuProps) {
  return (
    <MenuTrigger>
      {trigger}
      <Popover placement="bottom start" offset={6} className="min-w-52 rounded-md border-2 border-ui-line-strong bg-ui-raised p-1 shadow-[0_4px_0_var(--color-shadow-hard)]">
        <RACMenu aria-label={label} onAction={(k: Key) => onAction(String(k))} className="outline-none">
          {items.flatMap((it) => [
            ...(it.separatorBefore ? [<Separator key={`${it.id}-sep`} className="my-1 h-px bg-ui-line" />] : []),
            <MenuItem
              key={it.id}
              id={it.id}
              textValue={it.label}
              {...(it.isDisabled ? { isDisabled: true } : {})}
              // RAC tidak meneruskan `aria-keyshortcuts` ke DOM; dipasang lewat `render`.
              render={(props) => <div {...(props as React.HTMLAttributes<HTMLDivElement>)} {...(it.shortcut ? { 'aria-keyshortcuts': ariaShortcut(it.shortcut) } : {})} />}
              className={item({ danger: it.isDanger === true })}
            >
              <span>{it.label}</span>
              {/* Pintasan diumumkan lewat aria-keyshortcuts; tampilannya dekoratif (nama item tetap = label terlihat). */}
              {it.shortcut ? <Kbd keys={it.shortcut} decorative /> : null}
            </MenuItem>,
          ])}
        </RACMenu>
      </Popover>
    </MenuTrigger>
  );
}
