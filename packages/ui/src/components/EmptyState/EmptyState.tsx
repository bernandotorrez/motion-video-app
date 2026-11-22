import type { ReactNode } from 'react';

export interface EmptyStateProps {
  /** Judul: apa yang kosong. */
  title: ReactNode;
  /** Penyebab/penjelasan singkat (docs/05: selalu penyebab + satu aksi). */
  description: ReactNode;
  /** Satu aksi utama (mis. tombol "Buat video"). */
  action?: ReactNode;
  /** Ilustrasi/maskot: dekoratif, disembunyikan dari pembaca layar. */
  illustration?: ReactNode;
  headingLevel?: 2 | 3 | 4;
}

export function EmptyState({ title, description, action, illustration, headingLevel = 2 }: EmptyStateProps) {
  const Heading = `h${headingLevel}` as const;
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border-2 border-dashed border-ui-line-strong p-8 text-center">
      {illustration ? (
        <div aria-hidden="true" className="text-ui-ink-2">
          {illustration}
        </div>
      ) : null}
      <Heading className="font-display text-h2 text-ui-ink">{title}</Heading>
      <p className="max-w-md text-body text-ui-ink-2">{description}</p>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}
