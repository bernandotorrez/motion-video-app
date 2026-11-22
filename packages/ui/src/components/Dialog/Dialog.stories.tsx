import { Button } from '../Button/Button';
import { AlertDialog, Dialog } from './Dialog';

export default { title: 'Dialog' };

export const Biasa = () => (
  <Dialog trigger={<Button variant="primary">Buka pengaturan</Button>} title="Pengaturan proyek">
    {(close) => (
      <>
        <p className="text-body text-ui-ink-2">Atur nama dan rasio video. Perubahan tersimpan otomatis.</p>
        <div className="flex justify-end">
          <Button variant="primary" onPress={close}>
            Selesai
          </Button>
        </div>
      </>
    )}
  </Dialog>
);
export const Konfirmasi = () => (
  <AlertDialog trigger={<Button variant="danger">Hapus proyek</Button>} title="Hapus proyek ini?" confirmLabel="Hapus" cancelLabel="Batal" variant="danger" onConfirm={() => undefined}>
    Proyek dipindahkan ke tempat sampah dan masih bisa dipulihkan.
  </AlertDialog>
);
