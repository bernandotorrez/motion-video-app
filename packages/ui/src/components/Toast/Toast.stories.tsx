import { Button } from '../Button/Button';
import { ToastCard } from './Toast';
import { createToastQueue, toastQueue } from './queue';

export default { title: 'Toast' };

/** Kartu statis untuk baseline (wilayah aslinya `position: fixed`). */
const quiet = createToastQueue();
export const Jenis = () => (
  <div className="flex w-96 flex-col gap-3">
    <ToastCard queue={quiet} closeLabel="Tutup notifikasi" toast={{ id: 'a', kind: 'info', title: 'Pengaturan direset', description: 'Berkas pengaturan rusak; salinannya disimpan.' }} />
    <ToastCard queue={quiet} closeLabel="Tutup notifikasi" toast={{ id: 'b', kind: 'success', title: 'Tersimpan' }} />
    <ToastCard queue={quiet} closeLabel="Tutup notifikasi" toast={{ id: 'c', kind: 'error', title: 'Gagal membuat video', description: 'API key ditolak. Periksa key di Pengaturan.', action: { label: 'Coba lagi', onPress: () => undefined } }} />
  </div>
);
/** Pemicu untuk mencoba wilayah asli (pasang `ToastRegion` di app shell). */
export const Pemicu = () => (
  <Button onPress={() => toastQueue.add({ kind: 'success', title: 'Contoh notifikasi' })}>Tambah toast</Button>
);
