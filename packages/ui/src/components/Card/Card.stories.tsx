import { Card } from './Card';

export default { title: 'Card' };

export const Varian = () => (
  <div className="grid w-full grid-cols-3 gap-4">
    <Card variant="sticker">
      <strong>Sticker</strong>
      <span className="text-caption">Kartu gelap dengan bayangan keras</span>
    </Card>
    <Card variant="cream">
      <strong>Krem</strong>
      <span className="text-caption">Untuk thumbnail dan template</span>
    </Card>
    <Card variant="featured">
      <strong>Unggulan</strong>
      <span className="text-caption">Tepi aksen</span>
    </Card>
  </div>
);
export const Interaktif = () => (
  <div className="grid w-full grid-cols-2 gap-4">
    <Card onPress={() => undefined}>
      <strong>Kenapa langit biru</strong>
      <span className="text-caption">9:16 · 30 dtk</span>
    </Card>
    <Card isSelected onSelectedChange={() => undefined} variant="cream">
      <strong>Tema terpilih</strong>
      <span className="text-caption">Kids Cartoon</span>
    </Card>
  </div>
);
