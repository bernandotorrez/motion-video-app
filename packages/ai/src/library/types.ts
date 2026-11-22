export type LibraryKind = 'prop' | 'kit' | 'ornament';

export interface LibraryPart {
  /** Nama bagian tanpa awalan `part-` (mis. `sail-front`). */
  id: string;
  /** Petunjuk gerak untuk prompt (mis. `sway`, `wave`). */
  motionHint?: string;
}

/**
 * Metadata satu aset pustaka (docs/04 §4 `PropDef`/`SceneKitDef`/`LibItem`). Hanya metadata yang dibutuhkan pencarian
 * dan prompt; berkas SVG/kit sendiri dimuat engine lewat `id`.
 */
export interface LibraryItem {
  /** ID yang dipakai Scene Spec (`source.libraryId` / `sceneKit.kitId`), mis. `cine/jong-ship` atau `sea-night`. */
  id: string;
  kind: LibraryKind;
  /** Tema pemilik; kosong = tersedia di semua tema. */
  themeId?: string;
  tags: { id: readonly string[]; en: readonly string[] };
  /** Satu-dua kalimat deskripsi (dipakai untuk pencarian dan ditampilkan ke model). */
  description: string;
  parts?: readonly LibraryPart[];
}

export interface LibraryHit {
  item: LibraryItem;
  score: number;
  /** Kata kunci yang cocok (untuk debugging dan penjelasan di UI). */
  matched: string[];
}

export interface LibrarySearchOptions {
  /** Maksimum hasil (bawaan 40, sesuai docs/04 Stage 3). */
  limit?: number;
  kinds?: readonly LibraryKind[];
  /** Hanya aset milik tema ini + aset tanpa tema. */
  themeId?: string;
}
