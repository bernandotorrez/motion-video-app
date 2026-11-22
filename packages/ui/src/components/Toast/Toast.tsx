import { useSyncExternalStore } from 'react';
import { Button } from '../Button/Button';
import { IconButton } from '../IconButton/IconButton';
import { toastQueue, type ToastItem, type ToastQueue } from './queue';

const KIND_STYLE: Record<ToastItem['kind'], string> = {
  info: 'border-ui-line-strong',
  success: 'border-ui-success',
  error: 'border-ui-danger',
};

const Cross = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M4 4l8 8M12 4l-8 8" />
  </svg>
);
const KindIcon = ({ kind }: { kind: ToastItem['kind'] }) => (
  <svg aria-hidden="true" viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 fill-none stroke-current" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {kind === 'success' ? <path d="M3 8.5 6.5 12 13 4.5" /> : kind === 'error' ? <path d="M8 3v6M8 12.5v.5" /> : <path d="M8 7v5M8 3.5v.5" />}
  </svg>
);

export interface ToastRegionProps {
  /** Antrean; bawaan antrean bersama aplikasi. */
  queue?: ToastQueue;
  /** Nama wilayah notifikasi (WAJIB, lewat i18n). */
  'aria-label': string;
  /** Nama tombol tutup (WAJIB, lewat i18n). */
  closeLabel: string;
}

export function ToastCard({ toast, queue, closeLabel }: { toast: ToastItem; queue: ToastQueue; closeLabel: string }) {
  return (
    // Hover dan fokus menjeda hitung mundur; Esc menutup toast yang sedang difokus. Handler hanya menangkap event dari
    // anak yang bisa fokus (tombol aksi/tutup), jadi `div` ini sendiri bukan kontrol.
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <div
      className={`pointer-events-auto flex items-start gap-3 rounded-md border-2 bg-ui-raised p-3 text-ui-ink shadow-[0_3px_0_var(--color-shadow-hard)] ${KIND_STYLE[toast.kind]}`}
      onPointerEnter={() => queue.pause(toast.id)}
      onPointerLeave={() => queue.resume(toast.id)}
      onFocus={() => queue.pause(toast.id)}
      onBlur={() => queue.resume(toast.id)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') queue.close(toast.id);
      }}
      data-kind={toast.kind}
    >
      <KindIcon kind={toast.kind} />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-label font-bold">{toast.title}</p>
        {toast.description ? <p className="text-caption text-ui-ink-2">{toast.description}</p> : null}
        {toast.action ? (
          <div className="mt-1">
            <Button
              size="sm"
              variant="secondary"
              onPress={() => {
                toast.action?.onPress();
                queue.close(toast.id, 'action');
              }}
            >
              {toast.action.label}
            </Button>
          </div>
        ) : null}
      </div>
      <IconButton aria-label={closeLabel} icon={<Cross />} noTooltip onPress={() => queue.close(toast.id)} />
    </div>
  );
}

/**
 * Wilayah notifikasi (letakkan SEKALI di app shell). Dua live region yang selalu terpasang agar penyisipan toast
 * diumumkan: `role="status"` (sopan) untuk info/sukses dan `role="alert"` (langsung) untuk galat.
 */
export function ToastRegion({ queue = toastQueue, 'aria-label': label, closeLabel }: ToastRegionProps) {
  const toasts = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
  const polite = toasts.filter((t) => t.kind !== 'error');
  const urgent = toasts.filter((t) => t.kind === 'error');
  return (
    <section aria-label={label} className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-3">
      <div role="status" aria-live="polite" aria-atomic="false" className="flex flex-col gap-3">
        {polite.map((t) => (
          <ToastCard key={t.id} toast={t} queue={queue} closeLabel={closeLabel} />
        ))}
      </div>
      <div role="alert" aria-atomic="false" className="flex flex-col gap-3">
        {urgent.map((t) => (
          <ToastCard key={t.id} toast={t} queue={queue} closeLabel={closeLabel} />
        ))}
      </div>
    </section>
  );
}
