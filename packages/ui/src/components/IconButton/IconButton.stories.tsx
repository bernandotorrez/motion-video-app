import { IconButton } from './IconButton';

export default { title: 'IconButton' };

const Undo = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 6h7a3 3 0 0 1 0 6H6M3 6l3-3M3 6l3 3" />
  </svg>
);
const Eye = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 8s2.5-5 7-5 7 5 7 5-2.5 5-7 5-7-5-7-5Z" />
    <circle cx="8" cy="8" r="2" />
  </svg>
);

export const Varian = () => (
  <>
    <IconButton aria-label="Batalkan" shortcut="Mod+Z" icon={<Undo />} />
    <IconButton aria-label="Batalkan" variant="secondary" icon={<Undo />} />
    <IconButton aria-label="Nonaktif" icon={<Undo />} isDisabled />
  </>
);
export const Toggle = () => (
  <>
    <IconButton aria-label="Tampilkan layer" icon={<Eye />} defaultSelected />
    <IconButton aria-label="Sembunyikan layer" icon={<Eye />} defaultSelected={false} variant="secondary" />
  </>
);
