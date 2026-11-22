import type { ReactNode } from 'react';
import { OverlayArrow, Tooltip as RACTooltip, TooltipTrigger, type TooltipProps as RACTooltipProps } from 'react-aria-components';

export interface TooltipProps extends Pick<RACTooltipProps, 'placement' | 'offset'> {
  /** Isi tooltip: label (dan shortcut). Bukan satu-satunya sumber nama aksesibel pemicu. */
  content: ReactNode;
  /** Pemicu: HARUS komponen yang bisa fokus (Button, IconButton, …) agar tooltip juga muncul lewat keyboard. */
  children: ReactNode;
  /** Jeda sebelum muncul (docs/05: 500 ms). */
  delay?: number;
}

/** Muncul saat hover DAN fokus; Esc menutup (bawaan RAC). */
export function Tooltip({ content, children, delay = 500, placement = 'top', offset = 8 }: TooltipProps) {
  return (
    <TooltipTrigger delay={delay} closeDelay={0}>
      {children}
      <RACTooltip
        placement={placement}
        offset={offset}
        className="max-w-64 rounded-sm border border-ui-line-strong bg-ui-overlay px-2 py-1 text-caption text-ui-ink shadow-[0_2px_0_var(--color-shadow-hard)]"
      >
        <OverlayArrow>
          <svg width="8" height="8" viewBox="0 0 8 8" aria-hidden="true" className="block fill-ui-overlay stroke-ui-line-strong">
            <path d="M0 0 L4 4 L8 0" />
          </svg>
        </OverlayArrow>
        <span className="inline-flex items-center gap-2">{content}</span>
      </RACTooltip>
    </TooltipTrigger>
  );
}
