import { useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { GridList, GridListItem, type Key } from 'react-aria-components';
import { focusRing } from '../styles';

export interface StripItem {
  id: string;
  /** Teks untuk typeahead dan nama aksesibel cadangan. */
  textValue: string;
  /** Lebar kartu (px). */
  width: number;
}

export interface StripListProps<T extends StripItem> {
  /** Nama daftar untuk pembaca layar, mis. "Adegan" (WAJIB). */
  'aria-label': string;
  items: readonly T[];
  selectedId?: string | undefined;
  onSelectionChange?: (id: string) => void;
  /** Enter / klik ganda pada kartu. */
  onAction?: (id: string) => void;
  /**
   * Tombol yang ditekan saat fokus berada di sebuah kartu (Delete, Alt+←/→, `[`/`]`, …). Panggil `preventDefault()` bila
   * tombol sudah ditangani agar navigasi bawaan tidak ikut berjalan.
   */
  onItemKeyDown?: (event: KeyboardEvent<HTMLElement>, id: string) => void;
  renderItem: (item: T) => ReactNode;
}

/**
 * Deretan kartu horizontal (RAC `GridList`): ←/→ memindah fokus, Enter membuka, satu pilihan. Dipakai Timeline adegan
 * (docs/05 §7.1); lebar tiap kartu ditentukan pemanggil (mis. sebanding dengan durasi).
 */
export function StripList<T extends StripItem>({ 'aria-label': label, items, selectedId, onSelectionChange, onAction, onItemKeyDown, renderItem }: StripListProps<T>) {
  const selectedKeys = useMemo(() => (selectedId ? new Set<Key>([selectedId]) : new Set<Key>()), [selectedId]);
  // Tombol yang naik dari kartu: pembungkus menangkapnya (GridList tidak menerima handler tombol langsung).
  const onKeyDownCapture = (e: KeyboardEvent<HTMLElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[role="row"]');
    const id = row?.getAttribute('data-key');
    if (!row || !id || e.target !== row) return;
    onItemKeyDown?.(e, id);
    if (e.defaultPrevented) return;
    // react-aria memetakan panah hanya untuk daftar vertikal; fokus antar kartu horizontal diurus di sini (←/→/Home/End).
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const rows = [...(row.parentElement?.querySelectorAll<HTMLElement>(':scope > [role="row"]') ?? [])];
    const at = rows.indexOf(row);
    const target = e.key === 'ArrowRight' ? rows[at + 1] : e.key === 'ArrowLeft' ? rows[at - 1] : e.key === 'Home' ? rows[0] : e.key === 'End' ? rows[rows.length - 1] : undefined;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      e.stopPropagation();
      target?.focus();
    }
  };
  return (
    <div onKeyDownCapture={onKeyDownCapture} className="size-full min-h-0">
    <GridList
      aria-label={label}
      items={items}
      layout="stack"
      orientation="horizontal"
      selectionMode="single"
      disallowEmptySelection={false}
      selectedKeys={selectedKeys}
      onSelectionChange={(keys) => {
        const first = keys === 'all' ? undefined : [...keys][0];
        if (first !== undefined) onSelectionChange?.(String(first));
      }}
      {...(onAction ? { onAction: (key: Key) => onAction(String(key)) } : {})}
      className="flex h-full min-h-0 items-stretch gap-1 overflow-x-auto overflow-y-hidden p-1 outline-none"
    >
      {(item) => (
        <GridListItem
          id={item.id}
          textValue={item.textValue}
          style={{ width: item.width }}
          className={`relative flex shrink-0 cursor-pointer flex-col overflow-hidden rounded-md border-2 border-ui-line-strong bg-ui-raised outline-none data-[selected]:border-ui-accent data-[hovered]:bg-ui-overlay ${focusRing}`}
        >
          {renderItem(item)}
        </GridListItem>
      )}
    </GridList>
    </div>
  );
}
