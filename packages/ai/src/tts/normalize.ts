/**
 * Normalisasi teks naskah sebelum dikirim ke TTS (T-099, docs/04 §5).
 * Murni & deterministik: mengubah angka, tahun, mata uang, singkatan, dan markup penekanan menjadi
 * teks lisan alami dalam Bahasa Indonesia (`id`) maupun Bahasa Inggris (`en`).
 */

const ID_UNITS = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan'];
const ID_TEENS = ['sepuluh', 'sebelas', 'dua belas', 'tiga belas', 'empat belas', 'lima belas', 'enam belas', 'tujuh belas', 'delapan belas', 'sembilan belas'];

export function numberToIndonesian(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return `minus ${numberToIndonesian(Math.abs(n))}`.trim();
  const int = Math.trunc(n);
  if (int === 0) return 'nol';
  if (int < 10) return ID_UNITS[int]!;
  if (int < 20) return ID_TEENS[int - 10]!;
  if (int < 100) {
    const tens = Math.floor(int / 10);
    const rem = int % 10;
    return `${ID_UNITS[tens]} puluh${rem ? ` ${ID_UNITS[rem]}` : ''}`;
  }
  if (int < 200) {
    const rem = int % 100;
    return `seratus${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  if (int < 1000) {
    const hundreds = Math.floor(int / 100);
    const rem = int % 100;
    return `${ID_UNITS[hundreds]} ratus${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  if (int < 2000) {
    const rem = int % 1000;
    return `seribu${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  if (int < 1_000_000) {
    const thousands = Math.floor(int / 1000);
    const rem = int % 1000;
    return `${numberToIndonesian(thousands)} ribu${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  if (int < 1_000_000_000) {
    const millions = Math.floor(int / 1_000_000);
    const rem = int % 1_000_000;
    return `${numberToIndonesian(millions)} juta${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  if (int < 1_000_000_000_000) {
    const billions = Math.floor(int / 1_000_000_000);
    const rem = int % 1_000_000_000;
    return `${numberToIndonesian(billions)} miliar${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
  }
  const trillions = Math.floor(int / 1_000_000_000_000);
  const rem = int % 1_000_000_000_000;
  return `${numberToIndonesian(trillions)} triliun${rem ? ` ${numberToIndonesian(rem)}` : ''}`;
}

const EN_UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export function numberToEnglish(n: number): string {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return `minus ${numberToEnglish(Math.abs(n))}`.trim();
  const int = Math.trunc(n);
  if (int < 20) return EN_UNITS[int]!;
  if (int < 100) {
    const t = Math.floor(int / 10);
    const r = int % 10;
    return r ? `${EN_TENS[t]}-${EN_UNITS[r]}` : EN_TENS[t]!;
  }
  if (int < 1000) {
    const h = Math.floor(int / 100);
    const r = int % 100;
    return `${EN_UNITS[h]} hundred${r ? ` ${numberToEnglish(r)}` : ''}`;
  }
  if (int < 1_000_000) {
    const k = Math.floor(int / 1000);
    const r = int % 1000;
    return `${numberToEnglish(k)} thousand${r ? ` ${numberToEnglish(r)}` : ''}`;
  }
  if (int < 1_000_000_000) {
    const m = Math.floor(int / 1_000_000);
    const r = int % 1_000_000;
    return `${numberToEnglish(m)} million${r ? ` ${numberToEnglish(r)}` : ''}`;
  }
  const b = Math.floor(int / 1_000_000_000);
  const r = int % 1_000_000_000;
  return `${numberToEnglish(b)} billion${r ? ` ${numberToEnglish(r)}` : ''}`;
}

function yearToEnglish(year: number): string {
  if (year >= 2000 && year <= 2009) return numberToEnglish(year);
  if (year >= 1100 && year <= 2099) {
    const hi = Math.floor(year / 100);
    const lo = year % 100;
    if (lo === 0) return `${numberToEnglish(hi)} hundred`;
    if (lo < 10) return `${numberToEnglish(hi)} oh ${numberToEnglish(lo)}`;
    return `${numberToEnglish(hi)} ${numberToEnglish(lo)}`;
  }
  return numberToEnglish(year);
}

const ID_ABBREVIATIONS: readonly [RegExp, string][] = [
  [/\bdkk\./gi, 'dan kawan-kawan'],
  [/\bdll\./gi, 'dan lain-lain'],
  [/\bdsb\./gi, 'dan sebagainya'],
  [/\bdr\./g, 'dokter'],
  [/\bProf\./gi, 'profesor'],
  [/\bYth\./gi, 'yang terhormat'],
  [/\bNo\./gi, 'nomor'],
  [/\bhalaman\s+/gi, 'halaman '],
  [/\bhlm\./gi, 'halaman'],
  [/\bs\.d\./gi, 'sampai dengan'],
  [/\ba\.n\./gi, 'atas nama'],
];

const EN_ABBREVIATIONS: readonly [RegExp, string][] = [
  [/\be\.g\./gi, 'for example'],
  [/\bi\.e\./gi, 'that is'],
  [/\betc\./gi, 'and so on'],
  [/\bvs\./gi, 'versus'],
  [/\bDr\./g, 'doctor'],
  [/\bProf\./gi, 'professor'],
  [/\bMr\./g, 'mister'],
  [/\bMrs\./g, 'missus'],
  [/\bMs\./g, 'miss'],
  [/\bNo\./gi, 'number'],
];

const EN_ORDINALS: Record<number, string> = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', 8: 'eighth', 9: 'ninth', 12: 'twelfth' };

function stripMarkup(text: string): string {
  return text
    .replace(/\*\*([\s\S]*?)\*\*/g, '$1')
    .replace(/==([\s\S]*?)==/g, '$1')
    .replace(/__([\s\S]*?)__/g, '$1')
    .replace(/\*([^*\n]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '');
}

function speakDigits(digits: string, lang: 'id' | 'en'): string {
  const fn = lang === 'en' ? numberToEnglish : numberToIndonesian;
  return digits
    .split('')
    .map((d) => fn(Number(d)))
    .join(' ');
}

/** Mengubah teks bernaskah/markup menjadi teks siap ucap TTS untuk `id` atau `en`. */
export function normalizeTtsText(input: string, language = 'id'): string {
  const lang: 'id' | 'en' = language.toLowerCase().startsWith('en') ? 'en' : 'id';
  let out = stripMarkup(input);

  // Mata uang Rupiah: "Rp 25.000", "Rp25.000,50" -> kata
  out = out.replace(/\bRp\.?\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?/gi, (_m, whole: string, dec?: string) => {
    const val = Number(whole.replace(/\./g, ''));
    const spoken = lang === 'en' ? numberToEnglish(val) : numberToIndonesian(val);
    const sen = dec ? (lang === 'en' ? ` point ${speakDigits(dec, 'en')}` : ` koma ${speakDigits(dec, 'id')}`) : '';
    return `${spoken}${sen} rupiah`;
  });

  // Mata uang Dolar: "$25", "$1.50", "USD 100"
  out = out.replace(/(?:\$|USD\s*)(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/gi, (_m, whole: string, cents?: string) => {
    const val = Number(whole.replace(/,/g, ''));
    const unit = lang === 'en' ? (val === 1 ? 'dollar' : 'dollars') : 'dolar';
    const base = lang === 'en' ? numberToEnglish(val) : numberToIndonesian(val);
    if (cents && Number(cents) > 0) {
      const cVal = Number(cents);
      const cWord = lang === 'en' ? `${numberToEnglish(cVal)} cents` : `${numberToIndonesian(cVal)} sen`;
      return `${base} ${unit} ${cWord}`;
    }
    return `${base} ${unit}`;
  });

  if (lang === 'id') {
    for (const [pat, rep] of ID_ABBREVIATIONS) out = out.replace(pat, rep);
    // Ordinal "ke-1", "ke-2", ...
    out = out.replace(/\bke-(\d+)\b/gi, (_m, d: string) => {
      const n = Number(d);
      return n === 1 ? 'kesatu' : `ke ${numberToIndonesian(n)}`;
    });
    // Konteks tahun eksplisit maupun tahun 4-digit umum (1900-2099)
    out = out.replace(/\b(tahun|sejak|pada|di|sampai|hingga)\s+(1\d{3}|20\d{2})\b/gi, (_m, prep: string, y: string) => {
      return `${prep} ${numberToIndonesian(Number(y))}`;
    });
    // Persen: "50%" atau "12,5%"
    out = out.replace(/(\d+(?:,\d+)?)\s*%/g, (_m, num: string) => {
      const [w, dec] = num.split(',');
      const wholeSpoken = numberToIndonesian(Number(w));
      return dec ? `${wholeSpoken} koma ${speakDigits(dec, 'id')} persen` : `${wholeSpoken} persen`;
    });
    // Ribuan bertitik bahasa Indonesia (mis. "12.500")
    out = out.replace(/\b\d{1,3}(?:\.\d{3})+\b/g, (m) => numberToIndonesian(Number(m.replace(/\./g, ''))));
    // Desimal berkoma (mis. "3,5")
    out = out.replace(/\b(\d+),(\d+)\b/g, (_m, w: string, d: string) => `${numberToIndonesian(Number(w))} koma ${speakDigits(d, 'id')}`);
    // Bilangan bulat tersisa
    out = out.replace(/\b\d+\b/g, (m) => (m.length > 12 ? speakDigits(m, 'id') : numberToIndonesian(Number(m))));
  } else {
    for (const [pat, rep] of EN_ABBREVIATIONS) out = out.replace(pat, rep);
    // Ordinal: 1st, 2nd, 3rd, 4th...
    out = out.replace(/\b(\d+)(?:st|nd|rd|th)\b/gi, (_m, d: string) => {
      const n = Number(d);
      return EN_ORDINALS[n] ?? `${numberToEnglish(n)}th`;
    });
    // Tahun (1000-2099) dengan konteks atau berdiri sendiri
    out = out.replace(/\b(in|year|since|from|until)\s+(1\d{3}|20\d{2})\b/gi, (_m, prep: string, y: string) => {
      return `${prep} ${yearToEnglish(Number(y))}`;
    });
    // Persen
    out = out.replace(/(\d+(?:\.\d+)?)\s*%/g, (_m, num: string) => {
      const [w, dec] = num.split('.');
      const wholeSpoken = numberToEnglish(Number(w));
      return dec ? `${wholeSpoken} point ${speakDigits(dec, 'en')} percent` : `${wholeSpoken} percent`;
    });
    // Ribuan berkoma (English: "12,500")
    out = out.replace(/\b\d{1,3}(?:,\d{3})+\b/g, (m) => numberToEnglish(Number(m.replace(/,/g, ''))));
    // Desimal bertitik
    out = out.replace(/\b(\d+)\.(\d+)\b/g, (_m, w: string, d: string) => `${numberToEnglish(Number(w))} point ${speakDigits(d, 'en')}`);
    // Bilangan bulat (tahun 4 digit atau angka biasa)
    out = out.replace(/\b\d+\b/g, (m) => {
      const val = Number(m);
      if (m.length === 4 && val >= 1900 && val <= 2099) return yearToEnglish(val);
      return m.length > 12 ? speakDigits(m, 'en') : numberToEnglish(val);
    });
  }

  return out.replace(/\s+/g, ' ').trim();
}
