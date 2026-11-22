import type { ReactNode } from 'react';
import {
  Button,
  ComboBox as RACComboBox,
  FieldError,
  Input,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select as RACSelect,
  SelectValue,
  Text,
  type ComboBoxProps as RACComboBoxProps,
  type Key,
  type SelectProps as RACSelectProps,
} from 'react-aria-components';
import { fieldBox, focusRing } from '../styles';

export interface Option {
  id: string;
  label: string;
  /** Teks pendukung di bawah label (mis. harga/kemampuan model). */
  description?: string;
  isDisabled?: boolean;
}

interface Shared {
  label: ReactNode;
  description?: ReactNode;
  errorMessage?: ReactNode;
  options: readonly Option[];
}

const popover = 'min-w-[var(--trigger-width)] overflow-auto rounded-md border-2 border-ui-line-strong bg-ui-raised p-1 shadow-[0_4px_0_var(--color-shadow-hard)]';
const item =
  'flex cursor-pointer flex-col rounded-sm px-3 py-2 text-body text-ui-ink outline-none data-[focused]:bg-ui-overlay data-[selected]:font-bold data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50';

function Options({ options }: { options: readonly Option[] }) {
  return (
    <ListBox items={options} className="outline-none">
      {(o) => (
        <ListBoxItem id={o.id} textValue={o.label} {...(o.isDisabled ? { isDisabled: true } : {})} className={item}>
          {/* Nama aksesibel = seluruh isi (label + deskripsi) agar cocok dengan teks yang terlihat (WCAG 2.5.3). */}
          <span>{o.label}</span>
          {o.description ? (
            <span data-option-description="" className="text-caption font-medium text-ui-ink-2">
              {o.description}
            </span>
          ) : null}
        </ListBoxItem>
      )}
    </ListBox>
  );
}

const chevron = (
  <svg aria-hidden="true" viewBox="0 0 12 12" className="size-3 shrink-0 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M2 4.5 6 8.5 10 4.5" />
  </svg>
);

export interface SelectProps extends Shared, Omit<RACSelectProps<Option>, 'className' | 'style' | 'children' | 'items' | 'onSelectionChange' | 'selectedKey' | 'defaultSelectedKey' | 'placeholder'> {
  /** WAJIB: tanpa ini RAC memakai teks Inggris bawaan ("Select an item"). Teks lewat i18n oleh pemanggil. */
  placeholder: string;
  selectedKey?: string | null;
  defaultSelectedKey?: string;
  onSelectionChange?: (id: string | null) => void;
}

/** Pemilih satu nilai dari daftar (model AI, suara, font). Keyboard: ↑/↓, Enter/Spasi, huruf pertama (typeahead), Esc. */
export function Select({ label, description, errorMessage, options, selectedKey, onSelectionChange, isInvalid, placeholder, ...rest }: SelectProps) {
  return (
    <RACSelect
      {...rest}
      placeholder={placeholder}
      {...(selectedKey !== undefined ? { selectedKey } : {})}
      {...(onSelectionChange ? { onSelectionChange: (k: Key | null) => onSelectionChange(k === null ? null : String(k)) } : {})}
      isInvalid={isInvalid || errorMessage !== undefined}
      className="flex flex-col gap-1"
    >
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      <Button className={`${fieldBox} ${focusRing} flex min-h-10 items-center justify-between gap-2 px-3 py-2 text-left text-body`}>
        {/* Nilai terpilih hanya menampilkan label; deskripsi opsi disembunyikan di sini saja. */}
        <SelectValue className="truncate data-[placeholder]:text-ui-ink-muted [&_[data-option-description]]:hidden" />
        {chevron}
      </Button>
      {description ? (
        <Text slot="description" className="text-caption text-ui-ink-2">
          {description}
        </Text>
      ) : null}
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
      <Popover className={popover}>
        <Options options={options} />
      </Popover>
    </RACSelect>
  );
}

export interface ComboBoxProps extends Shared, Omit<RACComboBoxProps<Option>, 'className' | 'style' | 'children' | 'items' | 'defaultItems' | 'onSelectionChange' | 'selectedKey' | 'defaultSelectedKey'> {
  placeholder?: string;
  selectedKey?: string | null;
  defaultSelectedKey?: string;
  onSelectionChange?: (id: string | null) => void;
}

/** Seperti Select tetapi bisa diketik untuk menyaring (daftar panjang: font, suara). */
export function ComboBox({ label, description, errorMessage, options, placeholder, selectedKey, onSelectionChange, isInvalid, ...rest }: ComboBoxProps) {
  return (
    <RACComboBox
      {...rest}
      defaultItems={options}
      {...(selectedKey !== undefined ? { selectedKey } : {})}
      {...(onSelectionChange ? { onSelectionChange: (k: Key | null) => onSelectionChange(k === null ? null : String(k)) } : {})}
      isInvalid={isInvalid || errorMessage !== undefined}
      className="flex flex-col gap-1"
    >
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      <div className="relative">
        <Input className={`${fieldBox} min-h-10 px-3 py-2 pr-10 text-body outline-none`} {...(placeholder ? { placeholder } : {})} />
        <Button className={`absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-md text-ui-ink ${focusRing}`}>{chevron}</Button>
      </div>
      {description ? (
        <Text slot="description" className="text-caption text-ui-ink-2">
          {description}
        </Text>
      ) : null}
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
      <Popover className={popover}>
        <Options options={options} />
      </Popover>
    </RACComboBox>
  );
}
