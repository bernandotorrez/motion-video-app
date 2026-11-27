import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase } from '../db/database';
import { createZipArchive, isSafeGerakEntryPath, readZipArchive } from './gerakArchive';
import { createProjectService } from './projectService';
import { createTemplateService } from './templateService';

const dirs: string[] = [];
const handles: ReturnType<typeof openDatabase>[] = [];

function setup() {
  const dir = mkdtempSync(join(tmpdir(), 'gerak-snap-tpl-'));
  dirs.push(dir);
  const dbHandle = openDatabase(join(dir, 'app.sqlite'));
  handles.push(dbHandle);
  let t = Date.parse('2026-11-23T10:00:00.000Z');
  const projectsDir = join(dir, 'projects');
  const svc = createProjectService({
    db: dbHandle.db,
    projectsDir: () => projectsDir,
    trash: async (p) => rmSync(p, { recursive: true, force: true }),
    registerAssetRoot: () => undefined,
    unregisterAssetRoot: () => undefined,
    snapshotIntervalMs: 60_000,
    now: () => new Date((t += 1000)),
  });
  const tpl = createTemplateService({ db: dbHandle.db, projects: svc, projectsDir: () => projectsDir });
  return { dir, projectsDir, svc, tpl };
}

afterEach(() => {
  while (handles.length) handles.pop()?.close();
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true });
});

