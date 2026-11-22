import type { ReactNode } from 'react';
import { Label, ProgressBar as RACProgressBar, type ProgressBarProps as RACProgressBarProps } from 'react-aria-components';

export interface ProgressBarProps extends Omit<RACProgressBarProps, 'className' | 'style' | 'children' | 'label'> {
  /** Label terlihat dan nama aksesibel (WAJIB). */
  label: ReactNode;
  /**
   * Teks nilai yang dibacakan dan ditampilkan, mis. "Merender 42%, sisa ±1 menit". Bawaan: persen. Wajib diisi bila nilai
   * punya makna selain persen (docs/05: label teks, bukan hanya batang).
   */
  valueLabel?: string;
  variant?: 'linear' | 'ring';
}

const RING_R = 18;
const RING_C = 2 * Math.PI * RING_R;

export function ProgressBar({ label, valueLabel, variant = 'linear', ...rest }: ProgressBarProps) {
  return (
    <RACProgressBar {...rest} {...(valueLabel ? { valueLabel } : {})} className="flex flex-col gap-1.5">
      {({ percentage, valueText, isIndeterminate }) => (
        <>
          <div className="flex items-center justify-between gap-4 text-label">
            <Label className="font-semibold text-ui-ink">{label}</Label>
            {isIndeterminate ? null : <span className="text-ui-ink-2">{valueText}</span>}
          </div>
          {variant === 'ring' ? (
            <svg aria-hidden="true" viewBox="0 0 44 44" className={`size-11 -rotate-90 ${isIndeterminate ? 'animate-spin' : ''}`}>
              <circle cx="22" cy="22" r={RING_R} fill="none" strokeWidth="5" className="stroke-ui-line-strong" />
              <circle
                cx="22"
                cy="22"
                r={RING_R}
                fill="none"
                strokeWidth="5"
                strokeLinecap="round"
                className="stroke-ui-accent transition-[stroke-dashoffset]"
                strokeDasharray={RING_C}
                strokeDashoffset={isIndeterminate ? RING_C * 0.7 : RING_C * (1 - (percentage ?? 0) / 100)}
              />
            </svg>
          ) : (
            <div aria-hidden="true" className="h-3 w-full overflow-hidden rounded-full border-2 border-ui-line-strong bg-ui-surface">
              <div
                className={`h-full rounded-full bg-ui-accent transition-[width] ${isIndeterminate ? 'w-1/3 animate-pulse' : ''}`}
                style={isIndeterminate ? undefined : { width: `${percentage ?? 0}%` }}
              />
            </div>
          )}
        </>
      )}
    </RACProgressBar>
  );
}
