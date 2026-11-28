import { makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';

export const KAWAII_PROPS = [
  makeProp('kawaii-explainer', {
    id: 'kawaii/moon',
    desc: 'Bulan krem-keemasan bercahaya lembut dengan kawah berdimensi, ring sorotan, dan kilau bintang siap ditempeli wajah ekspresif',
    idTags: ['bulan', 'langit', 'malam', 'luar-angkasa', 'sains', 'antariksa'],
    enTags: ['moon', 'night', 'space', 'science', 'celestial'],
    parts: [pSpec('glow', [0.5, 0.5], 'bob'), pSpec('moon-body', [0.5, 0.5], 'sway')],
    width: 240, height: 240, aspect: 1,
    body: [
      '<defs>' +
        '<radialGradient id="km-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFF0B8" stop-opacity="0.72"/><stop offset="52%" stop-color="var(--p-accent)" stop-opacity="0.24"/><stop offset="100%" stop-color="var(--p-accent)" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="km-body" cx="35%" cy="30%" r="68%"><stop offset="0%" stop-color="#FFFDF0"/><stop offset="48%" stop-color="#FDE9A8"/><stop offset="86%" stop-color="#F4C76A"/><stop offset="100%" stop-color="#E5A243"/></radialGradient>' +
        '<radialGradient id="km-crater" cx="38%" cy="35%" r="65%"><stop offset="0%" stop-color="#D99F45" stop-opacity="0.34"/><stop offset="100%" stop-color="#FDE9A8" stop-opacity="0.06"/></radialGradient>' +
      '</defs>',
      part(
        'glow',
        '<circle cx="120" cy="120" r="112" fill="url(#km-glow)"/>' +
        // Ring tangan sketsa merah-koral mengelilingi bulan (ciri khas explainer motion modern)
        '<path d="M120 34 C172 32 208 68 206 122 C204 176 168 208 118 206 C66 204 34 168 36 118 C38 66 74 36 126 35" fill="none" stroke="var(--p-primary)" stroke-width="3.6" opacity="0.78"/>' +
        '<path d="M192 48 L195 56 L203 59 L195 62 L192 70 L189 62 L181 59 L189 56 Z" fill="#FFFDF0" stroke="var(--p-outline, #2A2145)" stroke-width="1.6"/>' +
        '<circle cx="48" cy="184" r="4.5" fill="var(--p-accent2)" stroke="var(--p-outline, #2A2145)" stroke-width="1.8"/>' +
        '<circle cx="196" cy="180" r="3.5" fill="var(--p-accent)"/>',
        '0.5,0.5',
      ),
      part(
        'moon-body',
        '<circle cx="120" cy="120" r="68" fill="url(#km-body)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/>' +
        // Bayangan lengkung kanan bawah untuk volume bola
        '<path d="M164 68 A68 68 0 0 1 76 172 A74 74 0 0 0 164 68 Z" fill="#D58A36" opacity="0.24"/>' +
        // Kawah bulan berdimensi halus (posisinya di tepi agar wajah di tengah tetap super bersih)
        '<ellipse cx="80" cy="92" rx="11" ry="8" transform="rotate(-22 80 92)" fill="url(#km-crater)" stroke="#D1943C" stroke-width="1.2" opacity="0.75"/>' +
        '<ellipse cx="158" cy="144" rx="13" ry="10" transform="rotate(18 158 144)" fill="url(#km-crater)" stroke="#D1943C" stroke-width="1.2" opacity="0.75"/>' +
        '<circle cx="88" cy="156" r="7.5" fill="url(#km-crater)" stroke="#D1943C" stroke-width="1.1" opacity="0.7"/>' +
        '<circle cx="154" cy="86" r="6.5" fill="url(#km-crater)" stroke="#D1943C" stroke-width="1.1" opacity="0.65"/>' +
        // Kilau spekular halus di lengkung kiri atas
        '<path d="M74 82 A58 58 0 0 1 130 62" fill="none" stroke="#FFFFFF" stroke-width="5" opacity="0.82"/>' +
        '<circle cx="67" cy="96" r="3" fill="#FFFFFF" opacity="0.8"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/sun',
    desc: 'Matahari hangat dengan kelopak sinar membulat berdimensi yang berputar pelan',
    idTags: ['matahari', 'siang', 'panas', 'energi', 'cahaya'],
    enTags: ['sun', 'day', 'energy', 'light', 'warm'],
    parts: [pSpec('rays', [0.5, 0.5], 'spin'), pSpec('core', [0.5, 0.5], 'bob')],
    width: 220, height: 220, aspect: 1,
    body: [
      '<defs>' +
        '<radialGradient id="ksun-halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFE484" stop-opacity="0.65"/><stop offset="100%" stop-color="#FFE484" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="ksun-core" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#FFF8CC"/><stop offset="52%" stop-color="#FFD452"/><stop offset="100%" stop-color="#F09432"/></radialGradient>' +
      '</defs>',
      part(
        'rays',
        '<circle cx="110" cy="110" r="102" fill="url(#ksun-halo)"/>' +
        '<g stroke="var(--p-outline, #2A2145)" stroke-width="3.6">' +
          '<ellipse cx="110" cy="28" rx="10" ry="15" fill="var(--p-accent)"/><ellipse cx="110" cy="192" rx="10" ry="15" fill="var(--p-accent)"/>' +
          '<ellipse cx="28" cy="110" rx="15" ry="10" fill="var(--p-accent)"/><ellipse cx="192" cy="110" rx="15" ry="10" fill="var(--p-accent)"/>' +
          '<ellipse cx="52" cy="52" rx="10" ry="14" transform="rotate(-45 52 52)" fill="var(--p-primary)"/><ellipse cx="168" cy="52" rx="10" ry="14" transform="rotate(45 168 52)" fill="var(--p-primary)"/>' +
          '<ellipse cx="52" cy="168" rx="10" ry="14" transform="rotate(45 52 168)" fill="var(--p-primary)"/><ellipse cx="168" cy="168" rx="10" ry="14" transform="rotate(-45 168 168)" fill="var(--p-primary)"/>' +
        '</g>',
        '0.5,0.5',
      ),
      part('core', '<circle cx="110" cy="110" r="56" fill="url(#ksun-core)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M74 86 A46 46 0 0 1 118 64" fill="none" stroke="#FFFFFF" stroke-width="4.5" opacity="0.82"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/earth',
    desc: 'Planet Bumi imut berbenua mint, gradasi samudra cerah, dan awan mengitari garis edar',
    idTags: ['bumi', 'planet', 'dunia', 'alam', 'sains'],
    enTags: ['earth', 'planet', 'world', 'science', 'globe'],
    parts: [pSpec('globe', [0.5, 0.5], 'bob'), pSpec('cloud-orbit', [0.5, 0.5], 'sway')],
    width: 220, height: 220, aspect: 1,
    body: [
      '<defs>' +
        '<radialGradient id="ke-sea" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#B9E9FF"/><stop offset="55%" stop-color="#60B8EB"/><stop offset="100%" stop-color="#2F7BB8"/></radialGradient>' +
        '<linearGradient id="ke-land" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7DE0B8"/><stop offset="100%" stop-color="var(--p-accent2)"/></linearGradient>' +
      '</defs>',
      part('globe', '<circle cx="110" cy="110" r="68" fill="url(#ke-sea)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M62 84 Q88 64 102 88 Q118 110 88 128 Q56 116 62 84 Z" fill="url(#ke-land)" stroke="var(--p-outline, #2A2145)" stroke-width="3"/><path d="M126 84 Q156 76 160 116 Q142 146 118 130 Q112 106 126 84 Z" fill="url(#ke-land)" stroke="var(--p-outline, #2A2145)" stroke-width="3"/><path d="M154 64 A68 68 0 0 1 66 162 A74 74 0 0 0 154 64 Z" fill="#1C426B" opacity="0.24"/><path d="M68 80 A54 54 0 0 1 118 56" fill="none" stroke="#FFFFFF" stroke-width="4.5" opacity="0.72"/>', '0.5,0.5'),
      part('cloud-orbit', '<path d="M124 148 Q124 134 138 134 Q146 124 160 130 Q174 130 174 146 Q174 156 160 156 L136 156 Q124 156 124 148 Z" fill="#FFFFFF" stroke="var(--p-outline, #2A2145)" stroke-width="3.2"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/planet-ring',
    desc: 'Planet bercincin pastel miring untuk fakta astronomi',
    idTags: ['planet', 'saturnus', 'cincin', 'angkasa', 'astronomi'],
    enTags: ['planet', 'saturn', 'ring', 'space', 'astronomy'],
    parts: [pSpec('sphere', [0.5, 0.5], 'bob'), pSpec('ring', [0.5, 0.5], 'sway')],
    body: [
      '<defs><radialGradient id="kpr-body" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#FF9B7E"/><stop offset="60%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#8A2D18"/></radialGradient></defs>',
      part('sphere', '<circle cx="100" cy="100" r="48" fill="url(#kpr-body)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M68 82 A38 38 0 0 1 104 62" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.65"/>', '0.5,0.5'),
      part('ring', '<ellipse cx="100" cy="104" rx="84" ry="22" transform="rotate(-18 100 104)" fill="none" stroke="var(--p-accent)" stroke-width="11"/><ellipse cx="100" cy="104" rx="84" ry="22" transform="rotate(-18 100 104)" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="3.5"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/rocket',
    desc: 'Roket mini mungil bergradasi rapi siap meluncur dengan api pendorong berkedip',
    idTags: ['roket', 'angkasa', 'cepat', 'peluncuran', 'sains'],
    enTags: ['rocket', 'space', 'launch', 'fast', 'science'],
    parts: [pSpec('hull', [0.5, 0.6], 'bob'), pSpec('flame', [0.5, 0.1], 'flicker')],
    body: [
      '<defs>' +
        '<linearGradient id="kr-hull" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#FFFFFF"/><stop offset="68%" stop-color="#F3ECE3"/><stop offset="100%" stop-color="#D7C8BA"/></linearGradient>' +
        '<radialGradient id="kr-glass" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#E4F7FF"/><stop offset="55%" stop-color="#76CBF5"/><stop offset="100%" stop-color="#357AB8"/></radialGradient>' +
      '</defs>',
      part('flame', '<path d="M82 142 Q100 192 118 142 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="3.6"/><path d="M90 142 Q100 172 110 142 Z" fill="#FFF7CC"/>', '0.5,0.1'),
      part('hull', '<path d="M68 112 Q46 126 44 150 L74 142 Z" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><path d="M132 112 Q154 126 156 150 L126 142 Z" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><path d="M100 20 Q138 62 128 142 L72 142 Q62 62 100 20 Z" fill="url(#kr-hull)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M82 48 Q100 54 118 48 Q112 32 100 20 Q88 32 82 48 Z" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="3.5"/><circle cx="100" cy="86" r="19" fill="url(#kr-glass)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><path d="M90 78 A11 11 0 0 1 104 72" fill="none" stroke="#FFFFFF" stroke-width="3.2" opacity="0.85"/><rect x="78" y="136" width="44" height="10" rx="4" fill="var(--p-outline, #2A2145)"/>', '0.5,0.6'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/cat-cup',
    desc: 'Cangkir minuman hangat bertelinga kucing dengan uap menari lembut',
    idTags: ['kopi', 'cangkir', 'kucing', 'minuman', 'santai'],
    enTags: ['coffee', 'cup', 'mug', 'cat', 'cozy'],
    parts: [pSpec('cup', [0.5, 0.8], 'bob'), pSpec('steam', [0.5, 0.9], 'sway')],
    body: [
      part('steam', '<path d="M82 54 Q74 38 86 26" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><path d="M116 54 Q124 38 112 26" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="4"/>', '0.5,0.9'),
      part('cup', '<path d="M144 92 Q172 92 172 118 Q172 142 144 142" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="8"/><polygon points="64,76 74,50 92,76" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><polygon points="136,76 126,50 108,76" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><rect x="52" y="76" width="96" height="82" rx="22" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/>', '0.5,0.8'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/boba-tea',
    desc: 'Gelas boba susu manis dengan sedotan dan mutiara tapioka di dasar',
    idTags: ['boba', 'minuman', 'teh', 'manis', 'jajan'],
    enTags: ['boba', 'tea', 'drink', 'sweet', 'milk-tea'],
    parts: [pSpec('straw', [0.5, 0.9], 'sway'), pSpec('cup', [0.5, 0.7], 'bob')],
    body: [
      part('straw', '<rect x="94" y="20" width="14" height="58" rx="6" transform="rotate(10 100 60)" fill="var(--p-accent2)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/>', '0.5,0.9'),
      part('cup', '<polygon points="62,64 138,64 128,168 72,168" fill="var(--p-bg2)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="54" y="54" width="92" height="16" rx="8" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><circle cx="84" cy="152" r="7" fill="var(--p-outline, #2A2145)"/><circle cx="102" cy="156" r="7" fill="var(--p-outline, #2A2145)"/><circle cx="118" cy="150" r="7" fill="var(--p-outline, #2A2145)"/>', '0.5,0.7'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/brain',
    desc: 'Otak merah muda cerah berlipatan halus melambangkan berpikir, ide, dan psikologi',
    idTags: ['otak', 'pikiran', 'ide', 'belajar', 'psikologi', 'pintar'],
    enTags: ['brain', 'mind', 'thinking', 'idea', 'psychology'],
    parts: [pSpec('brain', [0.5, 0.6], 'bob')],
    body: [
      '<defs><radialGradient id="kb-pink" cx="38%" cy="32%" r="70%"><stop offset="0%" stop-color="#FFB7C5"/><stop offset="55%" stop-color="#F27C96"/><stop offset="100%" stop-color="#C84E6B"/></radialGradient></defs>',
      part('brain', '<path d="M52 108 Q34 86 52 64 Q66 40 100 46 Q134 40 148 64 Q166 86 148 108 Q154 138 124 148 Q100 156 76 148 Q46 138 52 108 Z" fill="url(#kb-pink)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M100 50 L100 146" stroke="var(--p-outline, #2A2145)" stroke-width="3" opacity="0.48"/><path d="M64 82 Q78 72 88 86 M64 114 Q78 104 90 116 M136 82 Q122 72 112 86 M136 114 Q122 104 110 116" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="3" opacity="0.45"/><path d="M66 66 Q80 56 92 64" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="0.72"/>', '0.5,0.6'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/lightbulb',
    desc: 'Bola lampu ide menyala dengan pancaran sinar kecil',
    idTags: ['lampu', 'ide', 'solusi', 'kreatif', 'listrik'],
    enTags: ['lightbulb', 'idea', 'bright', 'creative', 'electric'],
    parts: [pSpec('rays', [0.5, 0.5], 'flicker'), pSpec('bulb', [0.5, 0.8], 'bob')],
    body: [
      part('rays', '<line x1="100" y1="14" x2="100" y2="28" stroke="var(--p-accent)" stroke-width="6"/><line x1="36" y1="44" x2="48" y2="54" stroke="var(--p-accent)" stroke-width="6"/><line x1="164" y1="44" x2="152" y2="54" stroke="var(--p-accent)" stroke-width="6"/>', '0.5,0.5'),
      part('bulb', '<path d="M62 84 A38 38 0 1 1 138 84 Q138 112 120 128 L80 128 Q62 112 62 84 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="82" y="130" width="36" height="24" rx="8" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><rect x="88" y="154" width="24" height="10" rx="5" fill="var(--p-accent2)"/>', '0.5,0.8'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/clock',
    desc: 'Jam weker meja bulat dengan dua lonceng dan jarum berputar',
    idTags: ['jam', 'waktu', 'alarm', 'disiplin', 'pagi'],
    enTags: ['clock', 'alarm', 'time', 'morning', 'schedule'],
    parts: [pSpec('bells', [0.5, 0.5], 'bob'), pSpec('hand', [0.5, 0.5], 'spin')],
    body: [
      part('bells', '<circle cx="58" cy="46" r="18" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><circle cx="142" cy="46" r="18" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><circle cx="100" cy="108" r="58" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/>', '0.5,0.5'),
      part('hand', '<line x1="100" y1="108" x2="100" y2="72" stroke="var(--p-primary)" stroke-width="6"/><line x1="100" y1="108" x2="128" y2="108" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><circle cx="100" cy="108" r="7" fill="var(--p-outline, #2A2145)"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/magnifying-glass',
    desc: 'Kaca pembesar penelitian berlensa biru bening',
    idTags: ['kaca', 'pembesar', 'cari', 'fakta', 'riset', 'detektif'],
    enTags: ['magnifying', 'glass', 'search', 'research', 'clue'],
    parts: [pSpec('lens', [0.4, 0.4], 'sway')],
    body: part('lens', '<line x1="126" y1="126" x2="168" y2="168" stroke="var(--p-primary)" stroke-width="18"/><line x1="126" y1="126" x2="168" y2="168" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><circle cx="88" cy="88" r="52" fill="var(--p-sky, #9CD6F7)" stroke="var(--p-outline, #2A2145)" stroke-width="6"/><path d="M64 68 Q78 56 96 62" fill="none" stroke="var(--p-surface)" stroke-width="5"/>', '0.4,0.4'),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/telescope',
    desc: 'Teleskop bintang berwarna pastel untuk mengamati bulan dan langit malam',
    idTags: ['teleskop', 'bintang', 'bulan', 'mengamati', 'sains'],
    enTags: ['telescope', 'stars', 'moon', 'observe', 'astronomy'],
    parts: [pSpec('tripod', [0.5, 0.9], 'bob'), pSpec('tube', [0.45, 0.55], 'sway')],
    body: [
      part('tripod', '<line x1="100" y1="104" x2="62" y2="174" stroke="var(--p-outline, #2A2145)" stroke-width="7"/><line x1="100" y1="104" x2="138" y2="174" stroke="var(--p-outline, #2A2145)" stroke-width="7"/><line x1="100" y1="104" x2="100" y2="174" stroke="var(--p-primary)" stroke-width="6"/>', '0.5,0.9'),
      part('tube', '<g transform="rotate(-24 100 84)"><rect x="46" y="64" width="108" height="36" rx="10" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="74" y="64" width="14" height="36" fill="var(--p-accent2)" stroke="var(--p-outline, #2A2145)" stroke-width="3"/><rect x="138" y="58" width="22" height="48" rx="8" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/></g>', '0.45,0.55'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/cloud-dream',
    desc: 'Awan empuk lembut mengembang untuk elemen atmosfer atau dialog',
    idTags: ['awan', 'langit', 'mimpi', 'cuaca', 'lembut'],
    enTags: ['cloud', 'sky', 'dream', 'weather', 'fluffy'],
    parts: [pSpec('cloud', [0.5, 0.6], 'bob')],
    aspect: 1.35, width: 230, height: 170,
    body: part('cloud', '<path d="M46 130 Q24 130 24 108 Q24 88 46 86 Q56 54 90 54 Q118 46 140 68 Q170 64 182 88 Q204 92 204 112 Q204 130 180 130 Z" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><path d="M36 124 L192 124" stroke="var(--p-bg2)" stroke-width="6" opacity="0.7"/>', '0.5,0.6'),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/star-buddy',
    desc: 'Bintang lima sudut membulat lembut dengan kilau pastel dan pipi merona ceria',
    idTags: ['bintang', 'poin', 'hadiah', 'sukses', 'langit'],
    enTags: ['star', 'buddy', 'highlight', 'badge', 'sky'],
    parts: [pSpec('star', [0.5, 0.5], 'bob')],
    width: 220, height: 220, aspect: 1,
    body: [
      '<defs>' +
        '<radialGradient id="kst-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFE680" stop-opacity="0.55"/><stop offset="100%" stop-color="#FFE680" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="kst-body" cx="38%" cy="32%" r="70%"><stop offset="0%" stop-color="#FFF7BE"/><stop offset="52%" stop-color="#FFD65A"/><stop offset="100%" stop-color="#F29F33"/></radialGradient>' +
      '</defs>',
      part(
        'star',
        '<circle cx="110" cy="110" r="98" fill="url(#kst-glow)"/>' +
        // Bentuk bintang membulat organik (bukan poligon tajam kaku)
        '<path d="M110 26 C118 26 128 66 135 72 C142 78 184 78 186 86 C188 94 156 118 154 127 C152 136 164 176 157 181 C150 186 118 164 110 164 C102 164 70 186 63 181 C56 176 68 136 66 127 C64 118 32 94 34 86 C36 78 78 78 85 72 C92 66 102 26 110 26 Z" fill="url(#kst-body)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/>' +
        // Kilau atas + wajah mini imut
        '<ellipse cx="94" cy="74" rx="11" ry="5.5" transform="rotate(-24 94 74)" fill="#FFFFFF" opacity="0.72"/>' +
        '<circle cx="94" cy="110" r="4.8" fill="var(--p-outline, #2A2145)"/><circle cx="126" cy="110" r="4.8" fill="var(--p-outline, #2A2145)"/>' +
        '<circle cx="95.5" cy="108.5" r="1.8" fill="#FFFFFF"/><circle cx="127.5" cy="108.5" r="1.8" fill="#FFFFFF"/>' +
        '<ellipse cx="81" cy="120" rx="7" ry="4.2" fill="#FF8FA3" opacity="0.65"/><ellipse cx="139" cy="120" rx="7" ry="4.2" fill="#FF8FA3" opacity="0.65"/>' +
        '<path d="M103 121 Q110 128 117 121" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="3.4"/>' +
        '<circle cx="44" cy="46" r="4" fill="var(--p-accent2)"/><circle cx="182" cy="158" r="3.5" fill="var(--p-primary)"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/book-open',
    desc: 'Buku catatan terbuka berhalaman lembut yang siap membalik',
    idTags: ['buku', 'baca', 'belajar', 'cerita', 'edukasi'],
    enTags: ['book', 'study', 'read', 'learning', 'education'],
    parts: [pSpec('cover', [0.5, 0.8], 'bob'), pSpec('page', [0.5, 0.9], 'flap')],
    body: [
      part('cover', '<path d="M28 56 Q64 46 100 60 Q136 46 172 56 L172 152 Q136 140 100 154 Q64 140 28 152 Z" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="24" y="146" width="152" height="14" rx="6" fill="var(--p-accent2)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/>', '0.5,0.8'),
      part('page', '<path d="M100 60 Q126 38 156 48 L156 140 Q126 130 100 150 Z" fill="var(--p-bg2)" stroke="var(--p-outline, #2A2145)" stroke-width="3.5"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/backpack',
    desc: 'Tas sekolah mungil berwarna cerah untuk topik pendidikan',
    idTags: ['tas', 'sekolah', 'belajar', 'ransel', 'perjalanan'],
    enTags: ['backpack', 'school', 'bag', 'education', 'travel'],
    parts: [pSpec('bag', [0.5, 0.8], 'bob'), pSpec('flap', [0.5, 0.2], 'sway')],
    body: [
      part('bag', '<rect x="52" y="54" width="96" height="114" rx="24" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="68" y="106" width="64" height="44" rx="12" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/>', '0.5,0.8'),
      part('flap', '<path d="M52 78 Q100 104 148 78 L144 54 Q100 44 56 54 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/>', '0.5,0.2'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/camera-mini',
    desc: 'Kamera foto saku lucu dengan kilat cahaya',
    idTags: ['kamera', 'foto', 'video', 'rekam', 'lensa'],
    enTags: ['camera', 'photo', 'lens', 'record', 'flash'],
    parts: [pSpec('body', [0.5, 0.6], 'bob'), pSpec('flash', [0.5, 0.5], 'flicker')],
    body: [
      part('body', '<rect x="34" y="64" width="132" height="92" rx="18" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="54" y="46" width="40" height="18" rx="6" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><circle cx="100" cy="110" r="28" fill="var(--p-sky, #9CD6F7)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/>', '0.5,0.6'),
      part('flash', '<circle cx="144" cy="84" r="9" fill="var(--p-accent)"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/rainbow-arc',
    desc: 'Pelangi tiga pita warna pastel melengkung manis',
    idTags: ['pelangi', 'warna', 'cahaya', 'hujan', 'langit'],
    enTags: ['rainbow', 'colors', 'light', 'sky', 'pastel'],
    parts: [pSpec('arc', [0.5, 0.85], 'bob')],
    aspect: 1.4, width: 220, height: 160,
    body: part('arc', '<path d="M30 138 A80 80 0 0 1 190 138" fill="none" stroke="var(--p-primary)" stroke-width="18"/><path d="M48 138 A62 62 0 0 1 172 138" fill="none" stroke="var(--p-accent)" stroke-width="18"/><path d="M66 138 A44 44 0 0 1 154 138" fill="none" stroke="var(--p-accent2)" stroke-width="18"/>', '0.5,0.85'),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/leaf-sprout',
    desc: 'Tunas daun hijau tumbuh melambangkan ekologi dan pertumbuhan',
    idTags: ['daun', 'tanaman', 'tumbuh', 'hijau', 'alam'],
    enTags: ['leaf', 'sprout', 'plant', 'grow', 'nature'],
    parts: [pSpec('stem', [0.5, 0.95], 'bob'), pSpec('leaves', [0.5, 0.85], 'sway')],
    body: [
      part('stem', '<path d="M100 172 Q98 118 100 84" stroke="var(--p-accent2)" stroke-width="9" fill="none"/>', '0.5,0.95'),
      part('leaves', '<path d="M100 94 Q54 44 40 84 Q56 112 100 94 Z" fill="var(--p-accent2)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/><path d="M100 108 Q146 58 160 98 Q144 126 100 108 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="4.5"/>', '0.5,0.85'),
    ].join(''),
  }),
  makeProp('kawaii-explainer', {
    id: 'kawaii/bell-chime',
    desc: 'Lonceng kecil notifikasi/fakta penting yang berayun pelan',
    idTags: ['lonceng', 'ingat', 'penting', 'suara', 'bunyi'],
    enTags: ['bell', 'chime', 'alert', 'important', 'sound'],
    parts: [pSpec('bell', [0.5, 0.15], 'sway')],
    body: part('bell', '<path d="M58 134 Q60 54 100 50 Q140 54 142 134 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><rect x="48" y="130" width="104" height="16" rx="8" fill="var(--p-primary)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><circle cx="100" cy="156" r="11" fill="var(--p-outline, #2A2145)"/>', '0.5,0.15'),
  }),
];

export const KAWAII_KITS = [
  makeKit('kawaii-explainer', {
    id: 'kawaii/space-pastel',
    desc: 'Latar perjalanan senja-malam bercerita: gunung bersalju pastel, rumah berjendela hangat, pepohonan pinus, tiang kabel, dan mobil merah melaju di jalan raya',
    idTags: ['angkasa', 'langit', 'bulan', 'bintang', 'malam', 'kit'],
    enTags: ['space', 'pastel', 'sky', 'moon', 'stars', 'kit'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('clouds', [0.5, 0.7], 'sway'), pSpec('near', [0.5, 0.9], 'bob')],
    body: [
      '<defs>' +
        '<radialGradient id="ks-neb1" cx="26%" cy="22%" r="44%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.34"/><stop offset="100%" stop-color="var(--p-accent)" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="ks-neb2" cx="78%" cy="30%" r="42%"><stop offset="0%" stop-color="var(--p-accent2)" stop-opacity="0.24"/><stop offset="100%" stop-color="var(--p-accent2)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="ks-mtn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6B6D9A" stop-opacity="0.58"/><stop offset="100%" stop-color="#3C3E68" stop-opacity="0.72"/></linearGradient>' +
        '<linearGradient id="ks-headlight" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#FFE680" stop-opacity="0.75"/><stop offset="100%" stop-color="#FFE680" stop-opacity="0"/></linearGradient>' +
      '</defs>',
      part(
        'sky',
        '<rect x="0" y="0" width="360" height="240" fill="url(#ks-neb1)"/>' +
        '<rect x="0" y="0" width="360" height="240" fill="url(#ks-neb2)"/>' +
        '<ellipse cx="180" cy="96" rx="164" ry="38" transform="rotate(-8 180 96)" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="1.3" stroke-dasharray="5 7" opacity="0.2"/>' +
        '<path d="M56 36 L58 42 L64 44 L58 46 L56 52 L54 46 L48 44 L54 42 Z" fill="var(--p-accent)" opacity="0.85"/>' +
        '<path d="M306 44 L308 49 L313 51 L308 53 L306 58 L304 53 L299 51 L304 49 Z" fill="var(--p-accent)" opacity="0.8"/>' +
        '<circle cx="136" cy="30" r="2.5" fill="var(--p-primary)" opacity="0.55"/><circle cx="234" cy="38" r="3" fill="var(--p-accent2)" opacity="0.7"/>',
        '0.5,0.5',
      ),
      part(
        'clouds',
        // Pegunungan berlapis berpuncak salju lembut + awan senja
        '<path d="M-8 192 L58 122 L126 192 Z M108 192 L192 108 L272 192 Z M234 192 L308 126 L372 192 Z" fill="url(#ks-mtn)"/>' +
        '<polygon points="58,122 72,138 62,135 58,142 46,136" fill="#FFFDF5" opacity="0.75"/>' +
        '<polygon points="192,108 210,128 196,124 192,133 176,126" fill="#FFFDF5" opacity="0.8"/>' +
        '<polygon points="308,126 322,141 312,138 308,145 296,140" fill="#FFFDF5" opacity="0.72"/>' +
        '<path d="M12 114 Q28 98 52 104 Q66 94 84 106 Q98 108 94 118 L12 118 Z" fill="#FFFFFF" opacity="0.68"/>' +
        '<path d="M254 104 Q270 88 296 94 Q312 84 330 96 Q344 98 340 108 L254 108 Z" fill="#FFFFFF" opacity="0.62"/>',
        '0.5,0.7',
      ),
      part(
        'near',
        // Rumah-rumah mungil berjendela kuning hangat + pepohonan pinus & pohon bulat
        '<rect x="34" y="166" width="32" height="28" fill="#3B3E68"/><polygon points="29,166 50,150 71,166" fill="#2A2145"/>' +
        '<rect x="41" y="174" width="7" height="7" rx="1" fill="#FFE066"/><rect x="53" y="174" width="7" height="7" rx="1" fill="#FFE066"/>' +
        '<rect x="278" y="164" width="36" height="30" fill="#3B3E68"/><polygon points="273,164 296,147 319,164" fill="#2A2145"/>' +
        '<rect x="286" y="172" width="8" height="8" rx="1" fill="#FFE066"/><rect x="299" y="172" width="8" height="8" rx="1" fill="#FFE066"/>' +
        // Pohon pinus berlapis & pohon bulat hijau
        '<polygon points="88,192 102,150 116,192" fill="#2E7D68"/><polygon points="91,174 102,142 113,174" fill="#3D9A82"/>' +
        '<polygon points="122,192 134,158 146,192" fill="#256756"/><polygon points="242,192 256,150 270,192" fill="#2E7D68"/><polygon points="246,174 256,144 266,174" fill="#3D9A82"/>' +
        '<line x1="224" y1="172" x2="224" y2="194" stroke="#5A3F2B" stroke-width="3"/><circle cx="224" cy="166" r="11" fill="#48B5A0"/>' +
        // Tiang kayu listrik & kabel melengkung halus
        '<line x1="20" y1="144" x2="20" y2="194" stroke="#6E4E34" stroke-width="2.6"/><line x1="12" y1="150" x2="28" y2="150" stroke="#6E4E34" stroke-width="2"/>' +
        '<line x1="176" y1="142" x2="176" y2="194" stroke="#6E4E34" stroke-width="2.6"/><line x1="168" y1="148" x2="184" y2="148" stroke="#6E4E34" stroke-width="2"/>' +
        '<line x1="336" y1="144" x2="336" y2="194" stroke="#6E4E34" stroke-width="2.6"/><line x1="328" y1="150" x2="344" y2="150" stroke="#6E4E34" stroke-width="2"/>' +
        '<path d="M20 150 Q98 164 176 148 Q256 164 336 150" fill="none" stroke="#2A2145" stroke-width="1" opacity="0.45"/>' +
        // Jalan aspal + garis putih putus-putus
        '<rect x="0" y="192" width="360" height="48" fill="#272643"/>' +
        '<rect x="0" y="192" width="360" height="3" fill="#46456B"/>' +
        '<line x1="0" y1="216" x2="360" y2="216" stroke="#FFF7EC" stroke-width="2.6" stroke-dasharray="18 16" opacity="0.82"/>' +
        // Mobil merah kecil melaju + sorotan lampu depan kuning hangat (ikon cerita bulan mengikuti kita!)
        '<polygon points="212,205 276,196 276,222 212,213" fill="url(#ks-headlight)"/>' +
        '<path d="M138 208 L148 194 Q152 190 162 190 L184 190 Q192 190 198 198 L210 201 Q216 203 216 211 L216 216 L136 216 Z" fill="var(--p-primary)" stroke="#2A2145" stroke-width="2"/>' +
        '<path d="M152 200 L158 193 L172 193 L172 200 Z M176 200 L176 193 L187 193 L194 200 Z" fill="#1F2442"/>' +
        '<circle cx="164" cy="197" r="3" fill="#FFE6CC"/>' +
        '<circle cx="154" cy="216" r="7.5" fill="#1C1A30" stroke="#FFF7EC" stroke-width="1.6"/><circle cx="154" cy="216" r="3" fill="#FFF7EC"/>' +
        '<circle cx="198" cy="216" r="7.5" fill="#1C1A30" stroke="#FFF7EC" stroke-width="1.6"/><circle cx="198" cy="216" r="3" fill="#FFF7EC"/>' +
        '<circle cx="214" cy="208" r="2.6" fill="#FFE680"/>',
        '0.5,0.9',
      ),
    ].join(''),
  }),
  makeKit('kawaii-explainer', {
    id: 'kawaii/hill-meadow',
    desc: 'Perbukitan pastel cerah berlapis dengan awan empuk dan lembah hijau mint',
    idTags: ['bukit', 'alam', 'langit', 'awan', 'padang', 'kit'],
    enTags: ['hill', 'meadow', 'pastel', 'clouds', 'nature', 'kit'],
    parts: [pSpec('sky', [0.5, 0.3], 'bob'), pSpec('far', [0.5, 0.85], 'bob'), pSpec('near', [0.5, 0.9], 'sway')],
    body: [
      '<defs>' +
        '<linearGradient id="kh-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-accent2)" stop-opacity="0.7"/><stop offset="100%" stop-color="var(--p-bg2)"/></linearGradient>' +
        '<linearGradient id="kh-near" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-accent2)"/><stop offset="100%" stop-color="var(--p-primary)" stop-opacity="0.3"/></linearGradient>' +
      '</defs>',
      part('sky', '<circle cx="72" cy="48" r="22" fill="var(--p-accent)" opacity="0.45"/><circle cx="72" cy="48" r="14" fill="var(--p-surface)" opacity="0.9"/><path d="M214 66 Q226 44 252 48 Q270 36 292 50 Q314 52 310 68 Z" fill="var(--p-surface)" opacity="0.9"/>', '0.5,0.3'),
      part('far', '<path d="M0 164 Q90 116 180 156 Q270 114 360 158 L360 240 L0 240 Z" fill="url(#kh-far)"/>', '0.5,0.85'),
      part('near', '<path d="M0 192 Q110 150 210 186 Q290 210 360 174 L360 240 L0 240 Z" fill="url(#kh-near)"/><path d="M0 192 Q110 150 210 186 Q290 210 360 174" fill="none" stroke="var(--p-surface)" stroke-width="2.5" opacity="0.65"/>', '0.5,0.9'),
    ].join(''),
  }),
];

export const KAWAII_ORNAMENTS = [
  makeOrnament('kawaii-explainer', {
    id: 'kawaii/label-tag',
    desc: 'Tag pita stiker kertas dengan tali peniti untuk callout fakta ringkas',
    idTags: ['tag', 'stiker', 'label', 'fakta', 'ornamen'],
    enTags: ['tag', 'label', 'sticker', 'callout', 'ornament'],
    parts: [pSpec('ornament', [0.15, 0.5], 'sway')],
    body: part('ornament', '<polygon points="24,80 56,42 216,42 216,118 56,118" fill="var(--p-surface)" stroke="var(--p-outline, #2A2145)" stroke-width="5"/><circle cx="60" cy="80" r="8" fill="var(--p-primary)"/>', '0.15,0.5'),
  }),
  makeOrnament('kawaii-explainer', {
    id: 'kawaii/sparkle-burst',
    desc: 'Percikan kilau empat sudut gaya kawaii untuk aksen kata kunci',
    idTags: ['kilau', 'bintang', 'aksen', 'sparks', 'ornamen'],
    enTags: ['sparkle', 'glint', 'burst', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'flicker')],
    body: part('ornament', '<path d="M120 26 Q128 72 174 80 Q128 88 120 134 Q112 88 66 80 Q112 72 120 26 Z" fill="var(--p-accent)" stroke="var(--p-outline, #2A2145)" stroke-width="4"/><circle cx="48" cy="46" r="8" fill="var(--p-primary)"/><circle cx="190" cy="116" r="6" fill="var(--p-accent2)"/>', '0.5,0.5'),
  }),
  makeOrnament('kawaii-explainer', {
    id: 'kawaii/doodle-frame',
    desc: 'Bingkai garis putus-putus membulat bergaya buku sketsa',
    idTags: ['bingkai', 'sketsa', 'doodle', 'garis', 'ornamen'],
    enTags: ['frame', 'doodle', 'sketch', 'border', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'bob')],
    body: part('ornament', '<rect x="18" y="18" width="204" height="124" rx="22" fill="none" stroke="var(--p-outline, #2A2145)" stroke-width="4.5" stroke-dasharray="14 10"/>', '0.5,0.5'),
  }),
];
