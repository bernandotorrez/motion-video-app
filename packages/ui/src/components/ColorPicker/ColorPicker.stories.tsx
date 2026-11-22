import { useState } from 'react';
import { ColorPicker, type Swatch } from './ColorPicker';

export default { title: 'ColorPicker' };

const SWATCHES: Swatch[] = [
  { id: 'ink', name: 'Tinta', hex: '#F4EBD0' },
  { id: 'accent', name: 'Aksen', hex: '#FF9A52' },
  { id: 'surface', name: 'Permukaan', hex: '#16224D' },
  { id: 'bg2', name: 'Latar 2', hex: '#1F2F66' },
];
const props = {
  swatches: SWATCHES,
  background: '#0B1433',
  contrastLabel: (r: number, ok: boolean) => `Kontras ${r.toFixed(1)}:1 — ${ok ? 'lolos AA' : 'terlalu rendah untuk teks'}`,
  invalidMessage: 'Kode warna tidak valid',
  hexLabel: 'Kode warna',
  swatchesLabel: 'Warna tema',
};

function Demo({ initial, label }: { initial: string; label: string }) {
  const [v, setV] = useState(initial);
  return <ColorPicker {...props} label={label} value={v} onChange={setV} />;
}
export const Kontras = () => (
  <>
    <Demo initial="#F4EBD0" label="Warna teks (lolos)" />
    <Demo initial="#1F2F66" label="Warna teks (rendah)" />
  </>
);
