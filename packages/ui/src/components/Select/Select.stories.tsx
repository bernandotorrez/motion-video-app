import { ComboBox, Select, type Option } from './Select';

export default { title: 'Select' };

const MODELS: Option[] = [
  { id: 'sonnet', label: 'Claude Sonnet', description: 'Seimbang' },
  { id: 'haiku', label: 'Claude Haiku', description: 'Hemat' },
  { id: 'opus', label: 'Claude Opus', description: 'Maksimal' },
];

export const Pilihan = () => (
  <div className="flex w-72 flex-col gap-4">
    <Select label="Model AI" options={MODELS} placeholder="Pilih model" />
    <Select label="Model terpilih" options={MODELS} placeholder="Pilih model" defaultSelectedKey="haiku" description="Dipakai untuk semua tahap" />
    <Select label="Model dengan galat" options={MODELS} placeholder="Pilih model" errorMessage="Pilih model dulu" />
    <Select label="Nonaktif" options={MODELS} placeholder="Pilih model" isDisabled defaultSelectedKey="sonnet" />
  </div>
);
export const Kombo = () => (
  <div className="w-72">
    <ComboBox label="Font judul" options={MODELS} placeholder="Ketik untuk mencari" />
  </div>
);