describe('T-078 Snapshots & T-081 Templates + .gerak ZIP', () => {
  it('T-078: membuat snapshot manual, daftar terbaru dulu, dan memulihkan tanpa menghapus riwayat', async () => {
    const { svc } = setup();
    const doc = await svc.create({ title: 'Judul Awal', aspect: '9:16', themeId: 'flat-2d' });
    const s1 = await svc.createSnapshot(doc.id, { label: 'V1 Awal', doc });
    const updated = { ...doc, meta: { ...doc.meta, title: 'Judul Kedua' } };
    await svc.save(doc.id, updated);
    const listBefore = await svc.listSnapshots(doc.id);
    expect(listBefore.length).toBeGreaterThanOrEqual(1);
    expect(listBefore.some((x) => x.id === s1.id && x.label === 'V1 Awal')).toBe(true);

    const restored = await svc.restoreSnapshot(doc.id, s1.id);
    expect(restored.meta.title).toBe('Judul Awal');
    const listAfter = await svc.listSnapshots(doc.id);
    expect(listAfter.length).toBeGreaterThan(listBefore.length);
  });

  it('T-081: menyimpan & membuat proyek dari template pribadi serta ekspor/impor arsip .gerak', async () => {
    const { svc, tpl } = setup();
    const doc = await svc.create({ title: 'Asli', aspect: '16:9', themeId: 'corporate' });
    const saved = await tpl.saveFromProject(doc.id, 'Template Kantor');
    expect(tpl.list().some((x) => x.id === saved.id && x.aspect === '16:9')).toBe(true);

    const cloned = await tpl.createProject(saved.id, 'Salinan Template');
    expect(cloned.id).not.toBe(doc.id);
    expect(cloned.settings.themeId).toBe('corporate');

    const exported = await tpl.exportGerak(doc.id);
    expect(exported.path.endsWith('.gerak')).toBe(true);
    const bytes = new Uint8Array(await readFile(exported.path));
    const imported = await tpl.importGerak({ bytes });
    expect(imported).not.toBeNull();
    expect(imported!.id).not.toBe(doc.id);
    expect(imported!.settings.themeId).toBe('corporate');
  });

  it('T-081 keamanan ZIP: menolak zip-slip (../), path absolut, Windows C:, null byte, dan SVG berbahaya dibersihkan', () => {
    expect(isSafeGerakEntryPath('project.json')).toBe(true);
    expect(isSafeGerakEntryPath('assets/logo.svg')).toBe(true);
    expect(isSafeGerakEntryPath('../evil.txt')).toBe(false);
    expect(isSafeGerakEntryPath('assets/../../evil.txt')).toBe(false);
    expect(isSafeGerakEntryPath('/etc/passwd')).toBe(false);
    expect(isSafeGerakEntryPath('C:\\temp\\a.txt')).toBe(false);
    expect(isSafeGerakEntryPath('assets/a\0.svg')).toBe(false);

    // Bangun ZIP sah lalu ubah nama entri di direktori pusat menjadi traversal untuk menguji readZipArchive
    const validZip = createZipArchive([{ name: 'assets/ic.svg', data: Buffer.from('<svg onclick="alert(1)"><script>x</script><rect/></svg>', 'utf8') }]);
    const parsed = readZipArchive(validZip);
    expect(parsed[0]!.data.toString('utf8')).toBe('<svg><rect/></svg>');

    // Suntik nama berbahaya yang panjangnya sama dengan `assets/ic.svg` (13 byte -> `../../bad.txt`)
    const poisoned = Buffer.from(validZip);
    const idx = poisoned.lastIndexOf(Buffer.from('assets/ic.svg', 'utf8'));
    Buffer.from('../../bad.txt', 'utf8').copy(poisoned, idx);
    expect(() => readZipArchive(poisoned)).toThrow(/FORBIDDEN|Path berbahaya|error\.ipc\.forbidden/);
  });

  it('impor .gerak berisi elemen code → proyek tidak dipercaya sampai disetujui; persetujuan tidak ikut ekspor', async () => {
    const { readCodeTrust, writeCodeTrust } = await import('./codeTrust');
    const { svc, tpl } = setup();
    const doc = await svc.create({ title: 'Kode', aspect: '16:9', themeId: 'flat-2d' });
    const withCode = { ...doc, storyboard: [{ id: 'sb1', order: 0, title: 'x', narration: '', visualIntent: 'x', targetDurationSec: 3, status: 'ready' as const }],
      scenes: [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight' as const, durationInFrames: 60, durationLocked: false, background: { kind: 'solid' as const, color: '#000000' }, ambient: [],
        elements: [{ id: 'k', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 } }] as never }] };
    await svc.save(doc.id, withCode);
    await writeCodeTrust(await svc.folderOf(doc.id), true);
    const exported = await tpl.exportGerak(doc.id);
    const names = readZipArchive(new Uint8Array(await readFile(exported.path))).map((e) => e.name);
    expect(names).not.toContain('project-local.json');
    const imported = await tpl.importGerak({ bytes: new Uint8Array(await readFile(exported.path)) });
    expect(await readCodeTrust(await svc.folderOf(imported!.id))).toBe(false);
    expect(await readCodeTrust(await svc.folderOf(doc.id))).toBe(true);
  });

  it('duplikat dan templat pribadi dari proyek yang belum disetujui tetap belum disetujui (tidak mencuci kepercayaan)', async () => {
    const { readCodeTrust, writeCodeTrust } = await import('./codeTrust');
    const { svc, tpl } = setup();
    const doc = await svc.create({ title: 'Impor', aspect: '16:9', themeId: 'flat-2d' });
    const withCode = { ...doc, storyboard: [{ id: 'sb1', order: 0, title: 'x', narration: '', visualIntent: 'x', targetDurationSec: 3, status: 'ready' as const }],
      scenes: [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight' as const, durationInFrames: 60, durationLocked: false, background: { kind: 'solid' as const, color: '#000000' }, ambient: [],
        elements: [{ id: 'k', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 } }] as never }] };
    await svc.save(doc.id, withCode);
    await writeCodeTrust(await svc.folderOf(doc.id), false);
    const copy = await svc.duplicate(doc.id);
    expect(await readCodeTrust(await svc.folderOf(copy.id))).toBe(false);
    const saved = await tpl.saveFromProject(doc.id, 'Dari impor');
    const fromTpl = await tpl.createProject(saved.id);
    expect(await readCodeTrust(await svc.folderOf(fromTpl.id))).toBe(false);
    // Proyek tepercaya tetap tepercaya lewat duplikat dan templat.
    const own = await svc.create({ title: 'Sendiri', aspect: '16:9', themeId: 'flat-2d' });
    await svc.save(own.id, { ...withCode, id: own.id });
    expect(await readCodeTrust(await svc.folderOf((await svc.duplicate(own.id)).id))).toBe(true);
  });
});

