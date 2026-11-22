import { useMemo, type KeyboardEvent, type ReactNode } from 'react';
import { Collection, Tree, TreeItem, TreeItemContent, type Key } from 'react-aria-components';
import { focusRing } from '../styles';

export interface TreeNode {
  id: string;
  /** Teks untuk typeahead dan nama aksesibel baris. */
  textValue: string;
  children?: readonly TreeNode[];
}

export interface TreeListProps<T extends TreeNode> {
  /** Nama pohon untuk pembaca layar, mis. "Lapisan" (WAJIB). */
  'aria-label': string;
  items: readonly T[];
  selectedId?: string | undefined;
  onSelectionChange?: (id: string) => void;
  /** Semua simpul bercabang terbuka sejak awal (default true). */
  defaultExpandAll?: boolean;
  /** Tombol yang ditekan saat fokus di sebuah baris (F2, Alt+↑/↓, …). `preventDefault()` bila sudah ditangani. */
  onItemKeyDown?: (event: KeyboardEvent<HTMLElement>, id: string) => void;
  /** Isi baris. Boleh memuat tombol sendiri (mis. sembunyikan/kunci); tombol tidak ikut memilih baris. */
  renderItem: (item: T) => ReactNode;
}

const collectBranches = (nodes: readonly TreeNode[], out: Key[] = []): Key[] => {
  for (const n of nodes) {
    if (n.children && n.children.length > 0) {
      out.push(n.id);
      collectBranches(n.children, out);
    }
  }
  return out;
};

/**
 * Pohon dengan satu pilihan (RAC `Tree`): ↑/↓ pindah baris, →/← buka/tutup cabang, Home/End. Dipakai Daftar Lapisan
 * (docs/05 §6): urutan item = urutan tampil, isi baris ditentukan pemanggil.
 */
export function TreeList<T extends TreeNode>({ 'aria-label': label, items, selectedId, onSelectionChange, defaultExpandAll = true, onItemKeyDown, renderItem }: TreeListProps<T>) {
  const selectedKeys = useMemo(() => (selectedId ? new Set<Key>([selectedId]) : new Set<Key>()), [selectedId]);
  const initiallyExpanded = useMemo(() => (defaultExpandAll ? collectBranches(items) : []), [defaultExpandAll, items]);

  const onKeyDownCapture = (e: KeyboardEvent<HTMLElement>) => {
    const row = (e.target as HTMLElement).closest<HTMLElement>('[role="row"]');
    const id = row?.getAttribute('data-key');
    if (id && e.target === row) onItemKeyDown?.(e, id);
  };

  const renderNode = (item: T): ReactNode => (
    <TreeItem
      id={item.id}
      textValue={item.textValue}
      className={`flex cursor-pointer flex-col rounded-sm outline-none data-[selected]:bg-ui-overlay data-[hovered]:bg-ui-overlay ${focusRing}`}
    >
      <TreeItemContent>{() => renderItem(item)}</TreeItemContent>
      {item.children && item.children.length > 0 ? <Collection items={item.children as readonly T[]}>{renderNode}</Collection> : null}
    </TreeItem>
  );

  return (
    <div onKeyDownCapture={onKeyDownCapture} className="size-full min-h-0 overflow-auto">
      <Tree
        aria-label={label}
        items={items}
        selectionMode="single"
        disallowEmptySelection={false}
        selectedKeys={selectedKeys}
        defaultExpandedKeys={initiallyExpanded}
        onSelectionChange={(keys) => {
          const first = keys === 'all' ? undefined : [...keys][0];
          if (first !== undefined) onSelectionChange?.(String(first));
        }}
        className="flex flex-col gap-0.5 p-1 outline-none"
      >
        {renderNode}
      </Tree>
    </div>
  );
}
