import { Button } from '../Button/Button';
import { EmptyState } from './EmptyState';

export default { title: 'EmptyState' };

const Star = () => (
  <svg viewBox="0 0 48 48" className="size-12 fill-none stroke-current" strokeWidth="3" strokeLinejoin="round">
    <path d="m24 6 5.5 11.5L42 19l-9 8.5 2.2 12.5L24 34l-11.2 6L15 27.500 6 19l12.500-1.500z" />
  </svg>
);
export const Kosong = () => (
  <div className="w-full max-w-lg">
    <EmptyState title="Belum ada proyek" description="Proyek yang kamu buat akan muncul di sini." action={<Button variant="primary">Buat video</Button>} illustration={<Star />} />
  </div>
);
