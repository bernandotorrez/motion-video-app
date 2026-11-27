import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { writeCodeTrust } from './codeTrust';
import { createCodeGate, gateRenderWindow } from './codeGate';

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gerak-gate-'));
});
afterEach(() => rm(dir, { recursive: true, force: true }));

function docWith(code: boolean): ProjectDocumentData {
  const d = createEmptyProject({ title: 't', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 60, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [],
    elements: (code ? [{ id: 'k', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 } }] : []) as never }];
  return d;
}
const hasCode = (d: ProjectDocumentData) => d.scenes[0]!.elements.some((e) => e.type === 'code');

describe('createCodeGate', () => {
  it('proyek tepercaya + pengaturan auto → dokumen apa adanya', async () => {
    const gate = createCodeGate({ folderOf: async () => dir, codeScenes: () => 'auto' });
    const d = docWith(true);
    expect(await gate.runnable('p1')).toBe(true);
    expect(await gate.docFor(d)).toBe(d);
  });

  it('proyek belum disetujui → elemen code dibuang dari dokumen render (tidak dijalankan)', async () => {
    await writeCodeTrust(dir, false);
    const gate = createCodeGate({ folderOf: async () => dir, codeScenes: () => 'auto' });
    expect(await gate.runnable('p1')).toBe(false);
    expect(hasCode(await gate.docFor(docWith(true)))).toBe(false);
  });

  it('pengaturan ai.codeScenes = off → tidak dijalankan walau proyek tepercaya', async () => {
    const gate = createCodeGate({ folderOf: async () => dir, codeScenes: () => 'off' });
    expect(await gate.runnable('p1')).toBe(false);
    expect(hasCode(await gate.docFor(docWith(true)))).toBe(false);
  });

  it('dokumen tanpa code tidak menyentuh disk', async () => {
    const gate = createCodeGate({ folderOf: async () => { throw new Error('tidak boleh dipanggil'); }, codeScenes: () => 'off' });
    const d = docWith(false);
    expect(await gate.docFor(d)).toBe(d);
  });
});

describe('gateRenderWindow', () => {
  it('load() menerima dokumen yang sudah digerbang; method lain diteruskan', async () => {
    await writeCodeTrust(dir, false);
    const gate = createCodeGate({ folderOf: async () => dir, codeScenes: () => 'auto' });
    const loaded: ProjectDocumentData[] = [];
    const win = { load: async (d: ProjectDocumentData) => void loaded.push(d), seek: async (f: number) => f * 2, dispose: () => 'ok' };
    const gated = gateRenderWindow(win, gate);
    await gated.load(docWith(true));
    expect(loaded).toHaveLength(1);
    expect(hasCode(loaded[0]!)).toBe(false);
    expect(await gated.seek(3)).toBe(6);
    expect(gated.dispose()).toBe('ok');
  });
});
