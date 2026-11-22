import { Kbd } from './Kbd';

export default { title: 'Kbd' };

export const Pintasan = () => (
  <div className="flex flex-col gap-2 text-body text-ui-ink">
    <span>
      Batalkan: <Kbd keys="Mod+Z" />
    </span>
    <span>
      Ulangi: <Kbd keys="Mod+Shift+Z" />
    </span>
    <span>
      Pindah adegan: <Kbd keys={['Alt', 'Up']} />
    </span>
    <span>
      Di macOS: <Kbd keys="Mod+K" platform="mac" />
    </span>
  </div>
);
