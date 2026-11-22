import { RadioGroup } from './RadioGroup';

export default { title: 'RadioGroup' };

const OPTIONS = [
  { value: 'balanced', label: 'Seimbang', description: 'Default, biaya terjangkau' },
  { value: 'economy', label: 'Hemat' },
  { value: 'max', label: 'Maksimal', isDisabled: true },
];

export const Mode = () => (
  <div className="flex gap-10">
    <RadioGroup label="Mode kualitas" description="Memengaruhi biaya AI" options={OPTIONS} defaultValue="balanced" />
    <RadioGroup label="Dengan galat" options={OPTIONS} errorMessage="Pilih salah satu" />
  </div>
);
