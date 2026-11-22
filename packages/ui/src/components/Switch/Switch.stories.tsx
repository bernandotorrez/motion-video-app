import { Switch } from './Switch';

export default { title: 'Switch' };

export const Keadaan = () => (
  <div className="flex flex-col gap-3">
    <Switch>Takarir otomatis</Switch>
    <Switch defaultSelected>Langsung jadi (lewati storyboard)</Switch>
    <Switch isDisabled>Nonaktif</Switch>
    <Switch isDisabled defaultSelected>Nonaktif dan menyala</Switch>
  </div>
);
