import { ProgressBar } from './ProgressBar';

export default { title: 'ProgressBar' };

export const Batang = () => (
  <div className="flex w-80 flex-col gap-4">
    <ProgressBar label="Merender" value={42} valueLabel="Merender 42%, sisa ±1 menit" />
    <ProgressBar label="Menyiapkan" isIndeterminate />
    <ProgressBar label="Selesai" value={100} />
  </div>
);
export const Cincin = () => (
  <div className="flex gap-8">
    <ProgressBar label="Suara" value={30} variant="ring" />
    <ProgressBar label="Animasi" value={75} variant="ring" />
  </div>
);
