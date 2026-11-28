import { makeChar, makeKit, makeOrnament, makeProp, part, poseGroup, pSpec } from '../_svg/svgHelpers';

interface MascotPalette {
  prefix: string;
  furLight: string;
  furMid: string;
  furDark: string;
  belly: string;
  scarf: string;
  scarfStripe: string;
  headInner: string;
  tailExtra?: string;
}

/**
 * Membangun maskot kartun anak bergaya buku cerita & animasi 2D profesional:
 * siluet tubuh pir organik bergradasi, lengan menyatu alami di bahu (bukan pil terlepas),
 * syal/kerah lucu, pipi merona, sorot mata ganda, dan 5 pose penuh yang sinkron VO.
 */
function mascotCharacterSvg(m: MascotPalette): string {
  const idBody = `${m.prefix}-body`;
  const idBelly = `${m.prefix}-belly`;
  const idScarf = `${m.prefix}-scarf`;
  const ol = 'var(--p-outline, #1E1B4B)';

  const armLeftIdle =
    `<path d="M68 152 C48 158 42 184 52 204 C58 214 74 210 74 198 C74 186 76 174 82 164 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="58" cy="199" rx="6" ry="4.5" fill="${m.belly}" opacity="0.65"/>`;
  const armRightIdle =
    `<path d="M172 152 C192 158 198 184 188 204 C182 214 166 210 166 198 C166 186 164 174 158 164 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="182" cy="199" rx="6" ry="4.5" fill="${m.belly}" opacity="0.65"/>`;
  const armRightWave = part(
    'arm-wave',
    `<path d="M168 156 C188 144 206 116 200 94 C196 80 176 84 174 98 C172 114 166 130 156 144 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="188" cy="98" rx="7" ry="6" fill="${m.belly}" opacity="0.72"/>` +
    `<path d="M208 82 Q216 90 212 100 M216 88 Q222 96 218 104" fill="none" stroke="${ol}" stroke-width="3" opacity="0.5"/>`,
    '0.2,0.82',
  );
  const armRightPoint =
    `<path d="M166 154 C188 148 210 140 222 146 C230 150 228 164 216 166 C200 168 182 168 164 170 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<circle cx="216" cy="155" r="5" fill="${m.belly}" opacity="0.7"/>`;
  const armsCelebrate =
    `<path d="M72 156 C52 144 34 116 40 94 C44 80 64 84 66 98 C68 114 74 130 84 144 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="52" cy="98" rx="7" ry="6" fill="${m.belly}" opacity="0.72"/>` +
    `<path d="M168 156 C188 144 206 116 200 94 C196 80 176 84 174 98 C172 114 166 130 156 144 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="188" cy="98" rx="7" ry="6" fill="${m.belly}" opacity="0.72"/>` +
    `<path d="M30 68 L33 75 L40 78 L33 81 L30 88 L27 81 L20 78 L27 75 Z" fill="var(--p-accent)" stroke="${ol}" stroke-width="1.8"/>` +
    `<path d="M210 68 L213 75 L220 78 L213 81 L210 88 L207 81 L200 78 L207 75 Z" fill="var(--p-primary)" stroke="${ol}" stroke-width="1.8"/>`;
  const armRightThink =
    `<path d="M166 162 C188 158 192 134 168 126 C158 122 148 130 152 140 C156 148 162 152 158 164 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<circle cx="198" cy="98" r="5" fill="#FFFFFF" stroke="${ol}" stroke-width="2.6"/><circle cx="212" cy="80" r="8" fill="#FFFFFF" stroke="${ol}" stroke-width="2.6"/>`;

  const poses = [
    poseGroup('idle', `${armLeftIdle}${armRightIdle}`),
    poseGroup('wave', `${armLeftIdle}${armRightWave}`),
    poseGroup('point', `${armLeftIdle}${armRightPoint}`),
    poseGroup('celebrate', armsCelebrate),
    poseGroup('think', `${armLeftIdle}${armRightThink}`),
  ].join('');

  const defs =
    '<defs>' +
      `<radialGradient id="${idBody}" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="${m.furLight}"/><stop offset="56%" stop-color="${m.furMid}"/><stop offset="100%" stop-color="${m.furDark}"/></radialGradient>` +
      `<radialGradient id="${idBelly}" cx="45%" cy="35%" r="65%"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="${m.belly}"/></radialGradient>` +
      `<linearGradient id="${idScarf}" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${m.scarf}"/><stop offset="100%" stop-color="${m.scarfStripe}"/></linearGradient>` +
    '</defs>';

  const body = part(
    'body',
    // Bayangan pijakan tanah lembut
    `<ellipse cx="120" cy="264" rx="58" ry="10" fill="${ol}" opacity="0.16"/>` +
    (m.tailExtra ?? '') +
    // Kaki membulat berpijak mantap dengan garis jari lucu
    `<ellipse cx="90" cy="252" rx="22" ry="13" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<ellipse cx="150" cy="252" rx="22" ry="13" fill="url(#${idBody})" stroke="${ol}" stroke-width="4.8"/>` +
    `<path d="M84 252 L84 258 M94 252 L94 258 M146 252 L146 258 M156 252 L156 258" stroke="${ol}" stroke-width="2.6" opacity="0.55"/>` +
    // Tubuh pir organik bergradasi + bayangan bawah + perut lembut
    `<path d="M72 146 C60 172 60 228 84 246 C100 256 140 256 156 246 C180 228 180 172 168 146 C154 134 86 134 72 146 Z" fill="url(#${idBody})" stroke="${ol}" stroke-width="5"/>` +
    `<path d="M74 224 C96 242 144 242 166 224 C162 246 142 252 120 252 C98 252 78 246 74 224 Z" fill="${ol}" opacity="0.14"/>` +
    `<ellipse cx="120" cy="198" rx="34" ry="38" fill="url(#${idBelly})"/>` +
    // Syal / kerah kain penuh warna dengan ujung menjuntai
    `<path d="M138 146 Q156 164 148 184 L132 178 Q138 162 128 150 Z" fill="${m.scarf}" stroke="${ol}" stroke-width="3.8"/>` +
    `<path d="M78 138 Q120 158 162 138 Q166 152 158 156 Q120 174 82 156 Q74 152 78 138 Z" fill="url(#${idScarf})" stroke="${ol}" stroke-width="4"/>` +
    `<path d="M98 148 L100 160 M120 152 L120 164 M142 148 L140 160" stroke="#FFFFFF" stroke-width="2.4" opacity="0.65"/>` +
    // Kepala khas spesies
    m.headInner +
    // Pipi merona hangat + alis ramah
    `<ellipse cx="82" cy="108" rx="11" ry="6.5" fill="#FF7B9C" opacity="0.52"/>` +
    `<ellipse cx="158" cy="108" rx="11" ry="6.5" fill="#FF7B9C" opacity="0.52"/>` +
    `<path d="M88 70 Q98 64 108 68 M132 68 Q142 64 152 70" fill="none" stroke="${ol}" stroke-width="3.6" opacity="0.85"/>` +
    // Mata ekspresif dengan sorot kilau ganda
    `<g id="part-eyes">` +
      `<ellipse cx="98" cy="90" rx="9" ry="10.5" fill="${ol}"/>` +
      `<ellipse cx="142" cy="90" rx="9" ry="10.5" fill="${ol}"/>` +
      `<g id="part-pupils">` +
        `<circle cx="101" cy="86" r="3.6" fill="#FFFFFF"/><circle cx="95" cy="94" r="1.6" fill="#FFFFFF"/>` +
        `<circle cx="145" cy="86" r="3.6" fill="#FFFFFF"/><circle cx="139" cy="94" r="1.6" fill="#FFFFFF"/>` +
      `</g>` +
    `</g>` +
    // Mulut tertutup (senyum ceria) & mulut terbuka sinkron VO
    `<g id="part-mouth-closed"><path d="M107 114 Q120 126 133 114" fill="none" stroke="${ol}" stroke-width="4.4"/></g>` +
    `<g id="part-mouth-open"><path d="M106 112 Q120 138 134 112 Z" fill="${ol}"/><ellipse cx="120" cy="124" rx="8" ry="4.5" fill="#FF6B8B"/></g>`,
    '0.5,0.85',
  );

  return `${defs}${body}${poses}`;
}

