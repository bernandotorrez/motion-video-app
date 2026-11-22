import { makeChar, makeKit, makeOrnament, makeProp, part, poseGroup, pSpec } from '../_svg/svgHelpers';

function mascotCharacterSvg(headInner: string, bodyColor: string, bellyColor: string): string {
  const poses = [
    poseGroup(
      'idle',
      '<rect x="34" y="132" width="18" height="44" rx="9" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><rect x="148" y="132" width="18" height="44" rx="9" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>',
    ),
    poseGroup(
      'wave',
      `<rect x="34" y="132" width="18" height="44" rx="9" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>${part('arm-wave', '<rect x="146" y="76" width="18" height="54" rx="9" transform="rotate(24 155 124)" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.85')}`,
    ),
    poseGroup(
      'point',
      '<rect x="34" y="132" width="18" height="44" rx="9" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><rect x="142" y="120" width="46" height="16" rx="8" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>',
    ),
    poseGroup(
      'celebrate',
      '<rect x="32" y="82" width="18" height="52" rx="9" transform="rotate(-24 41 130)" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><rect x="150" y="82" width="18" height="52" rx="9" transform="rotate(24 159 130)" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>',
    ),
    poseGroup(
      'think',
      '<rect x="34" y="132" width="18" height="44" rx="9" fill="BODY" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><path d="M150 144 Q166 112 134 102" fill="none" stroke="BODY" stroke-width="16"/><path d="M150 144 Q166 112 134 102" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>',
    ),
  ]
    .join('')
    .replaceAll('BODY', bodyColor);

  const body = part(
    'body',
    `<rect x="52" y="114" width="96" height="92" rx="38" fill="${bodyColor}" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><ellipse cx="100" cy="162" rx="28" ry="30" fill="${bellyColor}"/><ellipse cx="76" cy="212" rx="16" ry="10" fill="${bodyColor}" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><ellipse cx="124" cy="212" rx="16" ry="10" fill="${bodyColor}" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>${headInner}<g id="part-eyes"><circle cx="82" cy="64" r="8" fill="var(--p-outline, #1E1B4B)"/><circle cx="118" cy="64" r="8" fill="var(--p-outline, #1E1B4B)"/><g id="part-pupils"><circle cx="84" cy="62" r="3" fill="var(--p-surface)"/><circle cx="120" cy="62" r="3" fill="var(--p-surface)"/></g></g><g id="part-mouth-closed"><path d="M88 84 Q100 92 112 84" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/></g><g id="part-mouth-open"><ellipse cx="100" cy="88" rx="12" ry="10" fill="var(--p-outline, #1E1B4B)"/><ellipse cx="100" cy="92" rx="6" ry="4" fill="var(--p-primary)"/></g>`,
    '0.5,0.85',
  );
  return `${body}${poses}`;
}

export const KIDS_CHARACTERS = [
  makeChar('kids-cartoon', {
    id: 'kids/mascot-bear',
    desc: 'Maskot Bara si Beruang ceria dengan 5 pose (idle, wave, point, celebrate, think) & mulut sinkron VO',
    idTags: ['maskot', 'beruang', 'karakter', 'bara', 'hewan', 'teman'],
    enTags: ['mascot', 'bear', 'character', 'animal', 'buddy'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.5, 0.85], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 200,
    height: 240,
    aspect: 200 / 240,
    body: mascotCharacterSvg(
      '<circle cx="62" cy="34" r="16" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="138" cy="34" r="16" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="100" cy="68" r="46" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><ellipse cx="100" cy="78" rx="18" ry="13" fill="var(--p-surface)"/><circle cx="100" cy="72" r="5" fill="var(--p-outline, #1E1B4B)"/>',
      'var(--p-accent)',
      'var(--p-surface)',
    ),
  }),
  makeChar('kids-cartoon', {
    id: 'kids/mascot-cat',
    desc: 'Maskot Mimi si Kucing lincah bertelinga runcing tumpul dengan 5 pose & mulut sinkron VO',
    idTags: ['maskot', 'kucing', 'karakter', 'mimi', 'hewan'],
    enTags: ['mascot', 'cat', 'character', 'kitten', 'animal'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.5, 0.85], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 200,
    height: 240,
    aspect: 200 / 240,
    body: mascotCharacterSvg(
      '<polygon points="56,56 64,20 88,44" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><polygon points="144,56 136,20 112,44" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="100" cy="68" r="44" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><polygon points="96,74 104,74 100,79" fill="var(--p-accent)"/>',
      'var(--p-primary)',
      'var(--p-surface)',
    ),
  }),
  makeChar('kids-cartoon', {
    id: 'kids/mascot-owl',
    desc: 'Maskot Oli si Burung Hantu pintar berkacamata bulu dengan 5 pose & mulut sinkron VO',
    idTags: ['maskot', 'burung', 'hantu', 'oli', 'pintar', 'hewan'],
    enTags: ['mascot', 'owl', 'character', 'bird', 'wise'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.5, 0.85], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 200,
    height: 240,
    aspect: 200 / 240,
    body: mascotCharacterSvg(
      '<circle cx="100" cy="68" r="46" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><circle cx="82" cy="64" r="16" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><circle cx="118" cy="64" r="16" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><polygon points="94,70 106,70 100,80" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>',
      'var(--p-accent2)',
      'var(--p-surface)',
    ),
  }),
];

