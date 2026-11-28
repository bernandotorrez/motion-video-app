import { makeKit, makeOrnament, makeProp, part, pSpec } from '../_svg/svgHelpers';

export const CINE_PROPS = [
  makeProp('cinematic-story', {
    id: 'cine/jong-ship',
    desc: 'Kapal layar jong Nusantara megah dengan dua layar anyaman berukir surya, lambung berpola emas, dan panji kerajaan',
    idTags: ['kapal', 'jong', 'layar', 'laut', 'pelayaran', 'nusantara', 'maritim'],
    enTags: ['ship', 'jong', 'sail', 'boat', 'ocean', 'voyage', 'maritime'],
    parts: [pSpec('hull', [0.5, 0.85], 'bob'), pSpec('sail-front', [0.5, 0.9], 'sway'), pSpec('sail-back', [0.5, 0.9], 'sway'), pSpec('flag', [0.1, 0.5], 'flap')],
    aspect: 340 / 320, width: 340, height: 320,
    body: [
      '<defs>' +
        '<linearGradient id="cj-sail-f" x1="0" y1="0" x2="1" y2="0.85"><stop offset="0%" stop-color="#A6653B"/><stop offset="48%" stop-color="#7B4322"/><stop offset="84%" stop-color="#532B14"/><stop offset="100%" stop-color="#3A1D0D"/></linearGradient>' +
        '<linearGradient id="cj-sail-b" x1="0" y1="0" x2="1" y2="0.85"><stop offset="0%" stop-color="#8A522F"/><stop offset="60%" stop-color="#5E3319"/><stop offset="100%" stop-color="#381C0C"/></linearGradient>' +
        '<linearGradient id="cj-hull" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#3B2314"/><stop offset="45%" stop-color="#1E1826"/><stop offset="100%" stop-color="#0A101E"/></linearGradient>' +
        '<linearGradient id="cj-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFF2BE"/><stop offset="45%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#9A7018"/></linearGradient>' +
        '<linearGradient id="cj-flag" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#9E1F24"/><stop offset="60%" stop-color="#C8332B"/><stop offset="100%" stop-color="var(--p-accent)"/></linearGradient>' +
        '<radialGradient id="cj-glow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFD479" stop-opacity="0.72"/><stop offset="100%" stop-color="#FFD479" stop-opacity="0"/></radialGradient>' +
      '</defs>',
      // Layar buritan (belakang) bertekstur anyaman + bambu penguat + jahitan putih bergaya manuskrip Sriwijaya
      part(
        'sail-back',
        '<path d="M58 102 Q96 86 134 84 Q146 142 138 206 Q98 214 54 202 Q66 154 58 102 Z" fill="url(#cj-sail-b)" stroke="var(--p-ink)" stroke-width="2"/>' +
        '<path d="M64 107 Q98 93 129 91 Q139 144 132 200 Q98 207 61 196 Q72 152 64 107 Z" fill="none" stroke="var(--p-ink)" stroke-width="1.1" stroke-dasharray="5 3" opacity="0.65"/>' +
        '<path d="M74 96 Q79 148 73 203 M92 91 Q98 148 92 206 M110 88 Q116 148 111 206 M124 86 Q131 146 126 204" fill="none" stroke="#361A0A" stroke-width="1.3" opacity="0.55"/>' +
        '<path d="M60 128 Q98 118 139 122 M62 154 Q100 146 140 150 M59 180 Q98 174 139 178" fill="none" stroke="var(--p-ink)" stroke-width="1.8" opacity="0.78"/>' +
        '<line x1="96" y1="68" x2="94" y2="218" stroke="url(#cj-gold)" stroke-width="4.2"/>' +
        '<line x1="96" y1="74" x2="40" y2="206" stroke="var(--p-ink)" stroke-width="1.2" opacity="0.55"/>' +
        '<line x1="96" y1="74" x2="152" y2="212" stroke="var(--p-ink)" stroke-width="1" opacity="0.4"/>',
        '0.5,0.9',
      ),
      // Layar utama depan: megah melengkung dengan anyaman kayu, lambang teratai/surya, dan tali temali silang
      part(
        'sail-front',
        '<path d="M138 66 Q196 52 246 66 Q266 138 242 212 Q192 224 132 210 Q148 136 138 66 Z" fill="url(#cj-sail-f)" stroke="var(--p-ink)" stroke-width="2.4"/>' +
        '<path d="M145 73 Q196 60 239 73 Q257 140 235 204 Q192 215 140 203 Q155 136 145 73 Z" fill="none" stroke="var(--p-ink)" stroke-width="1.2" stroke-dasharray="6 3.5" opacity="0.72"/>' +
        '<path d="M158 66 Q167 136 156 210 M176 62 Q186 136 176 213 M196 60 Q207 136 197 215 M216 62 Q228 138 217 214 M234 66 Q246 138 234 210" fill="none" stroke="#361909" stroke-width="1.5" opacity="0.5"/>' +
        '<path d="M214 64 Q256 128 240 210 L214 214 Q230 138 214 64 Z" fill="#1C0C04" opacity="0.28"/>' +
        '<path d="M140 98 Q198 88 251 100 M142 130 Q200 120 254 134 M140 162 Q198 154 252 166 M136 190 Q194 184 246 194" fill="none" stroke="var(--p-ink)" stroke-width="2.1" opacity="0.86"/>' +
        // Lambang teratai kerajaan di tengah layar utama
        '<path d="M192 108 Q198 124 192 140 Q186 124 192 108 Z M192 138 Q176 126 172 114 Q185 118 192 138 Z M192 138 Q208 126 212 114 Q199 118 192 138 Z M178 143 Q192 149 206 143" fill="none" stroke="var(--p-ink)" stroke-width="2.2" opacity="0.92"/>' +
        '<circle cx="192" cy="102" r="3" fill="url(#cj-gold)"/>' +
        // Tiang utama + puncak emas + tali temali layar
        '<line x1="184" y1="32" x2="182" y2="226" stroke="url(#cj-gold)" stroke-width="5.2"/>' +
        '<circle cx="184" cy="28" r="4.5" fill="url(#cj-gold)" stroke="var(--p-ink)" stroke-width="1.2"/>' +
        '<line x1="184" y1="42" x2="292" y2="210" stroke="var(--p-ink)" stroke-width="1.4" opacity="0.65"/>' +
        '<line x1="184" y1="44" x2="96" y2="76" stroke="var(--p-ink)" stroke-width="1.2" opacity="0.55"/>' +
        '<line x1="184" y1="54" x2="262" y2="214" stroke="var(--p-ink)" stroke-width="1.1" opacity="0.5"/>',
        '0.5,0.9',
      ),
      // Panji kerajaan berkibar di puncak tiang utama
      part(
        'flag',
        '<path d="M186 34 Q216 28 248 42 L226 48 L244 58 Q214 50 186 54 Z" fill="url(#cj-flag)" stroke="var(--p-ink)" stroke-width="1.5"/>' +
        '<path d="M188 39 Q212 36 234 43" fill="none" stroke="url(#cj-gold)" stroke-width="1.6"/>',
        '0.1,0.5',
      ),
      // Lambung kapal Nusantara berukir segitiga emas, ulir haluan, lentera hangat, dayung kemudi & ombak berbusa
      part(
        'hull',
        // Dayung kemudi ganda di buritan
        '<line x1="48" y1="224" x2="22" y2="274" stroke="url(#cj-gold)" stroke-width="3.6" opacity="0.88"/>' +
        '<line x1="64" y1="230" x2="44" y2="278" stroke="var(--p-ink)" stroke-width="2.2" opacity="0.65"/>' +
        // Badan lambung utama melengkung anggun
        '<path d="M24 206 Q56 226 168 230 Q268 228 308 194 L276 258 Q170 278 62 260 Z" fill="url(#cj-hull)" stroke="var(--p-ink)" stroke-width="2.2"/>' +
        // Pita tepi emas atas & pola segitiga Nusantara (tumpal) sepanjang lambung
        '<path d="M32 212 Q168 238 302 200 L294 218 Q168 252 42 228 Z" fill="url(#cj-gold)" opacity="0.92"/>' +
        '<path d="M54 226 L66 218 L78 230 L90 220 L102 232 L114 222 L126 234 L138 223 L150 235 L162 224 L174 235 L186 224 L198 234 L210 222 L222 232 L234 218 L246 227 L258 214 L270 221" fill="none" stroke="#181220" stroke-width="3.2"/>' +
        // Bayangan bawah lambung & garis papan kayu
        '<path d="M52 240 Q170 264 282 238 L274 258 Q170 278 62 260 Z" fill="#060A14" opacity="0.58"/>' +
        '<path d="M46 234 Q170 256 286 230" fill="none" stroke="var(--p-ink)" stroke-width="1.3" opacity="0.5"/>' +
        // Ulir emas megah di ujung haluan kanan
        '<path d="M304 196 Q322 184 322 168 Q322 154 308 156 Q298 158 300 168 Q302 175 310 173" fill="none" stroke="url(#cj-gold)" stroke-width="4.5"/>' +
        '<circle cx="309" cy="168" r="2.8" fill="var(--p-ink)"/>' +
        // Jendela lentera kabin hangat bercahaya
        '<circle cx="114" cy="242" r="9" fill="url(#cj-glow)"/><circle cx="114" cy="242" r="3.6" fill="#FFE6A3" stroke="#181220" stroke-width="1"/>' +
        '<circle cx="150" cy="246" r="9" fill="url(#cj-glow)"/><circle cx="150" cy="246" r="3.6" fill="#FFE6A3" stroke="#181220" stroke-width="1"/>' +
        '<circle cx="186" cy="246" r="9" fill="url(#cj-glow)"/><circle cx="186" cy="246" r="3.6" fill="#FFE6A3" stroke="#181220" stroke-width="1"/>' +
        '<circle cx="222" cy="242" r="9" fill="url(#cj-glow)"/><circle cx="222" cy="242" r="3.6" fill="#FFE6A3" stroke="#181220" stroke-width="1"/>' +
        // Busa ombak berlapis & ulir air di bawah lunas
        '<path d="M16 268 Q64 254 112 268 Q168 282 224 268 Q274 254 324 266" fill="none" stroke="var(--p-ink)" stroke-width="2.6" opacity="0.78"/>' +
        '<path d="M38 280 Q104 268 172 280 Q240 292 302 276" fill="none" stroke="var(--p-accent2)" stroke-width="2.2" opacity="0.65"/>' +
        '<path d="M74 290 Q82 280 90 288 Q94 294 86 296 M166 292 Q174 282 182 290 Q186 296 178 298 M254 288 Q262 278 270 286 Q274 292 266 294" fill="none" stroke="var(--p-ink)" stroke-width="1.6" opacity="0.48"/>',
        '0.5,0.85',
      ),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/moon-glow',
    desc: 'Bulan purnama bercahaya hangat dengan halo kabut malam dan kawah halus',
    idTags: ['bulan', 'malam', 'purnama', 'cahaya', 'langit'],
    enTags: ['moon', 'night', 'full-moon', 'glow', 'sky'],
    parts: [pSpec('halo', [0.5, 0.5], 'bob'), pSpec('disc', [0.5, 0.5], 'sway')],
    aspect: 1, width: 220, height: 220,
    body: [
      '<defs>' +
        '<radialGradient id="cm-halo" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#FFF4CC" stop-opacity="0.62"/><stop offset="44%" stop-color="var(--p-primary)" stop-opacity="0.26"/><stop offset="100%" stop-color="var(--p-primary)" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="cm-disc" cx="34%" cy="30%" r="70%"><stop offset="0%" stop-color="#FFFDF2"/><stop offset="56%" stop-color="var(--p-ink)"/><stop offset="88%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#7B5E22"/></radialGradient>' +
      '</defs>',
      part(
        'halo',
        '<circle cx="110" cy="110" r="104" fill="url(#cm-halo)"/>' +
        '<circle cx="110" cy="110" r="72" fill="none" stroke="var(--p-ink)" stroke-width="1" stroke-dasharray="4 6" opacity="0.26"/>' +
        '<path d="M46 42 L49 49 L56 52 L49 55 L46 62 L43 55 L36 52 L43 49 Z" fill="var(--p-ink)" opacity="0.72"/>' +
        '<path d="M178 148 L180 153 L185 155 L180 157 L178 162 L176 157 L171 155 L176 153 Z" fill="var(--p-primary)" opacity="0.78"/>',
        '0.5,0.5',
      ),
      part(
        'disc',
        '<circle cx="110" cy="110" r="52" fill="url(#cm-disc)"/>' +
        '<path d="M134 64 A52 52 0 0 1 82 156 A62 62 0 0 0 134 64 Z" fill="#131B2E" opacity="0.26"/>' +
        '<ellipse cx="90" cy="92" rx="11" ry="8" transform="rotate(-18 90 92)" fill="#7B5E22" opacity="0.24"/>' +
        '<ellipse cx="128" cy="124" rx="14" ry="10" transform="rotate(14 128 124)" fill="#7B5E22" opacity="0.22"/>' +
        '<circle cx="104" cy="134" r="6" fill="#7B5E22" opacity="0.24"/>' +
        '<circle cx="126" cy="86" r="5.5" fill="#7B5E22" opacity="0.18"/>' +
        '<path d="M70 84 A48 48 0 0 1 124 62" fill="none" stroke="#FFFFFF" stroke-width="2.6" opacity="0.82"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/treasure-chest',
    desc: 'Peti harta karun berkunci kuningan dengan cahaya emas terbuka',
    idTags: ['harta', 'peti', 'emas', 'kerajaan', 'kekayaan'],
    enTags: ['treasure', 'chest', 'gold', 'wealth', 'kingdom'],
    parts: [pSpec('lid', [0.5, 0.85], 'sway'), pSpec('glow', [0.5, 0.5], 'flicker')],
    body: [
      '<defs>' +
        '<linearGradient id="ct-wood" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#8B532B"/><stop offset="100%" stop-color="#3E2010"/></linearGradient>' +
        '<linearGradient id="ct-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFF2BE"/><stop offset="50%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#8A6114"/></linearGradient>' +
      '</defs>',
      part('glow', '<polygon points="44,96 100,20 156,96" fill="var(--p-accent)" opacity="0.32"/><circle cx="100" cy="78" r="24" fill="#FFF2BE" opacity="0.24"/>', '0.5,0.9'),
      part('lid', '<path d="M38 94 Q100 50 162 94 Z" fill="url(#ct-wood)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><rect x="62" y="66" width="13" height="28" fill="url(#ct-gold)"/><rect x="125" y="66" width="13" height="28" fill="url(#ct-gold)"/><path d="M44 90 Q100 56 156 90" fill="none" stroke="#FFF2BE" stroke-width="1.6" opacity="0.55"/>', '0.5,0.9'),
      part('box', '<rect x="36" y="94" width="128" height="68" rx="8" fill="url(#ct-wood)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><rect x="36" y="132" width="128" height="30" rx="6" fill="#09101C" opacity="0.34"/><rect x="62" y="94" width="13" height="68" fill="url(#ct-gold)"/><rect x="125" y="94" width="13" height="68" fill="url(#ct-gold)"/><rect x="88" y="88" width="24" height="28" rx="5" fill="url(#ct-gold)" stroke="var(--p-outline, #09101C)" stroke-width="2"/><circle cx="100" cy="100" r="4" fill="#09101C"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/scroll-map',
    desc: 'Gulungan peta perkamen kuno bertanda rute dan cap lilin',
    idTags: ['peta', 'gulungan', 'perkamen', 'sejarah', 'naskah', 'surat'],
    enTags: ['scroll', 'map', 'parchment', 'history', 'manuscript'],
    parts: [pSpec('scroll', [0.5, 0.5], 'bob'), pSpec('pin', [0.5, 0.9], 'sway')],
    body: [
      '<defs>' +
        '<linearGradient id="cs-paper" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FAF0D2"/><stop offset="60%" stop-color="#E7D19B"/><stop offset="100%" stop-color="#C8A96B"/></linearGradient>' +
        '<linearGradient id="cs-rod" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFF2BE"/><stop offset="50%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#7B5614"/></linearGradient>' +
      '</defs>',
      part('scroll', '<rect x="36" y="42" width="128" height="116" rx="6" fill="url(#cs-paper)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><path d="M52 72 Q76 58 92 78 Q106 90 128 84" fill="none" stroke="#8C6D3F" stroke-width="1.5" opacity="0.45"/><path d="M52 132 Q84 114 116 130" fill="none" stroke="#8C6D3F" stroke-width="1.5" opacity="0.4"/><rect x="26" y="32" width="148" height="20" rx="10" fill="url(#cs-rod)" stroke="var(--p-outline, #09101C)" stroke-width="2.2"/><rect x="26" y="148" width="148" height="20" rx="10" fill="url(#cs-rod)" stroke="var(--p-outline, #09101C)" stroke-width="2.2"/><path d="M56 124 Q88 84 112 104 T144 72" fill="none" stroke="#A62A22" stroke-width="3.2" stroke-dasharray="6 4.5"/><circle cx="56" cy="124" r="5" fill="#5A3C12"/>', '0.5,0.5'),
      part('pin', '<circle cx="144" cy="72" r="10" fill="#B52A22" stroke="#FFF2BE" stroke-width="2"/><circle cx="144" cy="72" r="4" fill="#FFF2BE"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/candle-lantern',
    desc: 'Lentera kuningan pelabuhan dengan nyala api hangat berkedip',
    idTags: ['lentera', 'lampu', 'api', 'malam', 'cahaya'],
    enTags: ['lantern', 'lamp', 'flame', 'light', 'brass'],
    parts: [pSpec('body', [0.5, 0.1], 'sway'), pSpec('flame', [0.5, 0.9], 'flicker')],
    body: [
      part('body', '<circle cx="100" cy="24" r="10" fill="none" stroke="var(--p-primary)" stroke-width="4"/><path d="M72 52 L128 52 L138 148 L62 148 Z" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="3.5"/><rect x="54" y="148" width="92" height="16" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/>', '0.5,0.1'),
      part('flame', '<circle cx="100" cy="108" r="26" fill="var(--p-accent)" opacity="0.28"/><path d="M100 76 Q116 102 108 122 Q100 130 92 122 Q84 102 100 76 Z" fill="var(--p-accent)"/><path d="M100 92 Q107 108 100 120 Q93 108 100 92 Z" fill="var(--p-ink)"/>', '0.5,0.85'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/ancient-temple',
    desc: 'Candi atau gapura batu kuno bertingkat dengan relung keemasan',
    idTags: ['candi', 'kuil', 'batu', 'kerajaan', 'sejarah', 'arsitektur'],
    enTags: ['temple', 'monument', 'stone', 'ancient', 'kingdom'],
    parts: [pSpec('tiers', [0.5, 0.9], 'bob'), pSpec('spire', [0.5, 0.9], 'sway')],
    body: [
      '<defs>' +
        '<linearGradient id="ca-stone" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3C5070"/><stop offset="55%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="#0B1322"/></linearGradient>' +
        '<linearGradient id="ca-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFF2BE"/><stop offset="60%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#7B5614"/></linearGradient>' +
      '</defs>',
      part('tiers', '<rect x="26" y="150" width="148" height="22" rx="3" fill="url(#ca-stone)" stroke="var(--p-outline, #09101C)" stroke-width="2"/><rect x="42" y="116" width="116" height="34" fill="url(#ca-stone)" stroke="var(--p-outline, #09101C)" stroke-width="2"/><rect x="58" y="84" width="84" height="32" fill="url(#ca-stone)" stroke="var(--p-outline, #09101C)" stroke-width="2"/><path d="M42 116 L158 116 M58 84 L142 84 M26 150 L174 150" stroke="url(#ca-gold)" stroke-width="2.6"/><path d="M84 172 L84 128 Q100 112 116 128 L116 172 Z" fill="#09101C" stroke="url(#ca-gold)" stroke-width="2"/><circle cx="100" cy="144" r="7" fill="var(--p-accent)" opacity="0.65"/>', '0.5,0.9'),
      part('spire', '<polygon points="74,84 100,26 126,84" fill="url(#ca-stone)" stroke="url(#ca-gold)" stroke-width="2.2"/><polygon points="88,84 100,40 112,84" fill="url(#ca-gold)" opacity="0.72"/><line x1="100" y1="14" x2="100" y2="30" stroke="url(#ca-gold)" stroke-width="3.5"/><circle cx="100" cy="14" r="4" fill="#FFF2BE"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/swords-crossed',
    desc: 'Sepasang pedang kerajaan bersilang dengan perisai tengah berlambang emas',
    idTags: ['pedang', 'perang', 'perisai', 'ksatria', 'sejarah'],
    enTags: ['swords', 'shield', 'battle', 'knight', 'emblem'],
    parts: [pSpec('left-blade', [0.3, 0.8], 'sway'), pSpec('right-blade', [0.7, 0.8], 'sway'), pSpec('shield', [0.5, 0.5], 'bob')],
    body: [
      part('left-blade', '<polygon points="36,36 52,32 148,144 136,154" fill="var(--p-ink)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><line x1="128" y1="158" x2="154" y2="134" stroke="var(--p-primary)" stroke-width="6"/>', '0.3,0.8'),
      part('right-blade', '<polygon points="164,36 148,32 52,144 64,154" fill="var(--p-accent2)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><line x1="72" y1="158" x2="46" y2="134" stroke="var(--p-primary)" stroke-width="6"/>', '0.7,0.8'),
      part('shield', '<path d="M68 62 L132 62 L132 108 Q100 144 68 108 Z" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="4"/><circle cx="100" cy="94" r="14" fill="var(--p-primary)"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/throne',
    desc: 'Singgasana istana berukir emas dengan sandaran tinggi dan bantal beludru',
    idTags: ['singgasana', 'tahta', 'raja', 'istana', 'kerajaan'],
    enTags: ['throne', 'king', 'palace', 'royal', 'chair'],
    parts: [pSpec('back', [0.5, 0.8], 'bob'), pSpec('crest', [0.5, 0.9], 'sway')],
    body: [
      part('back', '<path d="M60 44 L140 44 L144 128 L56 128 Z" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="4"/><rect x="46" y="128" width="108" height="24" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><rect x="54" y="152" width="16" height="22" fill="var(--p-surface)"/><rect x="130" y="152" width="16" height="22" fill="var(--p-surface)"/>', '0.5,0.8'),
      part('crest', '<polygon points="82,44 100,20 118,44" fill="var(--p-accent)" stroke="var(--p-outline, #09101C)" stroke-width="2"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/hourglass',
    desc: 'Jam pasir kuningan antik penanda berlalunya waktu dan era',
    idTags: ['waktu', 'jam', 'pasir', 'sejarah', 'zaman'],
    enTags: ['hourglass', 'time', 'era', 'sand', 'ancient'],
    parts: [pSpec('frame', [0.5, 0.5], 'bob'), pSpec('sand', [0.5, 0.5], 'flicker')],
    body: [
      part('frame', '<rect x="52" y="24" width="96" height="14" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><rect x="52" y="162" width="96" height="14" rx="6" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><path d="M64 38 L136 38 L104 100 L136 162 L64 162 L96 100 Z" fill="var(--p-surface)" stroke="var(--p-ink)" stroke-width="3" fill-opacity="0.5"/>', '0.5,0.5'),
      part('sand', '<polygon points="76,158 100,124 124,158" fill="var(--p-accent)"/><line x1="100" y1="100" x2="100" y2="132" stroke="var(--p-accent)" stroke-width="3"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/compass-astrolabe',
    desc: 'Kompas astrolab navigasi laut dengan jarum emas berputar',
    idTags: ['kompas', 'navigasi', 'astrolab', 'pelayaran', 'arah'],
    enTags: ['compass', 'astrolabe', 'navigation', 'voyage', 'direction'],
    parts: [pSpec('ring', [0.5, 0.5], 'bob'), pSpec('needle', [0.5, 0.5], 'spin')],
    body: [
      '<defs><linearGradient id="cc-brass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFF2BE"/><stop offset="50%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#7B5614"/></linearGradient></defs>',
      part('ring', '<circle cx="100" cy="100" r="70" fill="var(--p-surface)" stroke="url(#cc-brass)" stroke-width="7"/><circle cx="100" cy="100" r="56" fill="none" stroke="var(--p-ink)" stroke-width="1.6" stroke-dasharray="3 5" opacity="0.72"/><circle cx="100" cy="100" r="42" fill="none" stroke="url(#cc-brass)" stroke-width="1.4" opacity="0.65"/><path d="M100 34 L100 48 M100 152 L100 166 M34 100 L48 100 M152 100 L166 100" stroke="#FFF2BE" stroke-width="2.5"/>', '0.5,0.5'),
      part('needle', '<polygon points="100,44 112,100 100,90 88,100" fill="#D94B38" stroke="var(--p-outline, #09101C)" stroke-width="1.8"/><polygon points="100,156 112,100 100,110 88,100" fill="var(--p-ink)" stroke="var(--p-outline, #09101C)" stroke-width="1.8"/><circle cx="100" cy="100" r="9" fill="url(#cc-brass)" stroke="#09101C" stroke-width="1.8"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/watchtower',
    desc: 'Menara pantau pesisir dengan mercusuar suar cahaya jauh',
    idTags: ['menara', 'mercusuar', 'pantau', 'pelabuhan', 'benteng'],
    enTags: ['watchtower', 'lighthouse', 'beacon', 'harbor', 'tower'],
    parts: [pSpec('tower', [0.5, 0.9], 'bob'), pSpec('beam', [0.1, 0.5], 'flicker')],
    body: [
      '<defs><linearGradient id="cw-beam" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#FFF2BE" stop-opacity="0.65"/><stop offset="100%" stop-color="var(--p-accent)" stop-opacity="0"/></linearGradient></defs>',
      part('beam', '<polygon points="100,54 198,18 198,94" fill="url(#cw-beam)"/>', '0.1,0.5'),
      part('tower', '<polygon points="78,70 122,70 136,174 64,174" fill="var(--p-surface)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><polygon points="100,70 122,70 136,174 100,174" fill="#09101C" opacity="0.28"/><rect x="74" y="42" width="52" height="28" rx="4" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.2"/><polygon points="66,42 100,16 134,42" fill="var(--p-accent)" stroke="var(--p-outline, #09101C)" stroke-width="2.2"/><circle cx="100" cy="56" r="9" fill="#FFF2BE"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/archway-gate',
    desc: 'Gerbang lengkung batu kota pelabuhan kuno bersimbol emas',
    idTags: ['gerbang', 'kota', 'benteng', 'batu', 'pintu'],
    enTags: ['gate', 'archway', 'fortress', 'stone', 'city'],
    parts: [pSpec('arch', [0.5, 0.9], 'bob'), pSpec('banner', [0.5, 0.1], 'sway')],
    body: [
      part('arch', '<path d="M36 172 L36 62 Q100 22 164 62 L164 172 L130 172 L130 104 Q100 80 70 104 L70 172 Z" fill="var(--p-surface)" stroke="var(--p-outline, #09101C)" stroke-width="3"/><path d="M40 64 Q100 26 160 64" stroke="var(--p-primary)" stroke-width="4" fill="none"/>', '0.5,0.9'),
      part('banner', '<polygon points="88,46 112,46 112,78 100,68 88,78" fill="var(--p-accent)"/>', '0.5,0.1'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/palm-silhouette',
    desc: 'Pohon kelapa pantai tropis dengan daun bergoyang ditiup angin laut',
    idTags: ['pohon', 'kelapa', 'pantai', 'tropis', 'daun', 'pulau'],
    enTags: ['palm', 'tree', 'beach', 'tropical', 'island'],
    parts: [pSpec('trunk', [0.5, 0.95], 'bob'), pSpec('fronds', [0.5, 0.7], 'sway')],
    body: [
      part('trunk', '<path d="M88 176 Q96 122 112 72 L124 74 Q112 124 106 176 Z" fill="var(--p-surface)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/>', '0.5,0.95'),
      part('fronds', '<path d="M118 72 Q76 48 44 74 Q82 68 118 72 Z" fill="var(--p-accent2)"/><path d="M118 72 Q160 44 186 72 Q152 64 118 72 Z" fill="var(--p-primary)"/><path d="M118 72 Q104 28 74 28 Q106 44 118 72 Z" fill="var(--p-accent2)"/><path d="M118 72 Q138 28 168 34 Q138 48 118 72 Z" fill="var(--p-primary)"/>', '0.5,0.7'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/spice-jar',
    desc: 'Guci keramik dagang berisi rempah berhias motif gelang emas',
    idTags: ['guci', 'rempah', 'keramik', 'dagang', 'perniagaan'],
    enTags: ['jar', 'spice', 'pottery', 'trade', 'merchant'],
    parts: [pSpec('vessel', [0.5, 0.85], 'bob'), pSpec('lid', [0.5, 0.9], 'sway')],
    body: [
      part('vessel', '<path d="M74 68 L126 68 Q154 112 134 166 L66 166 Q46 112 74 68 Z" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="3"/><path d="M62 114 Q100 124 138 114" stroke="var(--p-ink)" stroke-width="3" fill="none"/><path d="M66 132 Q100 142 134 132" stroke="var(--p-accent)" stroke-width="3" fill="none"/>', '0.5,0.85'),
      part('lid', '<rect x="78" y="46" width="44" height="18" rx="6" fill="var(--p-surface)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><circle cx="100" cy="40" r="8" fill="var(--p-accent)"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/anchor',
    desc: 'Jangkar besi kapal penjelajah bertali lilit emas',
    idTags: ['jangkar', 'kapal', 'laut', 'pelabuhan', 'besi'],
    enTags: ['anchor', 'ship', 'harbor', 'sea', 'iron'],
    parts: [pSpec('anchor', [0.5, 0.15], 'sway')],
    body: part('anchor', '<circle cx="100" cy="42" r="14" fill="none" stroke="var(--p-primary)" stroke-width="6"/><line x1="100" y1="56" x2="100" y2="156" stroke="var(--p-primary)" stroke-width="9"/><line x1="68" y1="76" x2="132" y2="76" stroke="var(--p-ink)" stroke-width="7"/><path d="M46 122 Q60 166 100 164 Q140 166 154 122" fill="none" stroke="var(--p-primary)" stroke-width="9"/><polygon points="40,128 52,114 58,132" fill="var(--p-accent)"/><polygon points="160,128 148,114 142,132" fill="var(--p-accent)"/>', '0.5,0.15'),
  }),
  makeProp('cinematic-story', {
    id: 'cine/flag-banner',
    desc: 'Panji kebesaran kerajaan berkibar di tiang berujung tombak emas',
    idTags: ['bendera', 'panji', 'kerajaan', 'lambang', 'tiang'],
    enTags: ['banner', 'flag', 'kingdom', 'standard', 'pole'],
    parts: [pSpec('pole', [0.5, 0.95], 'bob'), pSpec('cloth', [0.1, 0.5], 'flap')],
    body: [
      part('pole', '<line x1="54" y1="22" x2="54" y2="178" stroke="var(--p-primary)" stroke-width="6"/><polygon points="48,26 54,10 60,26" fill="var(--p-ink)"/>', '0.5,0.95'),
      part('cloth', '<path d="M56 32 Q102 22 158 38 L142 62 L158 86 Q102 74 56 86 Z" fill="var(--p-accent)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><circle cx="100" cy="58" r="10" fill="var(--p-ink)" opacity="0.8"/>', '0.1,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/mountain-peak',
    desc: 'Puncak gunung purba berlapis kabut keemasan di ufuk Nusantara',
    idTags: ['gunung', 'puncak', 'cakrawala', 'alam', 'bukit'],
    enTags: ['mountain', 'peak', 'horizon', 'landscape', 'ridge'],
    parts: [pSpec('back-ridge', [0.5, 0.9], 'bob'), pSpec('front-peak', [0.5, 0.9], 'bob')],
    aspect: 1.8, width: 324, height: 180,
    body: [
      '<defs>' +
        '<linearGradient id="cmp-back" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#27406B" stop-opacity="0.85"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0.95"/></linearGradient>' +
        '<linearGradient id="cmp-front" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1E355B"/><stop offset="65%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg)"/></linearGradient>' +
      '</defs>',
      part(
        'back-ridge',
        '<path d="M0 166 L54 78 L108 118 L158 58 L224 128 L272 68 L324 166 Z" fill="url(#cmp-back)"/>' +
        '<path d="M54 78 L80 112 L54 102 Z M272 68 L296 106 L272 96 Z" fill="var(--p-ink)" opacity="0.22"/>' +
        '<path d="M0 166 L54 78 L108 118 L158 58 L224 128 L272 68 L324 166" fill="none" stroke="var(--p-primary)" stroke-width="1.3" opacity="0.4"/>',
        '0.5,0.9',
      ),
      part(
        'front-peak',
        '<path d="M22 172 L114 48 L174 102 L222 40 L310 172 Z" fill="url(#cmp-front)" stroke="var(--p-outline, #09101C)" stroke-width="1.8"/>' +
        '<polygon points="114,48 150,96 122,90 114,106 96,86" fill="var(--p-ink)" opacity="0.32"/>' +
        '<polygon points="222,40 252,86 230,82 222,96 206,78" fill="var(--p-ink)" opacity="0.28"/>' +
        '<path d="M114 48 L174 102 L222 40" fill="none" stroke="var(--p-primary)" stroke-width="1.8" opacity="0.62"/>',
        '0.5,0.9',
      ),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/sailboat-lateen',
    desc: 'Perahu dagang layar segitiga lateen yang lincah membelah ombak',
    idTags: ['perahu', 'layar', 'dagang', 'laut', 'angin'],
    enTags: ['sailboat', 'lateen', 'boat', 'sail', 'sea'],
    parts: [pSpec('hull', [0.5, 0.85], 'bob'), pSpec('sail', [0.5, 0.9], 'sway')],
    body: [
      part('sail', '<path d="M52 120 L118 28 L138 120 Z" fill="var(--p-ink)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/><path d="M96 120 L118 28 L138 120 Z" fill="var(--p-primary)" opacity="0.28"/><line x1="112" y1="26" x2="112" y2="128" stroke="var(--p-primary)" stroke-width="4"/>', '0.5,0.9'),
      part('hull', '<path d="M36 128 L164 128 L144 156 L56 156 Z" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/>', '0.5,0.85'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/crescent-moon',
    desc: 'Sabit bulan keemasan di antara dua bintang malam',
    idTags: ['bulan', 'sabit', 'bintang', 'malam', 'langit'],
    enTags: ['crescent', 'moon', 'star', 'night', 'celestial'],
    parts: [pSpec('crescent', [0.5, 0.5], 'bob'), pSpec('stars', [0.5, 0.5], 'flicker')],
    body: [
      part('crescent', '<path d="M116 42 A58 58 0 1 0 152 140 A44 44 0 1 1 116 42 Z" fill="var(--p-primary)" stroke="var(--p-outline, #09101C)" stroke-width="2.5"/>', '0.5,0.5'),
      part('stars', '<circle cx="136" cy="70" r="5" fill="var(--p-ink)"/><circle cx="156" cy="96" r="3.5" fill="var(--p-accent)"/>', '0.5,0.5'),
    ].join(''),
  }),
  makeProp('cinematic-story', {
    id: 'cine/torch-flame',
    desc: 'Obor api peradaban yang menyala terang untuk adegan pembuka/hero',
    idTags: ['obor', 'api', 'cahaya', 'harapan', 'sejarah'],
    enTags: ['torch', 'fire', 'flame', 'beacon', 'warm'],
    parts: [pSpec('handle', [0.5, 0.8], 'bob'), pSpec('flame', [0.5, 0.9], 'flicker')],
    body: [
      part('handle', '<polygon points="88,92 112,92 105,176 95,176" fill="var(--p-surface)" stroke="var(--p-primary)" stroke-width="3"/><rect x="82" y="84" width="36" height="12" rx="4" fill="var(--p-primary)"/>', '0.5,0.8'),
      part('flame', '<circle cx="100" cy="60" r="34" fill="var(--p-accent)" opacity="0.22"/><path d="M100 22 Q126 52 116 82 Q100 92 84 82 Q74 52 100 22 Z" fill="var(--p-accent)"/><path d="M100 42 Q112 62 100 80 Q88 62 100 42 Z" fill="var(--p-ink)"/>', '0.5,0.9'),
    ].join(''),
  }),
];

export const CINE_KITS = [
  makeKit('cinematic-story', {
    id: 'sea-night',
    desc: 'Lanskap laut malam sinematik Nusantara: motif batik kawung samar, bulan purnama, siluet kepulauan, dan ombak berukir',
    idTags: ['laut', 'malam', 'kapal', 'ombak', 'bulan', 'cakrawala', 'kit'],
    enTags: ['sea', 'night', 'ocean', 'waves', 'moon', 'horizon', 'kit'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.8], 'sway'), pSpec('mid', [0.5, 0.8], 'bob'), pSpec('near', [0.5, 0.85], 'wave')],
    variants: ['night-moon', 'misty'],
    body: [
      '<defs>' +
        '<radialGradient id="sn-moon" cx="76%" cy="22%" r="44%"><stop offset="0%" stop-color="#FFF2BE" stop-opacity="0.54"/><stop offset="40%" stop-color="var(--p-accent2)" stop-opacity="0.18"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="sn-far" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#203864"/><stop offset="100%" stop-color="var(--p-surface)"/></linearGradient>' +
        '<linearGradient id="sn-sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-accent2)" stop-opacity="0.48"/><stop offset="32%" stop-color="#0E2E4A"/><stop offset="100%" stop-color="#071222"/></linearGradient>' +
        '<linearGradient id="sn-glint" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#FFF2BE" stop-opacity="0.55"/><stop offset="100%" stop-color="#FFF2BE" stop-opacity="0"/></linearGradient>' +
      '</defs>',
      part(
        'sky',
        '<rect x="0" y="0" width="360" height="240" fill="url(#sn-moon)"/>' +
        // Pola batik kawung & bingkai jahitan manuskrip Nusantara samar
        '<g fill="none" stroke="var(--p-accent2)" stroke-width="0.9" opacity="0.14">' +
          '<circle cx="45" cy="40" r="18"/><circle cx="105" cy="40" r="18"/><circle cx="165" cy="40" r="18"/><circle cx="225" cy="40" r="18"/><circle cx="285" cy="40" r="18"/><circle cx="345" cy="40" r="18"/>' +
          '<circle cx="75" cy="70" r="18"/><circle cx="135" cy="70" r="18"/><circle cx="195" cy="70" r="18"/><circle cx="255" cy="70" r="18"/><circle cx="315" cy="70" r="18"/>' +
          '<circle cx="45" cy="100" r="18"/><circle cx="105" cy="100" r="18"/><circle cx="165" cy="100" r="18"/><circle cx="225" cy="100" r="18"/><circle cx="285" cy="100" r="18"/><circle cx="345" cy="100" r="18"/>' +
        '</g>' +
        '<path d="M12 10 L348 10 M12 10 L18 22 L24 10 L30 22 L36 10 L42 22 L48 10 L54 22 L60 10 L66 22 L72 10 L78 22 L84 10 L90 22 L96 10 L102 22 L108 10 L114 22 L120 10 L126 22 L132 10 L138 22 L144 10 L150 22 L156 10 L162 22 L168 10 L174 22 L180 10 L186 22 L192 10 L198 22 L204 10 L210 22 L216 10 L222 22 L228 10 L234 22 L240 10 L246 22 L252 10 L258 22 L264 10 L270 22 L276 10 L282 22 L288 10 L294 22 L300 10 L306 22 L312 10 L318 22 L324 10 L330 22 L336 10 L342 22 L348 10" fill="none" stroke="var(--p-primary)" stroke-width="1" opacity="0.45"/>' +
        '<circle cx="274" cy="54" r="22" fill="#FFF7DC" opacity="0.92"/>' +
        '<circle cx="268" cy="49" r="5" fill="var(--p-primary)" opacity="0.2"/><circle cx="282" cy="60" r="6" fill="var(--p-primary)" opacity="0.16"/>' +
        '<circle cx="48" cy="36" r="1.5" fill="var(--p-ink)" opacity="0.88"/><circle cx="96" cy="24" r="1.8" fill="var(--p-ink)" opacity="0.9"/><circle cx="152" cy="34" r="2.2" fill="var(--p-primary)" opacity="0.88"/><circle cx="196" cy="56" r="1.4" fill="var(--p-ink)" opacity="0.72"/><circle cx="222" cy="26" r="1.8" fill="var(--p-accent)" opacity="0.82"/><circle cx="324" cy="40" r="1.5" fill="var(--p-ink)" opacity="0.78"/>',
        '0.5,0.5',
      ),
      part(
        'far',
        '<path d="M0 152 Q52 120 106 138 Q162 110 218 140 Q282 108 360 144 L360 198 L0 198 Z" fill="url(#sn-far)" opacity="0.92"/>' +
        '<path d="M0 152 Q52 120 106 138 Q162 110 218 140 Q282 108 360 144" fill="none" stroke="var(--p-primary)" stroke-width="1.3" opacity="0.42"/>',
        '0.5,0.8',
      ),
      part(
        'mid',
        '<path d="M0 162 Q60 150 120 162 T240 162 T360 162 L360 240 L0 240 Z" fill="var(--p-surface)" opacity="0.95"/>' +
        '<polygon points="246,162 302,162 318,240 230,240" fill="url(#sn-glint)" opacity="0.38"/>',
        '0.5,0.8',
      ),
      part(
        'near',
        '<path d="M0 184 Q45 170 90 184 T180 184 T270 184 T360 184 L360 240 L0 240 Z" fill="url(#sn-sea)"/>' +
        '<path d="M0 184 Q45 170 90 184 T180 184 T270 184 T360 184" fill="none" stroke="var(--p-ink)" stroke-width="1.8" opacity="0.56"/>' +
        '<path d="M36 210 Q44 200 52 208 Q55 214 48 216 M128 214 Q136 204 144 212 Q147 218 140 220 M216 212 Q224 202 232 210 Q235 216 228 218 M304 208 Q312 198 320 206 Q323 212 316 214" fill="none" stroke="var(--p-ink)" stroke-width="1.3" opacity="0.35"/>' +
        '<ellipse cx="274" cy="196" rx="24" ry="2.2" fill="#FFF2BE" opacity="0.52"/><ellipse cx="272" cy="208" rx="16" ry="1.8" fill="#FFF2BE" opacity="0.36"/>' +
        '<path d="M12 230 L18 218 L24 230 L30 218 L36 230 L42 218 L48 230 L54 218 L60 230 L66 218 L72 230 L78 218 L84 230 L90 218 L96 230 L102 218 L108 230 L114 218 L120 230 L126 218 L132 230 L138 218 L144 230 L150 218 L156 230 L162 218 L168 230 L174 218 L180 230 L186 218 L192 230 L198 218 L204 230 L210 218 L216 230 L222 218 L228 230 L234 218 L240 230 L246 218 L252 230 L258 218 L264 230 L270 218 L276 230 L282 218 L288 230 L294 218 L300 230 L306 218 L312 230 L318 218 L324 230 L330 218 L336 230 L342 218 L348 230" fill="none" stroke="var(--p-primary)" stroke-width="1" opacity="0.45"/>',
        '0.5,0.85',
      ),
    ].join(''),
  }),
  makeKit('cinematic-story', {
    id: 'harbor-dusk',
    desc: 'Pelabuhan senja bersejarah: dermaga kayu, gudang dagang, gunung jauh, dan pantulan air keemasan',
    idTags: ['pelabuhan', 'senja', 'dermaga', 'dagang', 'kota', 'kit'],
    enTags: ['harbor', 'dusk', 'port', 'dock', 'trade', 'kit'],
    parts: [pSpec('sky', [0.5, 0.5], 'bob'), pSpec('far', [0.5, 0.85], 'bob'), pSpec('mid', [0.5, 0.85], 'sway'), pSpec('near', [0.5, 0.9], 'wave')],
    body: [
      '<defs>' +
        '<radialGradient id="hd-sun" cx="50%" cy="46%" r="48%"><stop offset="0%" stop-color="var(--p-ink)" stop-opacity="0.72"/><stop offset="35%" stop-color="var(--p-accent)" stop-opacity="0.45"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="hd-water" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.38"/><stop offset="40%" stop-color="var(--p-sea, #0E344F)"/><stop offset="100%" stop-color="var(--p-bg)"/></linearGradient>' +
      '</defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#hd-sun)"/><circle cx="180" cy="112" r="30" fill="var(--p-primary)" opacity="0.88"/><circle cx="180" cy="112" r="20" fill="var(--p-ink)" opacity="0.65"/>', '0.5,0.5'),
      part('far', '<path d="M0 154 L76 98 L142 134 L188 154 Z" fill="var(--p-bg2)" opacity="0.88"/><path d="M142 154 L238 86 L310 128 L360 154 Z" fill="var(--p-bg2)" opacity="0.78"/><path d="M76 98 L142 134 M238 86 L310 128" stroke="var(--p-accent)" stroke-width="1.4" opacity="0.4"/>', '0.5,0.85'),
      part(
        'mid',
        '<rect x="16" y="114" width="68" height="40" fill="var(--p-surface)"/><polygon points="10,114 50,86 90,114" fill="var(--p-primary)"/><rect x="30" y="126" width="12" height="14" rx="2" fill="var(--p-accent)" opacity="0.8"/><rect x="56" y="126" width="12" height="14" rx="2" fill="var(--p-accent)" opacity="0.75"/>' +
        '<rect x="276" y="122" width="56" height="32" fill="var(--p-surface)" opacity="0.9"/><polygon points="270,122 304,98 338,122" fill="var(--p-primary)" opacity="0.88"/>' +
        '<rect x="0" y="152" width="360" height="88" fill="url(#hd-water)"/>' +
        '<ellipse cx="180" cy="168" rx="46" ry="3" fill="var(--p-accent)" opacity="0.52"/><ellipse cx="180" cy="182" rx="32" ry="2.2" fill="var(--p-ink)" opacity="0.4"/>',
        '0.5,0.85',
      ),
      part('near', '<rect x="0" y="168" width="166" height="13" rx="2" fill="var(--p-primary)"/><rect x="0" y="176" width="166" height="5" fill="var(--p-outline, #09101C)" opacity="0.35"/><line x1="36" y1="168" x2="36" y2="216" stroke="var(--p-outline, #09101C)" stroke-width="6"/><line x1="120" y1="168" x2="120" y2="216" stroke="var(--p-outline, #09101C)" stroke-width="6"/><circle cx="156" cy="162" r="5" fill="var(--p-accent)"/>', '0.5,0.9'),
    ].join(''),
  }),
  makeKit('cinematic-story', {
    id: 'cine/volcano',
    desc: 'Pemandangan gunung berapi Nusantara dengan awan abu, puncak menyala, dan bukit depan',
    idTags: ['gunung', 'berapi', 'vulkanik', 'letusan', 'sejarah', 'kit'],
    enTags: ['volcano', 'mountain', 'eruption', 'ash', 'kit'],
    parts: [pSpec('sky', [0.5, 0.5], 'flicker'), pSpec('cone', [0.5, 0.9], 'bob'), pSpec('near', [0.5, 0.9], 'sway')],
    body: [
      '<defs>' +
        '<radialGradient id="cv-glow" cx="50%" cy="30%" r="42%"><stop offset="0%" stop-color="var(--p-accent)" stop-opacity="0.65"/><stop offset="55%" stop-color="var(--p-primary)" stop-opacity="0.22"/><stop offset="100%" stop-color="var(--p-bg)" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="cv-cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="var(--p-surface)"/><stop offset="100%" stop-color="var(--p-bg)"/></linearGradient>' +
      '</defs>',
      part('sky', '<rect x="0" y="0" width="360" height="240" fill="url(#cv-glow)"/><path d="M118 66 Q142 26 180 28 Q218 26 242 66 Q266 86 180 90 Q94 86 118 66 Z" fill="var(--p-bg2)" opacity="0.82"/><path d="M142 54 Q180 34 218 54" fill="none" stroke="var(--p-accent)" stroke-width="2" opacity="0.45"/>', '0.5,0.5'),
      part('cone', '<polygon points="44,224 154,74 206,74 316,224" fill="url(#cv-cone)"/><polygon points="180,74 206,74 316,224 198,224" fill="var(--p-outline, #09101C)" opacity="0.32"/><path d="M162 74 L198 74 L192 108 L184 96 L176 126 L168 98 Z" fill="var(--p-accent)"/><path d="M168 74 L192 74 L182 94 Z" fill="var(--p-ink)" opacity="0.72"/>', '0.5,0.9'),
      part('near', '<path d="M0 198 Q90 174 180 198 Q270 218 360 190 L360 240 L0 240 Z" fill="var(--p-bg2)"/><path d="M0 198 Q90 174 180 198 Q270 218 360 190" fill="none" stroke="var(--p-accent)" stroke-width="1.4" opacity="0.32"/>', '0.5,0.9'),
    ].join(''),
  }),
];

export const CINE_ORNAMENTS = [
  makeOrnament('cinematic-story', {
    id: 'cine/crown',
    desc: 'Mahkota kerajaan berukir emas lima puncak bertatahkan permata rubi',
    idTags: ['mahkota', 'raja', 'kerajaan', 'ornamen'],
    enTags: ['crown', 'royal', 'king', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.7], 'bob')],
    body: [
      '<defs>' +
        '<linearGradient id="co-crown" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#FFF7C8"/><stop offset="42%" stop-color="#F2CA52"/><stop offset="78%" stop-color="var(--p-primary)"/><stop offset="100%" stop-color="#9A6E14"/></linearGradient>' +
        '<radialGradient id="co-ruby" cx="35%" cy="30%" r="70%"><stop offset="0%" stop-color="#FF7B6E"/><stop offset="55%" stop-color="#B51E24"/><stop offset="100%" stop-color="#610B10"/></radialGradient>' +
      '</defs>',
      part(
        'ornament',
        '<path d="M40 128 L34 62 L70 90 L88 46 L106 86 L120 28 L134 86 L152 46 L170 90 L206 62 L200 128 Z" fill="url(#co-crown)" stroke="#754F0D" stroke-width="2.4"/>' +
        '<path d="M120 28 L134 86 L152 46 L170 90 L206 62 L200 128 L120 128 Z" fill="#805408" opacity="0.18"/>' +
        '<path d="M44 124 L200 124 L196 142 Q120 148 44 142 Z" fill="url(#co-crown)" stroke="#754F0D" stroke-width="2.2"/>' +
        '<path d="M52 132 L188 132" stroke="#FFF7C8" stroke-width="2" stroke-dasharray="6 4"/>' +
        '<circle cx="34" cy="56" r="6" fill="url(#co-ruby)" stroke="#FFF7C8" stroke-width="1.6"/>' +
        '<circle cx="88" cy="40" r="6.5" fill="url(#co-ruby)" stroke="#FFF7C8" stroke-width="1.6"/>' +
        '<circle cx="120" cy="20" r="8" fill="url(#co-ruby)" stroke="#FFF7C8" stroke-width="2"/>' +
        '<circle cx="152" cy="40" r="6.5" fill="url(#co-ruby)" stroke="#FFF7C8" stroke-width="1.6"/>' +
        '<circle cx="206" cy="56" r="6" fill="url(#co-ruby)" stroke="#FFF7C8" stroke-width="1.6"/>',
        '0.5,0.7',
      ),
    ].join(''),
  }),
  makeOrnament('cinematic-story', {
    id: 'cine/deco-frame',
    desc: 'Bingkai pita merah-emas gaya manuskrip kerajaan dengan motif tumpal dan berlian sudut',
    idTags: ['bingkai', 'deco', 'garis', 'judul', 'ornamen'],
    enTags: ['frame', 'art-deco', 'border', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'bob')],
    body: [
      '<defs><linearGradient id="co-ribbon" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#5B141A"/><stop offset="50%" stop-color="#8A1E26"/><stop offset="100%" stop-color="#5B141A"/></linearGradient></defs>',
      part(
        'ornament',
        '<rect x="14" y="42" width="212" height="76" rx="4" fill="url(#co-ribbon)" opacity="0.88" stroke="var(--p-primary)" stroke-width="2.6"/>' +
        '<rect x="22" y="50" width="196" height="60" fill="none" stroke="var(--p-ink)" stroke-width="1.2" stroke-dasharray="6 4" opacity="0.72"/>' +
        '<path d="M18 30 L28 42 L38 30 L48 42 L58 30 L68 42 L78 30 L88 42 L98 30 L108 42 L118 30 L128 42 L138 30 L148 42 L158 30 L168 42 L178 30 L188 42 L198 30 L208 42 L218 30" fill="none" stroke="var(--p-primary)" stroke-width="1.6" opacity="0.85"/>' +
        '<polygon points="120,26 130,38 120,50 110,38" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="1.4"/>' +
        '<polygon points="120,110 130,122 120,134 110,122" fill="var(--p-primary)" stroke="var(--p-ink)" stroke-width="1.4"/>',
        '0.5,0.5',
      ),
    ].join(''),
  }),
  makeOrnament('cinematic-story', {
    id: 'cine/wax-seal',
    desc: 'Cap lilin kerajaan bermotif bintang penutup naskah resmi',
    idTags: ['cap', 'lilin', 'stempel', 'naskah', 'ornamen'],
    enTags: ['seal', 'wax', 'stamp', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'spin')],
    body: part('ornament', '<circle cx="120" cy="80" r="46" fill="#9E1F24" stroke="var(--p-primary)" stroke-width="3"/><circle cx="120" cy="80" r="34" fill="none" stroke="var(--p-ink)" stroke-width="1.8" stroke-dasharray="4 3" opacity="0.78"/><polygon points="120,54 126,72 144,72 130,82 135,98 120,88 105,98 110,82 96,72 114,72" fill="var(--p-primary)"/>', '0.5,0.5'),
  }),
  makeOrnament('cinematic-story', {
    id: 'cine/flourish-divider',
    desc: 'Pemisah garis hias simetris untuk transisi subjudul epik',
    idTags: ['garis', 'pemisah', 'hiasan', 'simetris', 'ornamen'],
    enTags: ['divider', 'flourish', 'line', 'ornament'],
    parts: [pSpec('ornament', [0.5, 0.5], 'sway')],
    body: part('ornament', '<line x1="20" y1="80" x2="94" y2="80" stroke="var(--p-primary)" stroke-width="3"/><line x1="146" y1="80" x2="220" y2="80" stroke="var(--p-primary)" stroke-width="3"/><polygon points="120,62 136,80 120,98 104,80" fill="var(--p-accent)" stroke="var(--p-primary)" stroke-width="2.4"/><circle cx="120" cy="80" r="5" fill="var(--p-ink)"/>', '0.5,0.5'),
  }),
];
