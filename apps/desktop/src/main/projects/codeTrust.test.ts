import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LOCAL_FILE, readCodeTrust, writeCodeTrust } from './codeTrust';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-trust-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

describe('codeTrust (project-local.json)', () => {
  it('bawaan dipercaya (proyek buatan sendiri); false tersimpan lalu bisa disetujui', async () => {
    expect(await readCodeTrust(dir)).toBe(true);
    await writeCodeTrust(dir, false);
    expect(await readCodeTrust(dir)).toBe(false);
    expect(JSON.parse(await readFile(join(dir, LOCAL_FILE), 'utf8'))).toEqual({ codeTrusted: false });
    await writeCodeTrust(dir, true);
    expect(await readCodeTrust(dir)).toBe(true);
  });

  it('berkas rusak dianggap tidak dipercaya (aman)', async () => {
    const { writeFile } = await import('node:fs/promises');
    await writeFile(join(dir, LOCAL_FILE), '{rusak');
    expect(await readCodeTrust(dir)).toBe(false);
  });
});
