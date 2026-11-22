/**
 * Pengurai JSON parsial untuk keluaran terstruktur yang mengalir: mengeluarkan setiap elemen array `<kunci>` begitu
 * objeknya SELESAI (kartu storyboard muncul satu per satu), tanpa menunggu JSON utuh. Pemindai karakter yang peka
 * string/escape, sehingga kurung di dalam teks narasi tidak mengacaukan hitungan kedalaman.
 */
export class ArrayItemExtractor {
  private depth = 0;
  private inString = false;
  private escaped = false;
  private stringStart = -1;
  private lastString: string | undefined;
  private rootKey: string | undefined;
  private inTarget = false;
  private itemStart = -1;
  private buffer = '';
  private consumed = 0;

  /** @param key nama properti tingkat atas berisi array objek yang dikeluarkan satu per satu (mis. `scenes`). */
  constructor(private readonly key: string) {}

  /** Menambah potongan teks; mengembalikan objek-objek (sebagai JSON mentah) yang baru selesai pada potongan ini. */
  push(chunk: string): string[] {
    const completed: string[] = [];
    const base = this.buffer.length;
    this.buffer += chunk;
    for (let i = base; i < this.buffer.length; i += 1) {
      const c = this.buffer[i]!;
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (c === '\\') this.escaped = true;
        else if (c === '"') {
          this.inString = false;
          this.lastString = this.buffer.slice(this.stringStart + 1, i);
        }
        continue;
      }
      switch (c) {
        case '"':
          this.inString = true;
          this.stringStart = i;
          break;
        case ':':
          if (this.depth === 1) this.rootKey = this.lastString;
          break;
        case '[':
          this.depth += 1;
          if (this.depth === 2 && this.rootKey === this.key) this.inTarget = true;
          break;
        case ']':
          if (this.depth === 2) this.inTarget = false;
          this.depth -= 1;
          break;
        case '{':
          this.depth += 1;
          if (this.inTarget && this.depth === 3) this.itemStart = i;
          break;
        case '}':
          if (this.inTarget && this.depth === 3 && this.itemStart >= 0) {
            completed.push(this.buffer.slice(this.itemStart, i + 1));
            this.itemStart = -1;
          }
          this.depth -= 1;
          break;
        default:
      }
    }
    // Buang bagian yang sudah dipakai agar memori tidak tumbuh seiring panjang keluaran.
    if (this.itemStart < 0 && this.depth <= 2 && !this.inString && this.buffer.length > 4096) {
      const keep = this.buffer.length;
      this.consumed += keep;
      this.buffer = '';
      this.stringStart = -1;
    }
    return completed;
  }

  get totalChars(): number {
    return this.consumed + this.buffer.length;
  }
}
