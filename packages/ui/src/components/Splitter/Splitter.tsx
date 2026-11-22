import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { focusRing } from '../styles';

export interface SplitViewProps {
  /** Nama pemisah untuk pembaca layar, mis. "Lebar panel properti" (WAJIB). */
  'aria-label': string;
  /** `horizontal` = dua panel berdampingan (pemisah vertikal); `vertical` = atas-bawah. */
  direction?: 'horizontal' | 'vertical';
  primary: ReactNode;
  secondary: ReactNode;
  /** Ukuran panel utama dalam persen (terkendali). */
  size?: number;
  defaultSize?: number;
  onSizeChange?: (size: number) => void;
  min?: number;
  max?: number;
  /** Langkah panah (persen) dan langkah besar dengan Shift. */
  step?: number;
  largeStep?: number;
  /** Panel menjadi kontainer flex: anak langsung (`flex-1`) mengisi seluruh panel, termasuk tingginya. Default mati agar isi blok biasa tidak berubah. */
  fill?: boolean;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Dua panel dengan pemisah yang bisa digeser dan dioperasikan keyboard (`role="separator"` fokusable):
 * ←/→ (atau ↑/↓ bila atas-bawah) ± langkah, Shift ± langkah besar, Home/End ke batas. Alternatif tanpa seret (WCAG 2.5.7).
 */
export function SplitView({ 'aria-label': label, direction = 'horizontal', primary, secondary, size, defaultSize = 50, onSizeChange, min = 15, max = 85, step = 2, largeStep = 10, fill = false }: SplitViewProps) {
  const id = useId();
  const container = useRef<HTMLDivElement>(null);
  const [internal, setInternal] = useState(defaultSize);
  const value = clamp(size ?? internal, min, max);
  const set = (n: number) => {
    const next = clamp(n, min, max);
    setInternal(next);
    onSizeChange?.(next);
  };
  const horizontal = direction === 'horizontal';
  const paneFill = fill ? (horizontal ? 'flex' : 'flex flex-col') : '';

  const onKeyDown = (e: KeyboardEvent) => {
    const inc = horizontal ? 'ArrowRight' : 'ArrowDown';
    const dec = horizontal ? 'ArrowLeft' : 'ArrowUp';
    const delta = e.shiftKey ? largeStep : step;
    if (e.key === inc) set(value + delta);
    else if (e.key === dec) set(value - delta);
    else if (e.key === 'Home') set(min);
    else if (e.key === 'End') set(max);
    else return;
    e.preventDefault();
  };
  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const rect = container.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    set(horizontal ? ((e.clientX - rect.left) / rect.width) * 100 : ((e.clientY - rect.top) / rect.height) * 100);
  };

  return (
    <div ref={container} className={`flex size-full ${horizontal ? 'flex-row' : 'flex-col'}`}>
      <div id={`${id}-primary`} className={`min-h-0 min-w-0 overflow-auto ${paneFill}`} style={{ flexBasis: `${value}%`, flexGrow: 0, flexShrink: 0 }}>
        {primary}
      </div>
      {/* Pemisah fokusable = widget (WAI-ARIA window splitter). */}
      {/* Pemisah fokusable adalah widget ARIA (bukan elemen non-interaktif): aturan lint tidak mengenalinya. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="separator"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        aria-label={label}
        aria-orientation={horizontal ? 'vertical' : 'horizontal'}
        aria-valuenow={Math.round(value)}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-controls={`${id}-primary`}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        className={`shrink-0 touch-none bg-ui-line-strong ${horizontal ? 'w-1.5 cursor-col-resize' : 'h-1.5 cursor-row-resize'} hover:bg-ui-accent focus-visible:bg-ui-accent ${focusRing.replace('data-[focus-visible]', 'focus-visible')}`}
      />
      <div className={`min-h-0 min-w-0 flex-1 overflow-auto ${paneFill}`}>{secondary}</div>
    </div>
  );
}
