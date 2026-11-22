import { Button } from '../Button/Button';
import { Switch } from '../Switch/Switch';
import { Popover } from './Popover';

export default { title: 'Popover' };

export const Opsi = () => (
  <Popover trigger={<Button>Opsi tampilan</Button>} aria-label="Opsi tampilan">
    <Switch defaultSelected>Tampilkan area aman</Switch>
    <Switch>Tampilkan grid</Switch>
  </Popover>
);
