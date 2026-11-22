/**
 * Leksikon Indonesia → kata kunci Inggris untuk pencarian ikon (tag Phosphor/Tabler berbahasa Inggris).
 * Urutan kata kunci = kepentingan (yang pertama paling tepat). Cukup untuk kosakata umum video edukasi; kata di luar
 * leksikon dicari apa adanya (cocok untuk istilah serapan: "robot", "internet", "video").
 */
export const ID_LEXICON: Readonly<Record<string, readonly string[]>> = {
  // transportasi
  kapal: ['ship', 'boat', 'sailboat', 'ferry'], perahu: ['boat', 'sailboat', 'canoe'], laut: ['sea', 'ocean', 'wave'], samudra: ['ocean', 'sea'],
  pantai: ['beach', 'umbrella', 'wave'], ombak: ['wave', 'water'], layar: ['sail', 'sailboat'], pelabuhan: ['anchor', 'harbor', 'ship'], jangkar: ['anchor'],
  mobil: ['car'], bus: ['bus'], kereta: ['train'], pesawat: ['airplane', 'plane'], terbang: ['airplane', 'flying'], sepeda: ['bicycle', 'bike'], motor: ['motorcycle', 'scooter'],
  truk: ['truck'], roket: ['rocket'], helikopter: ['helicopter'], jalan: ['road', 'street', 'path'], jembatan: ['bridge'], bandara: ['airplane', 'airport'],
  // alam & cuaca
  matahari: ['sun', 'sunny'], bulan: ['moon'], bintang: ['star'], langit: ['sky', 'cloud'], awan: ['cloud'], hujan: ['rain', 'cloud-rain'], petir: ['lightning', 'storm'],
  angin: ['wind'], salju: ['snowflake', 'snow'], pelangi: ['rainbow'], pohon: ['tree'], hutan: ['tree', 'forest', 'trees'], daun: ['leaf'], bunga: ['flower'],
  gunung: ['mountains', 'mountain'], api: ['fire', 'flame'], air: ['water', 'drop'], tetes: ['drop'], bumi: ['planet', 'earth', 'globe'], dunia: ['globe', 'world', 'earth'],
  planet: ['planet'], galaksi: ['planet', 'star'], pasir: ['sand', 'beach'], sungai: ['water', 'wave'], danau: ['water', 'wave'], badai: ['storm', 'lightning', 'wind'],
  // hewan
  hewan: ['animal', 'paw', 'pets'], binatang: ['animal', 'paw'], kucing: ['cat'], anjing: ['dog'], burung: ['bird'], ikan: ['fish'], kupu: ['butterfly'], semut: ['bug', 'ant'],
  serangga: ['bug', 'butterfly'], kuda: ['horse'], sapi: ['cow'], ayam: ['bird', 'egg'], telur: ['egg'], lebah: ['bug', 'bee'], kelinci: ['rabbit'], gajah: ['elephant'],
  // benda & tempat
  rumah: ['house', 'home'], sekolah: ['school', 'student', 'graduation-cap'], kampus: ['graduation-cap', 'student'], kota: ['buildings', 'city'], gedung: ['buildings', 'building'],
  kantor: ['briefcase', 'buildings'], toko: ['storefront', 'shop', 'store'], pasar: ['storefront', 'shopping'], rumahsakit: ['hospital', 'first-aid'], desa: ['house', 'barn', 'tree'],
  buku: ['book', 'books'], pensil: ['pencil'], pena: ['pen'], kertas: ['file', 'note'], tas: ['bag', 'backpack'], kunci: ['key', 'lock'], gembok: ['lock'], lampu: ['lightbulb', 'lamp'],
  jam: ['clock', 'watch'], waktu: ['clock', 'timer', 'hourglass'], kalender: ['calendar'], peta: ['map', 'map-trifold'], lokasi: ['map-pin', 'location', 'pin'], kompas: ['compass'],
  uang: ['money', 'coin', 'cash'], koin: ['coin'], dompet: ['wallet'], belanja: ['shopping-cart', 'shopping-bag'], keranjang: ['shopping-cart', 'basket'], hadiah: ['gift'],
  piala: ['trophy'], trofi: ['trophy'], medali: ['medal'], bendera: ['flag'], mahkota: ['crown'], gitar: ['guitar'], musik: ['music', 'music-note'], lagu: ['music', 'music-note'],
  kamera: ['camera'], foto: ['camera', 'image'], gambar: ['image', 'picture'], video: ['video', 'video-camera'], film: ['film', 'video-camera'], televisi: ['television'], radio: ['radio'],
  // teknologi
  komputer: ['computer', 'desktop', 'laptop'], laptop: ['laptop'], telepon: ['phone', 'telephone'], ponsel: ['smartphone', 'device-mobile'], internet: ['wifi', 'globe', 'network'],
  data: ['database', 'chart'], grafik: ['chart', 'chart-line', 'chart-bar'], statistik: ['chart', 'chart-bar'], robot: ['robot'], kode: ['code'], program: ['code', 'terminal'],
  baterai: ['battery'], listrik: ['lightning', 'plug'], energi: ['lightning', 'battery'], keamanan: ['shield', 'lock'], sandi: ['password', 'lock', 'key'],
  // orang & tubuh
  orang: ['user', 'person'], pengguna: ['user'], keluarga: ['users', 'family'], teman: ['users', 'handshake'], anak: ['baby', 'user'], bayi: ['baby'], guru: ['chalkboard-teacher', 'teacher', 'user'],
  murid: ['student', 'graduation-cap'], siswa: ['student', 'graduation-cap'], dokter: ['stethoscope', 'first-aid'], petani: ['plant', 'tractor'], nelayan: ['fish', 'boat'],
  hati: ['heart'], jantung: ['heart', 'heartbeat'], otak: ['brain'], mata: ['eye'], telinga: ['ear'], tangan: ['hand'], kaki: ['footprints', 'foot'], gigi: ['tooth'], tulang: ['bone'],
  sehat: ['heartbeat', 'first-aid', 'heart'], obat: ['pill', 'first-aid'], sakit: ['thermometer', 'first-aid'], olahraga: ['soccer-ball', 'barbell', 'basketball'], bola: ['soccer-ball', 'ball'],
  // makanan
  makanan: ['fork-knife', 'hamburger', 'food'], minuman: ['coffee', 'cup', 'beer'], buah: ['apple', 'fruit'], apel: ['apple'], sayur: ['carrot', 'plant'], nasi: ['bowl-food', 'bowl'], roti: ['bread', 'cooking-pot'],
  kopi: ['coffee'], teh: ['coffee', 'cup'], susu: ['cup', 'baby-bottle'], pizza: ['pizza'], es: ['ice-cream', 'snowflake'], kue: ['cake', 'cookie'], masak: ['cooking-pot', 'chef-hat'],
  // konsep & aksi
  ide: ['lightbulb', 'idea'], pikir: ['brain', 'lightbulb', 'thinking'], tanya: ['question', 'help'], pertanyaan: ['question'], jawab: ['chat', 'check'], sukses: ['trophy', 'check', 'medal'], berhasil: ['check', 'trophy'],
  salah: ['x', 'warning'], benar: ['check'], peringatan: ['warning', 'alert'], bahaya: ['warning', 'skull'], penting: ['star', 'warning', 'alert'], cinta: ['heart'], suka: ['heart', 'thumbs-up'],
  sedih: ['smiley-sad', 'mood-sad'], senang: ['smiley', 'mood-happy'], tertawa: ['smiley', 'mood-happy'], marah: ['smiley-angry', 'mood-angry'], pesan: ['chat', 'message', 'envelope'], surat: ['envelope', 'mail'],
  kata: ['chat', 'text', 'quotes'], teks: ['text', 'text-aa'], bahasa: ['translate', 'globe', 'chat'], baca: ['book-open', 'book'], tulis: ['pencil', 'pen', 'note'], belajar: ['book-open', 'graduation-cap', 'student'],
  cari: ['magnifying-glass', 'search'], temukan: ['magnifying-glass', 'search'], panah: ['arrow'], naik: ['arrow-up', 'trend-up'], turun: ['arrow-down', 'trend-down'], tambah: ['plus'], kurang: ['minus'],
  hapus: ['trash'], simpan: ['floppy-disk', 'bookmark'], unduh: ['download'], kirim: ['paper-plane', 'send'], bagikan: ['share'], pengaturan: ['gear', 'settings'], alat: ['wrench', 'tools', 'hammer'],
  palu: ['hammer'], bangun: ['hammer', 'buildings', 'wrench'], lingkungan: ['leaf', 'tree', 'recycle'], daur: ['recycle'], sampah: ['trash', 'recycle'], bersih: ['broom', 'sparkle'], tumbuh: ['plant', 'seedling', 'trend-up'],
  bibit: ['plant', 'seedling'], panen: ['plant', 'tractor'], tanaman: ['plant', 'seedling'], petualangan: ['compass', 'mountains', 'map'], perjalanan: ['map', 'airplane', 'compass'], sejarah: ['scroll', 'clock-counter-clockwise', 'castle'],
  kuno: ['castle', 'scroll', 'columns'], raja: ['crown', 'castle'], istana: ['castle'], candi: ['columns', 'castle'], sains: ['flask', 'atom'], kimia: ['flask', 'test-tube'], fisika: ['atom'], matematika: ['calculator', 'plus-minus'],
  hitung: ['calculator', 'abacus'], angka: ['number', 'hash'], warna: ['palette', 'paint-brush'], lukis: ['paint-brush', 'palette'], seni: ['palette', 'paint-brush'], tari: ['music-note', 'person-simple-run'],
  lari: ['person-simple-run', 'sneaker'], jalankaki: ['person-simple-walk', 'footprints'], tidur: ['moon', 'bed'], mimpi: ['moon', 'cloud'], pagi: ['sun', 'sun-horizon'], malam: ['moon', 'moon-stars'], senja: ['sun-horizon', 'sunset'],
};

