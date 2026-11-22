import { IllustratedTile, TILE_NAMES } from './IllustratedTile';

export default { title: 'IllustratedTile' };

export const SemuaTile = () => (
  <div className="flex flex-wrap items-center gap-4">
    {TILE_NAMES.map((name) => (
      <div key={name} className="flex flex-col items-center gap-1">
        <IllustratedTile name={name} />
        <span className="text-caption text-ui-ink-2">{name}</span>
      </div>
    ))}
  </div>
);
