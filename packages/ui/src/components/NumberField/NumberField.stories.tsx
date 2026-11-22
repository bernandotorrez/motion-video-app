import { NumberField } from './NumberField';

export default { title: 'NumberField' };

export const Keadaan = () => (
  <div className="flex w-64 flex-col gap-4">
    <NumberField label="Durasi (dtk)" suffix="dtk" defaultValue={5} minValue={1} maxValue={60} description="↑/↓ ±1, Shift ±10" />
    <NumberField label="Ukuran teks (px)" suffix="px" defaultValue={64} minValue={8} maxValue={400} step={2} />
    <NumberField label="Galat" defaultValue={99} errorMessage="Maksimal 60" />
    <NumberField label="Nonaktif" defaultValue={7} isDisabled />
  </div>
);
