import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * Persetujuan menjalankan elemen code per proyek (spec custom-code-scene §5.6). Disimpan di berkas lokal proyek yang
 * TIDAK ikut ekspor `.gerak`, sehingga persetujuan tidak bisa dibawa oleh berkas yang dibagikan orang lain.
 */
export const LOCAL_FILE = 'project-local.json';

export async function readCodeTrust(folder: string): Promise<boolean> {
  let text: string;
  try {
    text = await readFile(join(folder, LOCAL_FILE), 'utf8');
  } catch {
    return true; // tanpa berkas = proyek buatan sendiri
  }
  try {
    return (JSON.parse(text) as { codeTrusted?: unknown }).codeTrusted !== false;
  } catch {
    return false;
  }
}

export async function writeCodeTrust(folder: string, trusted: boolean): Promise<void> {
  await writeFile(join(folder, LOCAL_FILE), `${JSON.stringify({ codeTrusted: trusted })}\n`);
}