export const KIDS_PROPS = [
  makeProp('kids-cartoon', {
    id: 'kids/sailboat',
    desc: 'Perahu layar warna-warni bergaya kartun anak dengan bendera segitiga',
    idTags: ['perahu', 'kapal', 'layar', 'laut', 'main'],
    enTags: ['sailboat', 'boat', 'ship', 'sail', 'ocean'],
    parts: [pSpec('hull', [0.5, 0.85], 'bob'), pSpec('sail-front', [0.5, 0.9], 'sway'), pSpec('flag', [0.1, 0.5], 'flap')],
    body: [
      part('sail-front', '<line x1="96" y1="22" x2="96" y2="128" stroke="var(--p-outline, #1E1B4B)" stroke-width="7"/><polygon points="100,32 162,120 100,120" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><polygon points="92,46 48,120 92,120" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.9'),
      part('flag', '<polygon points="98,20 132,30 98,40" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.1,0.5'),
      part('hull', '<path d="M28 128 L172 128 L148 168 L52 168 Z" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><path d="M40 146 L160 146" stroke="var(--p-accent)" stroke-width="6"/>', '0.5,0.85'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/cloud-puff',
    desc: 'Awan kartun empuk membulat dengan garis luar biru tua tebal',
    idTags: ['awan', 'langit', 'cuaca', 'udara'],
    enTags: ['cloud', 'sky', 'weather', 'puff'],
    parts: [pSpec('cloud', [0.5, 0.6], 'bob')],
    aspect: 1.4, width: 220, height: 158,
    body: part('cloud', '<path d="M42 124 Q20 124 20 100 Q20 78 44 76 Q56 40 94 42 Q128 34 148 64 Q180 60 192 86 Q206 94 198 114 Q192 124 172 124 Z" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.5,0.6'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/sun-smile',
    desc: 'Matahari tersenyum ceria dengan sinar kuning berputar lembut',
    idTags: ['matahari', 'cahaya', 'senyum', 'siang', 'cerah'],
    enTags: ['sun', 'smile', 'light', 'bright', 'day'],
    parts: [pSpec('rays', [0.5, 0.5], 'spin'), pSpec('face', [0.5, 0.5], 'bob')],
    body: [
      part('rays', '<polygon points="100,12 114,42 86,42" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><polygon points="100,188 114,158 86,158" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><polygon points="12,100 42,86 42,114" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><polygon points="188,100 158,86 158,114" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.5'),
      part('face', '<circle cx="100" cy="100" r="52" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><circle cx="84" cy="92" r="5.5" fill="var(--p-outline, #1E1B4B)"/><circle cx="116" cy="92" r="5.5" fill="var(--p-outline, #1E1B4B)"/><path d="M84 112 Q100 128 116 112" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/tree-oak',
    desc: 'Pohon rindang berdaun bulat hijau cerah bergoyang pelan',
    idTags: ['pohon', 'hutan', 'hijau', 'alam', 'taman'],
    enTags: ['tree', 'oak', 'forest', 'park', 'nature'],
    parts: [pSpec('trunk', [0.5, 0.95], 'bob'), pSpec('canopy', [0.5, 0.85], 'sway')],
    body: [
      part('trunk', '<rect x="86" y="106" width="28" height="72" rx="8" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.95'),
      part('canopy', '<circle cx="100" cy="68" r="42" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><circle cx="64" cy="94" r="30" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="136" cy="94" r="30" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.85'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/rainbow',
    desc: 'Pelangi kartun cerah dengan dua awan lucu di ujungnya',
    idTags: ['pelangi', 'warna', 'langit', 'cahaya', 'hujan'],
    enTags: ['rainbow', 'colors', 'light', 'sky', 'arc'],
    parts: [pSpec('arc', [0.5, 0.8], 'bob'), pSpec('clouds', [0.5, 0.8], 'sway')],
    aspect: 1.4, width: 220, height: 158,
    body: [
      part('arc', '<path d="M36 126 A74 74 0 0 1 184 126" fill="none" stroke="var(--p-primary)" stroke-width="18"/><path d="M54 126 A56 56 0 0 1 166 126" fill="none" stroke="var(--p-accent)" stroke-width="18"/><path d="M72 126 A38 38 0 0 1 148 126" fill="none" stroke="var(--p-accent2)" stroke-width="18"/>', '0.5,0.8'),
      part('clouds', '<circle cx="42" cy="126" r="18" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="178" cy="126" r="18" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.8'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/butterfly',
    desc: 'Kupu-kupu warna cerah mengepakkan sayap di taman',
    idTags: ['kupu', 'serangga', 'hewan', 'terbang', 'bunga'],
    enTags: ['butterfly', 'insect', 'wings', 'fly', 'animal'],
    parts: [pSpec('wings', [0.5, 0.5], 'flap'), pSpec('body', [0.5, 0.5], 'bob')],
    body: [
      part('wings', '<ellipse cx="64" cy="84" rx="34" ry="26" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><ellipse cx="136" cy="84" rx="34" ry="26" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><ellipse cx="70" cy="124" rx="24" ry="18" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><ellipse cx="130" cy="124" rx="24" ry="18" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.5'),
      part('body', '<rect x="92" y="64" width="16" height="76" rx="8" fill="var(--p-outline, #1E1B4B)"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/whale-spout',
    desc: 'Paus biru lucu menyemburkan air mancur di laut',
    idTags: ['paus', 'ikan', 'laut', 'hewan', 'air'],
    enTags: ['whale', 'sea', 'ocean', 'animal', 'water'],
    parts: [pSpec('whale', [0.5, 0.7], 'bob'), pSpec('spout', [0.5, 0.9], 'flicker')],
    body: [
      part('spout', '<path d="M106 68 Q94 34 74 42" fill="none" stroke="var(--p-surface)" stroke-width="7"/><path d="M106 68 Q118 34 138 42" fill="none" stroke="var(--p-surface)" stroke-width="7"/>', '0.5,0.9'),
      part('whale', '<path d="M36 124 Q36 68 108 68 Q156 68 164 114 L182 96 L176 132 Q128 148 56 144 Q36 140 36 124 Z" fill="var(--p-sea, #2E8BC0)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><circle cx="64" cy="108" r="5" fill="var(--p-outline, #1E1B4B)"/>', '0.5,0.7'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/balloon',
    desc: 'Balon pesta merah cerah melayang naik dengan pita ikal',
    idTags: ['balon', 'pesta', 'ulang-tahun', 'terbang', 'seru'],
    enTags: ['balloon', 'party', 'float', 'fun', 'red'],
    parts: [pSpec('balloon', [0.5, 0.7], 'bob'), pSpec('string', [0.5, 0.1], 'sway')],
    body: [
      part('string', '<path d="M100 132 Q112 152 94 176" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.1'),
      part('balloon', '<ellipse cx="100" cy="76" rx="44" ry="54" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><ellipse cx="82" cy="54" rx="10" ry="16" transform="rotate(-20 82 54)" fill="var(--p-surface)" opacity="0.6"/>', '0.5,0.7'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/kite',
    desc: 'Layang-layang berlian penuh warna dengan ekor berpita menari',
    idTags: ['layangan', 'angin', 'main', 'langit', 'anak'],
    enTags: ['kite', 'wind', 'play', 'sky', 'kids'],
    parts: [pSpec('diamond', [0.5, 0.5], 'bob'), pSpec('tail', [0.5, 0.1], 'flap')],
    body: [
      part('tail', '<path d="M100 142 Q124 158 104 178" fill="none" stroke="var(--p-primary)" stroke-width="5"/><circle cx="112" cy="156" r="6" fill="var(--p-accent)"/>', '0.5,0.1'),
      part('diamond', '<polygon points="100,22 150,80 100,142 50,80" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><polygon points="100,22 150,80 100,80" fill="var(--p-primary)"/><line x1="50" y1="80" x2="150" y2="80" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><line x1="100" y1="22" x2="100" y2="142" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/tent',
    desc: 'Tenda kemah petualangan ceria di bawah langit berbintang',
    idTags: ['tenda', 'kemah', 'petualangan', 'alam', 'tidur'],
    enTags: ['tent', 'camp', 'adventure', 'outdoor', 'kids'],
    parts: [pSpec('tent', [0.5, 0.9], 'bob')],
    body: part('tent', '<polygon points="28,166 100,46 172,166" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><polygon points="74,166 100,98 126,166" fill="var(--p-outline, #1E1B4B)"/><polygon points="100,46 124,84 76,84" fill="var(--p-primary)"/>', '0.5,0.9'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/pencil-giant',
    desc: 'Pensil warna raksasa berkepala penghapus merah muda',
    idTags: ['pensil', 'tulis', 'gambar', 'sekolah', 'belajar'],
    enTags: ['pencil', 'draw', 'school', 'write', 'study'],
    parts: [pSpec('pencil', [0.5, 0.5], 'sway')],
    body: part('pencil', '<g transform="rotate(32 100 100)"><rect x="82" y="46" width="36" height="96" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><rect x="82" y="30" width="36" height="20" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><polygon points="82,142 118,142 100,174" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><polygon points="94,162 106,162 100,174" fill="var(--p-outline, #1E1B4B)"/></g>', '0.5,0.5'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/globe',
    desc: 'Bola dunia berpenyangga untuk belajar geografi dan benua',
    idTags: ['globe', 'dunia', 'bumi', 'geografi', 'peta'],
    enTags: ['globe', 'world', 'earth', 'geography', 'map'],
    parts: [pSpec('stand', [0.5, 0.9], 'bob'), pSpec('sphere', [0.5, 0.5], 'sway')],
    body: [
      part('stand', '<path d="M56 156 L144 156 L124 176 L76 176 Z" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><path d="M100 144 L100 160" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.5,0.9'),
      part('sphere', '<circle cx="100" cy="86" r="52" fill="var(--p-sea, #2E8BC0)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><path d="M68 70 Q94 56 106 80 Q92 106 72 96 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/apple',
    desc: 'Buah apel merah segar berdaun hijau ceria',
    idTags: ['apel', 'buah', 'sehat', 'makanan', 'merah'],
    enTags: ['apple', 'fruit', 'healthy', 'food', 'red'],
    parts: [pSpec('fruit', [0.5, 0.8], 'bob'), pSpec('leaf', [0.1, 0.9], 'sway')],
    body: [
      part('leaf', '<path d="M102 52 Q128 24 144 48 Q126 68 102 52 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/>', '0.1,0.9'),
      part('fruit', '<path d="M60 72 Q42 102 60 146 Q82 172 100 162 Q118 172 140 146 Q158 102 140 72 Q120 56 100 66 Q80 56 60 72 Z" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.5,0.8'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/paintbrush',
    desc: 'Kuas cat kreatif bertetesan warna cerah untuk topik seni',
    idTags: ['kuas', 'lukis', 'seni', 'warna', 'kreatif'],
    enTags: ['paintbrush', 'paint', 'art', 'color', 'craft'],
    parts: [pSpec('brush', [0.5, 0.5], 'sway')],
    body: part('brush', '<g transform="rotate(-35 100 100)"><rect x="88" y="88" width="24" height="84" rx="10" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><path d="M84 88 Q74 44 100 28 Q126 44 116 88 Z" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/></g>', '0.5,0.5'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/trophy',
    desc: 'Piala juara berwarna kuning emas untuk adegan apresiasi/outro',
    idTags: ['piala', 'juara', 'menang', 'hebat', 'penghargaan'],
    enTags: ['trophy', 'winner', 'award', 'champion', 'gold'],
    parts: [pSpec('cup', [0.5, 0.85], 'bob')],
    body: part('cup', '<path d="M56 46 L144 46 L132 106 Q100 132 68 106 Z" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><rect x="88" y="114" width="24" height="30" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><rect x="64" y="144" width="72" height="22" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.85'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/megaphone',
    desc: 'Megafon pengumuman ceria untuk menyampaikan seruan utama',
    idTags: ['megafon', 'suara', 'pengumuman', 'teriak', 'seru'],
    enTags: ['megaphone', 'announce', 'speaker', 'loud', 'callout'],
    parts: [pSpec('horn', [0.3, 0.6], 'sway')],
    body: part('horn', '<polygon points="46,84 148,44 148,144 46,104" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><rect x="60" y="110" width="22" height="44" rx="8" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.3,0.6'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/compass',
    desc: 'Kompas petualangan anak berjarum merah-putih berputar',
    idTags: ['kompas', 'arah', 'petualangan', 'peta', 'timur'],
    enTags: ['compass', 'direction', 'adventure', 'explore'],
    parts: [pSpec('case', [0.5, 0.5], 'bob'), pSpec('needle', [0.5, 0.5], 'spin')],
    body: [
      part('case', '<circle cx="100" cy="100" r="62" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><circle cx="100" cy="100" r="46" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.5'),
      part('needle', '<polygon points="100,60 112,100 88,100" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/><polygon points="100,140 112,100 88,100" fill="var(--p-sea, #2E8BC0)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/bicycle',
    desc: 'Sepeda anak warna cerah dengan dua roda berputar riang',
    idTags: ['sepeda', 'roda', 'jalan', 'bermain', 'taman'],
    enTags: ['bicycle', 'bike', 'wheels', 'ride', 'park'],
    parts: [pSpec('wheel-back', [0.28, 0.72], 'spin'), pSpec('wheel-front', [0.72, 0.72], 'spin'), pSpec('frame', [0.5, 0.7], 'bob')],
    body: [
      part('wheel-back', '<circle cx="54" cy="144" r="30" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.28,0.72'),
      part('wheel-front', '<circle cx="146" cy="144" r="30" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.72,0.72'),
      part('frame', '<polygon points="54,144 92,94 134,94 100,144" fill="none" stroke="var(--p-primary)" stroke-width="8"/><line x1="134" y1="78" x2="146" y2="144" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.5,0.7'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/paper-plane',
    desc: 'Pesawat kertas lipat putih melesat penuh semangat',
    idTags: ['pesawat', 'kertas', 'terbang', 'kirim', 'cepat'],
    enTags: ['paper-plane', 'plane', 'fly', 'fast', 'kids'],
    parts: [pSpec('plane', [0.5, 0.5], 'bob')],
    body: part('plane', '<polygon points="24,104 176,42 132,158 92,120" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/><polygon points="92,120 176,42 114,144" fill="var(--p-bg2)"/>', '0.5,0.5'),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/star-sticker',
    desc: 'Stiker bintang kuning tebal beroutline gelap untuk poin hadiah',
    idTags: ['bintang', 'stiker', 'poin', 'bagus', 'hadiah'],
    enTags: ['star', 'sticker', 'reward', 'great', 'badge'],
    parts: [pSpec('star', [0.5, 0.5], 'bob')],
    body: part('star', '<polygon points="100,24 124,72 176,78 136,114 148,166 100,138 52,166 64,114 24,78 76,72" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="6"/>', '0.5,0.5'),
  }),
];

export const KIDS_KITS = [
  makeKit('kids-cartoon', {
    id: 'kids/sunny-bay',
    desc: 'Teluk cerah kartun anak: langit biru, awan bulat, bukit hijau jauh, dan ombak laut ceria',
    idTags: ['teluk', 'laut', 'cerah', 'awan', 'ombak', 'kit'],
    enTags: ['bay', 'sunny', 'sea', 'clouds', 'waves', 'kit'],
    parts: [pSpec('sky', [0.5, 0.3], 'bob'), pSpec('far', [0.5, 0.8], 'bob'), pSpec('near', [0.5, 0.9], 'wave')],
    body: [
      part('sky', '<circle cx="64" cy="52" r="24" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><ellipse cx="264" cy="54" rx="46" ry="20" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.3'),
      part('far', '<path d="M0 162 Q80 124 168 158 Q256 122 360 154 L360 198 L0 198 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.8'),
      part('near', '<path d="M0 184 Q60 168 120 184 T240 184 T360 184 L360 240 L0 240 Z" fill="var(--p-sea, #2E8BC0)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeKit('kids-cartoon', {
    id: 'kids/meadow-park',
    desc: 'Taman rumput hijau bertumpuk dengan awan empuk dan pagar taman cerah',
    idTags: ['taman', 'rumput', 'padang', 'bukit', 'bermain', 'kit'],
    enTags: ['meadow', 'park', 'grass', 'hill', 'play', 'kit'],
    parts: [pSpec('sky', [0.5, 0.3], 'bob'), pSpec('far', [0.5, 0.85], 'bob'), pSpec('near', [0.5, 0.9], 'sway')],
    body: [
      part('sky', '<ellipse cx="96" cy="56" rx="48" ry="20" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><ellipse cx="272" cy="72" rx="40" ry="18" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.3'),
      part('far', '<path d="M0 164 Q120 120 240 156 Q310 176 360 154 L360 240 L0 240 Z" fill="var(--p-accent2)" opacity="0.72"/>', '0.5,0.85'),
      part('near', '<path d="M0 188 Q100 152 210 182 Q296 206 360 178 L360 240 L0 240 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeKit('kids-cartoon', {
    id: 'kids/starry-camp',
    desc: 'Perkemahan malam ramah anak dengan langit biru tenang, bintang besar, dan siluet pinus',
    idTags: ['kemah', 'malam', 'bintang', 'hutan', 'langit', 'kit'],
    enTags: ['camp', 'night', 'stars', 'forest', 'sky', 'kit'],
    parts: [pSpec('sky', [0.5, 0.4], 'flicker'), pSpec('trees', [0.5, 0.85], 'bob'), pSpec('ground', [0.5, 0.95], 'bob')],
    body: [
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="var(--p-outline, #1E1B4B)" opacity="0.2"/><circle cx="72" cy="52" r="6" fill="var(--p-accent)"/><circle cx="196" cy="36" r="5" fill="var(--p-accent)"/><circle cx="290" cy="60" r="18" fill="var(--p-accent)"/>', '0.5,0.4'),
      part('trees', '<polygon points="28,186 58,108 88,186" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/><polygon points="274,186 306,104 338,186" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>', '0.5,0.85'),
      part('ground', '<rect x="0" y="184" width="360" height="56" fill="var(--p-accent2)"/>', '0.5,0.95'),
    ].join(''),
  }),
];

export const KIDS_ORNAMENTS = [
  makeOrnament('kids-cartoon', {
    id: 'kids/waves',
    desc: 'Pita ombak air kartun membulat untuk pembatas bawah adegan laut',
    idTags: ['ombak', 'air', 'laut', 'garis', 'ornamen'],
    enTags: ['waves', 'sea', 'water', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.6], 'wave')],
    body: part('ornament', '<path d="M10 92 Q45 58 80 92 T150 92 T230 92" fill="none" stroke="var(--p-sea, #2E8BC0)" stroke-width="14"/>', '0.5,0.6'),
  }),
  makeOrnament('kids-cartoon', {
    id: 'kids/confetti-arch',
    desc: 'Lengkungan konfeti warna primer ceria untuk penutup atau pencapaian',
    idTags: ['konfeti', 'pesta', 'seru', 'selamat', 'ornamen'],
    enTags: ['confetti', 'party', 'celebrate', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'bob')],
    body: part('ornament', '<circle cx="48" cy="64" r="10" fill="var(--p-primary)"/><rect x="108" y="34" width="22" height="12" rx="6" transform="rotate(-18 119 40)" fill="var(--p-accent)"/><circle cx="192" cy="72" r="10" fill="var(--p-accent2)"/>', '0.5,0.5'),
  }),
  makeOrnament('kids-cartoon', {
    id: 'kids/star-burst',
    desc: 'Ledakan bintang kartun tebal di sudut bingkai',
    idTags: ['bintang', 'kilau', 'sudut', 'stiker', 'ornamen'],
    enTags: ['star', 'burst', 'sticker', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'flicker')],
    body: part('ornament', '<polygon points="120,24 134,64 176,68 144,96 154,136 120,114 86,136 96,96 64,68 106,64" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.5'),
  }),
];
