import { Slider } from './Slider';

export default { title: 'Slider' };

export const Tunggal = () => (
  <div className="w-80">
    <Slider label="Kecerahan" defaultValue={60} minValue={0} maxValue={100} />
  </div>
);
export const Rentang = () => (
  <div className="w-80">
    <Slider label="Potong klip (detik)" defaultValue={[8, 24]} minValue={0} maxValue={30} thumbLabels={['Mulai', 'Selesai']} />
  </div>
);
export const Nonaktif = () => (
  <div className="w-80">
    <Slider label="Terkunci" defaultValue={40} isDisabled />
  </div>
);
