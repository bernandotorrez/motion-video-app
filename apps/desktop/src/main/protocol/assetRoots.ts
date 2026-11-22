const ID = /^[a-z0-9-]+$/;
const roots = new Map<string, string>();

/**
 * Daftar root yang boleh dilayani protokol `gerak-asset://`. Id harus huruf kecil: hostname pada URL
 * standar selalu dikecilkan oleh parser, jadi id proyek/tema dibuat huruf kecil sejak awal.
 */
export function registerAssetRoot(id: string, dir: string): void {
  if (!ID.test(id)) throw new Error(`Id root aset tidak valid: ${id}`);
  roots.set(id, dir);
}
export function unregisterAssetRoot(id: string): void {
  roots.delete(id);
}
export function getAssetRoots(): ReadonlyMap<string, string> {
  return roots;
}
