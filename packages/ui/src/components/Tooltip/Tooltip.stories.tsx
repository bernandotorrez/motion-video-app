import { Button } from '../Button/Button';
import { Tooltip } from './Tooltip';

export default { title: 'Tooltip' };

export const Dasar = () => (
  <Tooltip content="Simpan proyek (Ctrl+S)">
    <Button>Arahkan atau fokus di sini</Button>
  </Tooltip>
);
