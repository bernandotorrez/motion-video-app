import { TextArea, TextField } from './TextField';

export default { title: 'TextField' };

export const Keadaan = () => (
  <div className="flex w-80 flex-col gap-4">
    <TextField label="Judul proyek" placeholder="Mis. Kenapa langit biru" description="Tampil di Beranda" />
    <TextField label="Email" defaultValue="salah@" errorMessage="Format email belum benar" />
    <TextField label="Nonaktif" isDisabled defaultValue="Tidak bisa diubah" />
    <TextField label="Hanya baca" isReadOnly defaultValue="Hanya dibaca" />
    <TextField label="Ukuran besar" size="lg" placeholder="Cari proyek…" />
  </div>
);
export const AreaTeks = () => (
  <div className="w-96">
    <TextArea label="Brief video" rows={4} placeholder="Ceritakan ide videomu" description="Makin jelas, makin bagus hasilnya" />
  </div>
);