export const KIDS_CHARACTERS = [
  makeChar('kids-cartoon', {
    id: 'kids/mascot-bear',
    desc: 'Maskot Bara si Beruang ceria bergaya kartun cerita dengan syal merah, 5 pose, & mulut sinkron VO',
    idTags: ['maskot', 'beruang', 'karakter', 'bara', 'hewan', 'teman'],
    enTags: ['mascot', 'bear', 'character', 'animal', 'buddy'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.2, 0.82], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 240,
    height: 280,
    aspect: 240 / 280,
    body: mascotCharacterSvg({
      prefix: 'kmb',
      furLight: '#FFE680',
      furMid: 'var(--p-accent)',
      furDark: '#E59F1C',
      belly: '#FFF6D6',
      scarf: 'var(--p-primary)',
      scarfStripe: '#FF6B6B',
      headInner:
        '<circle cx="72" cy="46" r="20" fill="url(#kmb-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.8"/>' +
        '<circle cx="72" cy="46" r="10" fill="#F9B58C"/>' +
        '<circle cx="168" cy="46" r="20" fill="url(#kmb-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.8"/>' +
        '<circle cx="168" cy="46" r="10" fill="#F9B58C"/>' +
        '<ellipse cx="120" cy="92" rx="58" ry="52" fill="url(#kmb-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>' +
        // Jambul rambut kecil + sorot dahi halus
        '<path d="M112 41 Q118 26 126 36 Q132 28 134 42" fill="url(#kmb-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.6"/>' +
        '<path d="M82 64 A48 40 0 0 1 118 48" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.65"/>' +
        // Moncong krem & hidung mengkilap
        '<ellipse cx="120" cy="108" rx="22" ry="16" fill="#FFF8E2"/>' +
        '<ellipse cx="120" cy="100" rx="8.5" ry="6" fill="var(--p-outline, #1E1B4B)"/>' +
        '<ellipse cx="118" cy="98" rx="3" ry="1.8" fill="#FFFFFF" opacity="0.75"/>',
    }),
  }),
  makeChar('kids-cartoon', {
    id: 'kids/mascot-cat',
    desc: 'Maskot Mimi si Kucing lincah bertelinga runcing manis, berekor melengkung, 5 pose & mulut sinkron VO',
    idTags: ['maskot', 'kucing', 'karakter', 'mimi', 'hewan'],
    enTags: ['mascot', 'cat', 'character', 'kitten', 'animal'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.2, 0.82], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 240,
    height: 280,
    aspect: 240 / 280,
    body: mascotCharacterSvg({
      prefix: 'kmc',
      furLight: '#FF857A',
      furMid: 'var(--p-primary)',
      furDark: '#991E21',
      belly: '#FFF2EC',
      scarf: 'var(--p-accent)',
      scarfStripe: '#FFB830',
      tailExtra:
        '<path d="M162 222 Q206 218 206 184 Q206 168 192 172" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="15"/>' +
        '<path d="M162 222 Q206 218 206 184 Q206 168 192 172" fill="none" stroke="url(#kmc-body)" stroke-width="8"/>',
      headInner:
        '<path d="M68 78 L66 28 Q78 24 102 48 Z" fill="url(#kmc-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.8"/>' +
        '<polygon points="73,64 73,40 90,52" fill="#FFB8C2"/>' +
        '<path d="M172 78 L174 28 Q162 24 138 48 Z" fill="url(#kmc-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.8"/>' +
        '<polygon points="167,64 167,40 150,52" fill="#FFB8C2"/>' +
        '<ellipse cx="120" cy="92" rx="56" ry="50" fill="url(#kmc-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>' +
        '<path d="M112 45 L114 58 M120 44 L120 60 M128 45 L126 58" stroke="#991E21" stroke-width="3.4" opacity="0.6"/>' +
        '<ellipse cx="120" cy="108" rx="19" ry="13" fill="#FFF2EC"/>' +
        '<polygon points="113,100 127,100 120,107" fill="var(--p-accent)"/>' +
        '<path d="M56 100 L76 102 M54 110 L76 108 M184 100 L164 102 M186 110 L164 108" stroke="var(--p-outline, #1E1B4B)" stroke-width="3" opacity="0.72"/>',
    }),
  }),
  makeChar('kids-cartoon', {
    id: 'kids/mascot-owl',
    desc: 'Maskot Oli si Burung Hantu pintar berkacamata bulat & bulu perut berpola, 5 pose & mulut sinkron VO',
    idTags: ['maskot', 'burung', 'hantu', 'oli', 'pintar', 'hewan'],
    enTags: ['mascot', 'owl', 'character', 'bird', 'wise'],
    poses: ['idle', 'wave', 'point', 'celebrate', 'think'],
    parts: [pSpec('body', [0.5, 0.85], 'bob'), pSpec('arm-wave', [0.2, 0.82], 'wave'), pSpec('eyes', [0.5, 0.5], 'blink')],
    width: 240,
    height: 280,
    aspect: 240 / 280,
    body: mascotCharacterSvg({
      prefix: 'kmo',
      furLight: '#5CD696',
      furMid: 'var(--p-accent2)',
      furDark: '#1C7344',
      belly: '#E8FFF2',
      scarf: 'var(--p-accent)',
      scarfStripe: '#FF9A52',
      headInner:
        '<path d="M68 68 Q62 36 86 48 Z M172 68 Q178 36 154 48 Z" fill="url(#kmo-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.6"/>' +
        '<ellipse cx="120" cy="92" rx="58" ry="52" fill="url(#kmo-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>' +
        '<circle cx="98" cy="90" r="22" fill="#FFFFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>' +
        '<circle cx="142" cy="90" r="22" fill="#FFFFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>' +
        '<line x1="118" y1="88" x2="122" y2="88" stroke="var(--p-outline, #1E1B4B)" stroke-width="4"/>' +
        '<polygon points="112,100 128,100 120,114" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.2"/>',
    }),
  }),
];

