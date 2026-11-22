import { SplitView } from './Splitter';

export default { title: 'Splitter' };

export const Berdampingan = () => (
  <div className="h-40 w-full overflow-hidden rounded-md border-2 border-ui-line-strong">
    <SplitView
      aria-label="Lebar panel properti"
      primary={<p className="p-3 text-body text-ui-ink">Pratinjau</p>}
      secondary={<p className="p-3 text-body text-ui-ink">Properti</p>}
      defaultSize={60}
    />
  </div>
);
export const AtasBawah = () => (
  <div className="h-40 w-full overflow-hidden rounded-md border-2 border-ui-line-strong">
    <SplitView
      aria-label="Tinggi timeline"
      direction="vertical"
      primary={<p className="p-3 text-body text-ui-ink">Pratinjau</p>}
      secondary={<p className="p-3 text-body text-ui-ink">Timeline</p>}
      defaultSize={65}
    />
  </div>
);
