import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export const ONBOARDING_STEPS = 4;

/**
 * Bingkai satu langkah: indikator teks ("Langkah 2 dari 4"), judul (`h1`, menerima fokus saat langkah muncul), isi, dan
 * tombol. Berupa `<form>` agar Enter = lanjut (docs/06 §4.1).
 */
export function StepFrame({ step, heading, children, footer, onSubmit }: { step: number; heading: string; children: ReactNode; footer: ReactNode; onSubmit: () => void }) {
  const { t } = useTranslation();
  const title = useRef<HTMLHeadingElement>(null);
  // Fokus ke judul tiap langkah baru agar pembaca layar mengumumkannya (WCAG 2.4.3); langkah 1 juga, karena layar baru dibuka.
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, [step]);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit();
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="text-caption font-semibold text-ui-ink-2">{t('onboarding.stepOf', { current: step, total: ONBOARDING_STEPS })}</p>
        <h1 ref={title} tabIndex={-1} className="font-display text-h1 text-ui-ink outline-none">
          {heading}
        </h1>
      </div>
      {children}
      <div className="flex items-center justify-between gap-3">{footer}</div>
    </form>
  );
}