/** Kata penghubung yang tidak membawa makna ikon. */
export const ID_STOPWORDS: ReadonlySet<string> = new Set([
  'yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'dengan', 'itu', 'ini', 'sebuah', 'para', 'pada', 'adalah', 'oleh', 'atau', 'juga', 'akan', 'sudah', 'bisa', 'dalam', 'saat', 'ketika', 'seperti', 'the', 'a', 'an', 'of', 'and', 'with', 'for', 'to', 'in', 'on',
]);

const PREFIXES = ['meng', 'meny', 'mem', 'men', 'me', 'peng', 'peny', 'pem', 'pen', 'pe', 'ber', 'ter', 'di', 'ke', 'se'];
const SUFFIXES = ['kan', 'nya', 'lah', 'kah', 'an', 'i'];

/** Kandidat akar kata dengan membuang imbuhan umum (pendekatan sederhana, cukup untuk mencocokkan leksikon). */
export function stemCandidates(word: string): string[] {
  const out = new Set<string>([word]);
  const strips = [word, ...SUFFIXES.filter((s) => word.endsWith(s) && word.length - s.length >= 3).map((s) => word.slice(0, -s.length))];
  for (const w of strips) {
    out.add(w);
    for (const p of PREFIXES) if (w.startsWith(p) && w.length - p.length >= 3) out.add(w.slice(p.length));
  }
  return [...out];
}

export interface QueryTerm {
  term: string;
  weight: number;
}

/**
 * Query bebas (ID/EN) → daftar istilah Inggris berbobot. Kata pertama = inti (bobot tertinggi); sinonim dari leksikon
 * bobotnya menurun; kata yang tak ada di leksikon dipakai apa adanya (cocok untuk bahasa Inggris dan serapan).
 */
export function expandQuery(query: string): QueryTerm[] {
  const tokens = query.toLowerCase().split(/[^\p{L}\p{N}-]+/u).filter((t) => t.length > 0 && !ID_STOPWORDS.has(t));
  const weights = new Map<string, number>();
  const add = (term: string, w: number) => weights.set(term, Math.max(weights.get(term) ?? 0, w));
  tokens.forEach((token, position) => {
    const base = 1 / (1 + 0.45 * position);
    const hit = stemCandidates(token).map((c) => ID_LEXICON[c]).find((v) => v !== undefined);
    if (hit) hit.forEach((kw, i) => add(kw, base * (i === 0 ? 1 : Math.max(0.45, 0.75 - 0.12 * (i - 1)))));
    else add(token, base * 0.9);
  });
  return [...weights.entries()].map(([term, weight]) => ({ term, weight }));
}
