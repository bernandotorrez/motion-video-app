import type { ReactNode } from 'react';
import { Button } from 'react-aria-components';
import { focusRing } from '../styles';

export interface ChangeChipProps {
  /** Ringkasan perubahan, mis. "Diterapkan: 1 perubahan pada Judul". */
  label: ReactNode;
  undoLabel: string;
  viewLabel: string;
  /** Teks pengganti setelah dibatalkan, mis. "Dibatalkan". */
  undoneLabel: string;
  undone?: boolean;
  onUndo: () => void;
  onView?: () => void;
}

const action = `cursor-pointer rounded-sm px-2 py-1 text-caption font-bold text-ui-accent-text underline ${focusRing} data-[disabled]:cursor-not-allowed data-[disabled]:no-underline data-[disabled]:text-ui-ink-2`;

/**
 * Chip perubahan AI di bawah balasan chat (docs/05 §6): ringkasan + "Batalkan" (satu klik = membatalkan tepat perubahan
 * itu) + "Lihat" (lompat ke adegan/elemen). Setelah dibatalkan status ditulis sebagai teks dan tombol Batalkan dimatikan.
 */
export function ChangeChip({ label, undoLabel, viewLabel, undoneLabel, undone = false, onUndo, onView }: ChangeChipProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-md border-2 border-ui-line-strong bg-ui-surface px-2 py-1">
      <span className={`text-caption font-semibold ${undone ? 'text-ui-ink-2 line-through' : 'text-ui-ink'}`}>{label}</span>
      {undone ? <span className="text-caption font-bold text-ui-ink-2">{undoneLabel}</span> : null}
      <Button className={action} isDisabled={undone} onPress={onUndo}>
        {undoLabel}
      </Button>
      {onView ? (
        <Button className={action} onPress={onView}>
          {viewLabel}
        </Button>
      ) : null}
    </div>
  );
}
