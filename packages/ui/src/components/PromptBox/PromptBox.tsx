import { useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { FieldError, Label, Text, TextArea, TextField } from 'react-aria-components';
import { fieldBox } from '../styles';

export interface PromptBoxProps {
  /** Label terlihat (WAJIB): placeholder bukan label. */
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  /** Dipanggil oleh Ctrl/Cmd+Enter (Enter biasa membuat baris baru). */
  onSubmit: () => void;
  placeholder?: string;
  /** Petunjuk di bawah kotak (mis. "Ctrl+Enter untuk membuat"). */
  hint?: ReactNode;
  errorMessage?: ReactNode;
  maxLength?: number;
  /** Teks penghitung, mis. `(n, max) => `${n} dari ${max} karakter``. Tampil dan jadi bagian deskripsi (tidak diumumkan tiap ketikan). */
  counterLabel?: (count: number, max: number) => string;
  /** Sedang mengirim: kotak tidak bisa diubah dan Ctrl+Enter diabaikan. */
  isSubmitting?: boolean;
  minRows?: number;
  maxRows?: number;
}

const LINE_PX = 24;

/**
 * Kotak prompt besar yang tumbuh mengikuti isi (3 baris → maks. `maxRows`, lalu menggulir). Ctrl/Cmd+Enter = kirim,
 * Enter = baris baru (brief panjang sering memuat paragraf).
 */
export function PromptBox({ label, value, onChange, onSubmit, placeholder, hint, errorMessage, maxLength = 4000, counterLabel, isSubmitting, minRows = 3, maxRows = 10 }: PromptBoxProps) {
  const ref = useRef<HTMLTextAreaElement>(null);

  // Auto-grow: ukur ulang tinggi isi setiap nilai berubah.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const max = maxRows * LINE_PX + 24;
    el.style.height = `${Math.min(max, Math.max(minRows * LINE_PX + 24, el.scrollHeight))}px`;
  }, [value, minRows, maxRows]);

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (!isSubmitting) onSubmit();
    }
  };

  return (
    <TextField value={value} onChange={onChange} isDisabled={isSubmitting} isInvalid={errorMessage !== undefined} maxLength={maxLength} className="flex w-full flex-col gap-2">
      <Label className="text-label font-semibold text-ui-ink">{label}</Label>
      <TextArea
        ref={ref}
        onKeyDown={onKeyDown}
        rows={minRows}
        {...(placeholder ? { placeholder } : {})}
        className={`${fieldBox} resize-none overflow-y-auto px-4 py-3 text-body-lg outline-none`}
      />
      <div className="flex items-start justify-between gap-4">
        {hint ? (
          <Text slot="description" className="text-caption text-ui-ink-2">
            {hint}
          </Text>
        ) : (
          <span />
        )}
        {counterLabel ? <span className="shrink-0 text-caption text-ui-ink-2">{counterLabel(value.length, maxLength)}</span> : null}
      </div>
      <FieldError className="text-caption font-semibold text-ui-danger">{errorMessage}</FieldError>
    </TextField>
  );
}
