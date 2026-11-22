import { Button } from './Button';

export default { title: 'Button' };

export const Varian = () => (
  <>
    <Button variant="primary">Buat video</Button>
    <Button variant="secondary">Simpan draf</Button>
    <Button variant="tertiary">Tambah adegan</Button>
    <Button variant="ghost">Lewati</Button>
    <Button variant="danger">Hapus proyek</Button>
  </>
);
export const Ukuran = () => (
  <>
    <Button size="sm" variant="primary">Kecil</Button>
    <Button size="md" variant="primary">Sedang</Button>
    <Button size="lg" variant="primary">Besar</Button>
  </>
);
export const Keadaan = () => (
  <>
    <Button variant="primary" isDisabled>Nonaktif</Button>
    <Button variant="primary" isLoading>Membuat…</Button>
    <Button variant="secondary" isDisabled>Nonaktif</Button>
    <Button variant="secondary" isLoading>Menyimpan…</Button>
  </>
);
