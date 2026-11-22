/** Segmen teks dengan format inline dari markup mini `**tebal**` dan `==sorot==`. */
export interface TextSegment {
  text: string;
  bold: boolean;
  highlight: boolean;
}

/**
 * Mengurai `**tebal**` dan `==sorot==` (boleh bersarang dan bergantian). Penanda yang tidak berpasangan
 * dianggap teks biasa agar kata seperti "2**3" tidak hilang.
 */
export function parseMarkup(input: string): TextSegment[] {
  const out: TextSegment[] = [];
  let bold = false;
  let highlight = false;
  let buffer = '';
  const flush = () => {
    if (buffer) out.push({ text: buffer, bold, highlight });
    buffer = '';
  };
  const hasPair = (marker: string, from: number) => input.indexOf(marker, from) !== -1;

  for (let i = 0; i < input.length; i++) {
    const two = input.slice(i, i + 2);
    if (two === '**' && (bold || hasPair('**', i + 2))) {
      flush();
      bold = !bold;
      i++;
    } else if (two === '==' && (highlight || hasPair('==', i + 2))) {
      flush();
      highlight = !highlight;
      i++;
    } else {
      buffer += input[i];
    }
  }
  flush();
  return out;
}

export interface TextUnit {
  text: string;
  bold: boolean;
  highlight: boolean;
  /** Unit yang hanya berisi spasi: tidak dihitung saat teks diungkap bertahap. */
  space?: boolean;
}

/** Memecah segmen menjadi unit kata (dengan spasi ikut menempel) atau karakter, mempertahankan format. */
export function splitUnits(segments: readonly TextSegment[], mode: 'chars' | 'words'): TextUnit[] {
  const units: TextUnit[] = [];
  for (const seg of segments) {
    const parts = mode === 'chars' ? [...seg.text] : seg.text.match(/\s+|[^\s]+/g) ?? [];
    for (const text of parts) units.push({ text, bold: seg.bold, highlight: seg.highlight });
  }
  if (mode === 'words') {
    // Spasi menempel ke kata sebelumnya HANYA bila formatnya sama (agar latar sorot tidak meluas di bawah
    // spasi); bila beda, jadi unit tersendiri yang tidak dihitung sebagai kata.
    const merged: TextUnit[] = [];
    for (const u of units) {
      const prev = merged[merged.length - 1];
      const isSpace = /^\s+$/.test(u.text);
      if (isSpace && prev && !prev.space && prev.bold === u.bold && prev.highlight === u.highlight) prev.text += u.text;
      else merged.push(isSpace ? { ...u, space: true } : { ...u });
    }
    return merged;
  }
  return units;
}