export const KIDS_PROPS = [
  makeProp('kids-cartoon', {
    id: 'kids/sailboat',
    desc: 'Perahu layar warna-warni bergaya kartun anak dengan layar bergaris, jendela bundar, dan bendera berkibar',
    idTags: ['perahu', 'kapal', 'layar', 'laut', 'main'],
    enTags: ['sailboat', 'boat', 'ship', 'sail', 'ocean'],
    parts: [pSpec('hull', [0.5, 0.85], 'bob'), pSpec('sail-front', [0.5, 0.9], 'sway'), pSpec('flag', [0.1, 0.5], 'flap')],
    width: 240, height: 220, aspect: 240 / 220,
    body: [
      '<defs>' +
        '<linearGradient id="ksb-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FF5E5B"/><stop offset="100%" stop-color="var(--p-primary)"/></linearGradient>' +
        '<linearGradient id="ksb-sail" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="100%" stop-color="#E5F1FA"/></linearGradient>' +
      '</defs>',
      part(
        'sail-front',
        '<line x1="114" y1="24" x2="114" y2="146" stroke="var(--p-outline, #1E1B4B)" stroke-width="7"/>' +
        '<path d="M120 36 Q178 72 192 134 L120 134 Z" fill="url(#ksb-sail)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/>' +
        '<path d="M122 86 L176 86 M122 110 L185 110" stroke="var(--p-accent)" stroke-width="6"/>' +
        '<path d="M108 52 Q64 84 52 134 L108 134 Z" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/>',
        '0.5,0.9',
      ),
      part('flag', '<path d="M116 20 Q138 22 156 30 L116 40 Z" fill="var(--p-primary)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.6"/>', '0.1,0.5'),
      part(
        'hull',
        '<path d="M30 142 Q120 152 210 140 L184 184 Q120 194 56 184 Z" fill="url(#ksb-hull)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>' +
        '<path d="M40 158 Q120 166 200 156" stroke="var(--p-accent)" stroke-width="6.5" fill="none"/>' +
        '<circle cx="90" cy="170" r="6" fill="#CFEFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>' +
        '<circle cx="120" cy="172" r="6" fill="#CFEFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>' +
        '<circle cx="150" cy="170" r="6" fill="#CFEFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>' +
        '<path d="M24 196 Q72 186 120 196 Q168 206 216 194" fill="none" stroke="#FFFFFF" stroke-width="4.5" opacity="0.82"/>',
        '0.5,0.85',
      ),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/cloud-puff',
    desc: 'Awan kartun empuk membulat dengan bayangan pastel dan garis luar biru tua tebal',
    idTags: ['awan', 'langit', 'cuaca', 'udara'],
    enTags: ['cloud', 'sky', 'weather', 'puff'],
    parts: [pSpec('cloud', [0.5, 0.6], 'bob')],
    aspect: 1.4, width: 224, height: 160,
    body: [
      '<defs><linearGradient id="kcp-body" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="76%" stop-color="#F2FAFF"/><stop offset="100%" stop-color="#CBE8FA"/></linearGradient></defs>',
      part('cloud', '<path d="M44 128 Q20 128 20 102 Q20 78 46 76 Q58 38 98 40 Q132 32 152 62 Q184 58 196 86 Q210 96 202 116 Q196 128 174 128 Z" fill="url(#kcp-body)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5.2"/><path d="M58 64 Q76 48 100 50" fill="none" stroke="#FFFFFF" stroke-width="5" opacity="0.9"/>', '0.5,0.6'),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/sun-smile',
    desc: 'Matahari tersenyum ceria dengan halo hangat, 12 kelopak sinar membulat, dan pipi merona',
    idTags: ['matahari', 'cahaya', 'senyum', 'siang', 'cerah'],
    enTags: ['sun', 'smile', 'light', 'bright', 'day'],
    parts: [pSpec('rays', [0.5, 0.5], 'spin'), pSpec('face', [0.5, 0.5], 'bob')],
    width: 220, height: 220, aspect: 1,
    body: [
      '<defs>' +
        '<radialGradient id="kss-halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFE66D" stop-opacity="0.65"/><stop offset="60%" stop-color="#FFD23F" stop-opacity="0.22"/><stop offset="100%" stop-color="#FFD23F" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="kss-orb" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#FFF7BA"/><stop offset="50%" stop-color="#FFD23F"/><stop offset="100%" stop-color="#F7941D"/></radialGradient>' +
      '</defs>',
      part(
        'rays',
        '<circle cx="110" cy="110" r="104" fill="url(#kss-halo)"/>' +
        '<g fill="#FFD23F" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.6">' +
          '<path d="M102 28 Q110 8 118 28 Z"/><path d="M102 192 Q110 212 118 192 Z"/>' +
          '<path d="M28 102 Q8 110 28 118 Z"/><path d="M192 102 Q212 110 192 118 Z"/>' +
          '<path d="M48 56 Q34 36 56 48 Z" fill="#FF9F38"/><path d="M172 56 Q186 36 164 48 Z" fill="#FF9F38"/>' +
          '<path d="M48 164 Q34 184 56 172 Z" fill="#FF9F38"/><path d="M172 164 Q186 184 164 172 Z" fill="#FF9F38"/>' +
          '<circle cx="68" cy="36" r="6" fill="#FFE66D"/><circle cx="152" cy="36" r="6" fill="#FFE66D"/>' +
          '<circle cx="68" cy="184" r="6" fill="#FFE66D"/><circle cx="152" cy="184" r="6" fill="#FFE66D"/>' +
        '</g>',
        '0.5,0.5',
      ),
      part(
        'face',
        '<circle cx="110" cy="110" r="56" fill="url(#kss-orb)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>' +
        '<path d="M74 86 A44 44 0 0 1 118 64" fill="none" stroke="#FFFFFF" stroke-width="4.5" opacity="0.8"/>' +
        '<ellipse cx="82" cy="116" rx="9" ry="5.5" fill="#FF7B9C" opacity="0.58"/>' +
        '<ellipse cx="138" cy="116" rx="9" ry="5.5" fill="#FF7B9C" opacity="0.58"/>' +
        '<circle cx="94" cy="102" r="6.5" fill="var(--p-outline, #1E1B4B)"/><circle cx="126" cy="102" r="6.5" fill="var(--p-outline, #1E1B4B)"/>' +
        '<circle cx="96" cy="100" r="2.3" fill="#FFFFFF"/><circle cx="128" cy="100" r="2.3" fill="#FFFFFF"/>' +
        '<path d="M96 122 Q110 136 124 122" fill="none" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.6"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
  makeProp('kids-cartoon', {
    id: 'kids/tree-oak',
    desc: 'Pohon rindang berdaun bulat hijau cerah bergoyang pelan',
    idTags: ['pohon', 'hutan', 'hijau', 'alam', 'taman'],
    enTags: ['tree', 'oak', 'forest', 'park', 'nature'],
    parts: [pSpec('trunk', [0.5, 0.95], 'bob'), pSpec('canopy', [0.5, 0.85], 'sway')],
    body: [
      part('trunk', '<rect x="86" y="106" width="28" height="72" rx="8" fill="#8C5230" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/>', '0.5,0.95'),
      part('canopy', '<circle cx="100" cy="68" r="42" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5.5"/><circle cx="64" cy="94" r="30" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><circle cx="136" cy="94" r="30" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="5"/><path d="M78 48 A26 26 0 0 1 112 42" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.45"/>', '0.5,0.85'),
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
      part('clouds', '<circle cx="38" cy="126" r="18" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/><circle cx="56" cy="130" r="14" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/><circle cx="182" cy="126" r="18" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/><circle cx="164" cy="130" r="14" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="4.5"/>', '0.5,0.8'),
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
      '<defs>' +
        '<radialGradient id="kb-sun" cx="18%" cy="22%" r="36%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.45"/><stop offset="100%" stop-color="var(--p-accent)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="kb-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-sea, #2E8BC0)"/><stop offset="100%" stop-color="var(--p-outline, #1E1B4B)" stop-opacity="0.72"/></linearGradient>' +
      '</defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#kb-sun)"/><circle cx="64" cy="52" r="24" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/><circle cx="56" cy="44" r="6" fill="var(--p-surface)" opacity="0.6"/><path d="M220 62 Q232 40 256 44 Q274 32 296 46 Q316 48 312 64 Z" fill="var(--p-surface)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/>', '0.5,0.3'),
      part('far', '<path d="M0 162 Q80 120 168 156 Q256 118 360 152 L360 198 L0 198 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/><path d="M12 158 Q80 128 156 154" fill="none" stroke="var(--p-surface)" stroke-width="3" opacity="0.35"/>', '0.5,0.8'),
      part('near', '<path d="M0 184 Q60 168 120 184 T240 184 T360 184 L360 240 L0 240 Z" fill="url(#kb-sea)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/><path d="M0 188 Q60 174 120 188 T240 188 T360 188" fill="none" stroke="var(--p-surface)" stroke-width="2.5" opacity="0.5"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeKit('kids-cartoon', {
    id: 'kids/meadow-park',
    desc: 'Taman rumput hijau bertumpuk bergaya buku cerita dengan awan empuk, pohon bulat, pagar kayu, dan bunga warna-warni',
    idTags: ['taman', 'rumput', 'padang', 'bukit', 'bermain', 'kit'],
    enTags: ['meadow', 'park', 'grass', 'hill', 'play', 'kit'],
    parts: [pSpec('sky', [0.5, 0.3], 'bob'), pSpec('far', [0.5, 0.85], 'bob'), pSpec('near', [0.5, 0.9], 'sway')],
    body: [
      '<defs>' +
        '<radialGradient id="kmp-glow" cx="82%" cy="20%" r="42%"><stop offset="0%" stop-color="#FFF5B8" stop-opacity="0.72"/><stop offset="100%" stop-color="#FFF5B8" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="kmp-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6DD192"/><stop offset="100%" stop-color="#3AA86D"/></linearGradient>' +
        '<linearGradient id="kmp-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#4CC97E"/><stop offset="62%" stop-color="var(--p-accent2)"/><stop offset="100%" stop-color="#1E7347"/></linearGradient>' +
      '</defs>',
      part(
        'sky',
        '<rect x="0" y="0" width="360" height="240" fill="url(#kmp-glow)"/>' +
        '<path d="M36 68 Q48 44 74 48 Q92 34 116 48 Q138 50 134 68 Z" fill="#FFFFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.2"/>' +
        '<path d="M236 82 Q246 62 270 64 Q286 52 306 66 Q324 68 320 82 Z" fill="#FFFFFF" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.2"/>',
        '0.5,0.3',
      ),
      part(
        'far',
        // Bukit hijau jauh + pepohonan bulat lembut
        '<path d="M0 162 Q110 112 226 154 Q306 174 360 144 L360 240 L0 240 Z" fill="url(#kmp-far)" stroke="var(--p-outline, #1E1B4B)" stroke-width="2.6"/>' +
        '<rect x="44" y="132" width="7" height="20" rx="2" fill="#8C5230"/><circle cx="48" cy="124" r="15" fill="#2E9E63" stroke="var(--p-outline, #1E1B4B)" stroke-width="2.5"/>' +
        '<rect x="298" y="130" width="7" height="22" rx="2" fill="#8C5230"/><circle cx="302" cy="120" r="16" fill="#2E9E63" stroke="var(--p-outline, #1E1B4B)" stroke-width="2.5"/>' +
        '<rect x="322" y="136" width="6" height="18" rx="2" fill="#8C5230"/><circle cx="325" cy="128" r="12" fill="#46BD7D" stroke="var(--p-outline, #1E1B4B)" stroke-width="2.2"/>',
        '0.5,0.85',
      ),
      part(
        'near',
        // Pagar taman putih + bukit depan subur dengan bunga kecil warna-warni
        '<g fill="#FFF9EC" stroke="var(--p-outline, #1E1B4B)" stroke-width="2">' +
          '<rect x="16" y="170" width="8" height="26" rx="2"/><rect x="36" y="166" width="8" height="26" rx="2"/><rect x="56" y="164" width="8" height="26" rx="2"/>' +
          '<rect x="12" y="176" width="56" height="5" rx="2"/>' +
        '</g>' +
        '<path d="M0 188 Q100 148 210 182 Q296 206 360 172 L360 240 L0 240 Z" fill="url(#kmp-near)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/>' +
        '<path d="M14 188 Q100 156 198 184" fill="none" stroke="#FFFFFF" stroke-width="3" opacity="0.45"/>' +
        // Bunga-bunga taman ceria
        '<circle cx="52" cy="204" r="4.5" fill="#FFFFFF"/><circle cx="52" cy="204" r="2" fill="#FFD23F"/>' +
        '<circle cx="118" cy="192" r="4.5" fill="#FF7B9C"/><circle cx="118" cy="192" r="2" fill="#FFD23F"/>' +
        '<circle cx="246" cy="208" r="4.5" fill="#FFD23F"/><circle cx="246" cy="208" r="2" fill="#FFFFFF"/>' +
        '<circle cx="312" cy="198" r="4.5" fill="#FFFFFF"/><circle cx="312" cy="198" r="2" fill="#FF5E5B"/>',
        '0.5,0.9',
      ),
    ].join(''),
  }),
  makeKit('kids-cartoon', {
    id: 'kids/starry-camp',
    desc: 'Perkemahan malam ramah anak dengan langit biru tenang, bintang besar, dan siluet pinus',
    idTags: ['kemah', 'malam', 'bintang', 'hutan', 'langit', 'kit'],
    enTags: ['camp', 'night', 'stars', 'forest', 'sky', 'kit'],
    parts: [pSpec('sky', [0.5, 0.4], 'flicker'), pSpec('trees', [0.5, 0.85], 'bob'), pSpec('ground', [0.5, 0.95], 'bob')],
    body: [
      '<defs><radialGradient id="kc-moon" cx="80%" cy="25%" r="36%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.4"/><stop offset="100%" stop-color="var(--p-accent)" stop-opacity="0"/></radialGradient></defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#kc-moon)"/><circle cx="72" cy="52" r="5" fill="var(--p-accent)"/><circle cx="196" cy="36" r="4" fill="var(--p-surface)"/><circle cx="136" cy="72" r="3" fill="var(--p-accent)"/><circle cx="290" cy="60" r="19" fill="var(--p-accent)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3"/>', '0.5,0.4'),
      part('trees', '<polygon points="24,188 58,104 92,188" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/><polygon points="74,188 100,126 126,188" fill="var(--p-accent2)" opacity="0.82"/><polygon points="270,188 306,100 342,188" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/>', '0.5,0.85'),
      part('ground', '<path d="M0 186 Q180 174 360 186 L360 240 L0 240 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #1E1B4B)" stroke-width="3.5"/>', '0.5,0.95'),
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
