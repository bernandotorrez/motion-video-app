import { Button } from '../Button/Button';
import { Menu } from './Menu';

export default { title: 'Menu' };

export const Aksi = () => (
  <Menu
    trigger={<Button>Aksi proyek</Button>}
    aria-label="Aksi proyek"
    onAction={() => undefined}
    items={[
      { id: 'rename', label: 'Ganti nama' },
      { id: 'duplicate', label: 'Duplikat', shortcut: 'Mod+D' },
      { id: 'archive', label: 'Arsipkan', isDisabled: true },
      { id: 'delete', label: 'Hapus', isDanger: true, separatorBefore: true },
    ]}
  />
);
