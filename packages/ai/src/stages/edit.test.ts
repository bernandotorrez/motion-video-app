import { describe, expect, it } from 'vitest';
import { applyIdPatch, createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { AIError } from '../providers/errors';
import type { LLMProvider, StreamChunk, StructuredRequest, StructuredResult } from '../providers/types';
import { decodePatch, editRequest, EditOutput, partialReply, projectOutline, runEdit, type EditInput } from './edit';

const text = (id: string, name: string, size = 80): SceneElementData =>
  ({ id, name, type: 'text', from: 0, transform: { x: 0, y: 0 }, text: name, style: { font: '$display', size, weight: 700, color: '$ink', align: 'center' } }) as SceneElementData;

function project(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Sriwijaya', aspect: '9:16', themeId: 'kids-cartoon', id: 'p-rahasia', seed: 1, now: new Date('2026-11-22T00:00:00Z') });
  const scene = (n: number, els: SceneElementData[]) => ({ id: `s${n}`, storyboardId: `sb${n}`, name: `Adegan ${n}`, recipe: 'object-spotlight' as const, durationInFrames: 150, durationLocked: false, background: { kind: 'solid' as const, color: '$bg' }, ambient: [], elements: els });
  d.storyboard = [1, 2].map((n) => ({ id: `sb${n}`, order: n - 1, title: `K${n}`, narration: 'n', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' as const }));
  d.scenes = [scene(1, [text('judul', 'Judul', 110), text('sub', 'Subjudul', 60)]), scene(2, [text('isi', 'Isi')])];
  return d;
}
const input = (over: Partial<EditInput> = {}): EditInput => ({ project: project(), request: 'perbesar judul', focus: { sceneId: 's1', elementId: 'judul' }, uiLanguage: 'id', ...over });

const good = { reply: 'Judul saya perbesar.', patch: [{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', valueJson: '140' }], scope: 'element' };

function fakeProvider(answers: unknown[]) {
  const calls: { kind: 'stream' | 'structured'; req: StructuredRequest<unknown> }[] = [];
  let i = 0;
  const next = () => answers[Math.min(i++, answers.length - 1)];
  const toText = (a: unknown) => (typeof a === 'string' ? a : JSON.stringify(a));
  const p = {
    id: 'anthropic',
    async *streamStructured(req: StructuredRequest<unknown>): AsyncGenerator<StreamChunk> {
      calls.push({ kind: 'stream', req });
      const t = toText(next());
      for (let k = 0; k < t.length; k += 7) yield { type: 'text', text: t.slice(k, k + 7) };
      yield { type: 'done', usage: { input: 100, output: 20 }, stopReason: 'end_turn' };
    },
    async structured(req: StructuredRequest<unknown>): Promise<StructuredResult> {
      calls.push({ kind: 'structured', req });
      const a = next();
      return { data: typeof a === 'string' ? undefined : a, rawText: toText(a), usage: { input: 50, output: 10 }, stopReason: 'end_turn' };
    },
  } as unknown as LLMProvider;
  return { p, calls };
}

describe('partialReply', () => {
  it('mengeluarkan nilai reply yang tumbuh; berhenti di kutip penutup; mengurai escape; escape terpotong aman', () => {
    expect(partialReply('{"patch":[]')).toBeUndefined();
    expect(partialReply('{"reply":"Halo du')).toBe('Halo du');
    expect(partialReply('{"reply":"Halo \\"dunia\\"\\nbaris","patch":[]}')).toBe('Halo "dunia"\nbaris');
    expect(partialReply('{"reply":"A \\')).toBe('A ');
    expect(partialReply('{"reply":"snow \\u26')).toBe('snow ');
    expect(partialReply('{"reply":"\\u2603 ok"')).toBe('☃ ok');
  });
});

describe('decodePatch', () => {
  it('mendekode valueJson menjadi nilai; remove/move/copy tanpa nilai', () => {
    const r = decodePatch([
      { op: 'replace', path: '/a', valueJson: '120' },
      { op: 'add', path: '/b', valueJson: '"#FF9A52"' },
      { op: 'replace', path: '/c', valueJson: '{"x":1}' },
      { op: 'remove', path: '/d' },
      { op: 'move', from: '/e', path: '/f' },
    ]);
    expect(r).toEqual({ ok: true, ops: [{ op: 'replace', path: '/a', value: 120 }, { op: 'add', path: '/b', value: '#FF9A52' }, { op: 'replace', path: '/c', value: { x: 1 } }, { op: 'remove', path: '/d' }, { op: 'move', from: '/e', path: '/f' }] });
  });
  it('JSON rusak / nilai hilang / from hilang → pesan yang bisa dipakai repair', () => {
    expect(decodePatch([{ op: 'replace', path: '/a', valueJson: '#FF9A52' }])).toMatchObject({ ok: false, message: expect.stringContaining('bukan JSON valid') });
    expect(decodePatch([{ op: 'add', path: '/a' }])).toMatchObject({ ok: false, message: expect.stringContaining('valueJson') });
    expect(decodePatch([{ op: 'move', path: '/a' }])).toMatchObject({ ok: false, message: expect.stringContaining('from') });
  });
});

describe('projectOutline & editRequest', () => {
  it('adegan terfokus lengkap, lainnya ringkas; tanpa id proyek dan cap waktu (stabil untuk cache/replay)', () => {
    const o = JSON.parse(projectOutline(project(), { sceneId: 's1' })) as { scenes: Record<string, unknown>[]; title: string };
    expect(o.scenes[0]).toHaveProperty('elements.0.style.size', 110);
    expect(o.scenes[1]).toEqual({ id: 's2', name: 'Adegan 2', durationInFrames: 150, elements: [{ id: 'isi', type: 'text', name: 'Isi' }] });
    const raw = projectOutline(project());
    expect(raw).not.toContain('p-rahasia');
    expect(raw).not.toContain('2026-11-22');
    expect(projectOutline(project(), { sceneId: 's1' })).toBe(projectOutline(project(), { sceneId: 's1' }));
  });
  it('permintaan: skema EditOutput, effort rendah, pilihan pengguna, request terbungkus, riwayat 10 terakhir dimulai dari user', () => {
    const history = Array.from({ length: 14 }, (_, i) => ({ role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant', text: `pesan ${i}` }));
    const r = editRequest(input({ history }));
    expect(r.schemaName).toBe('EditOutput');
    expect(r.effort).toBe('low');
    const roles = r.messages.map((m) => m.role);
    expect(roles[0]).toBe('user');
    expect(roles.every((role, i) => i === 0 || role !== roles[i - 1])).toBe(true);
    expect(r.messages.length).toBeLessThanOrEqual(11);
    const last = r.messages.at(-1)!.content as string;
    expect(last).toContain('Selection: scene s1, element judul');
    expect(last).toContain('<request>');
  });
  it('model dapat ditimpa; tanpa fokus = none', () => {
    expect(editRequest(input({ model: 'model-x' })).model).toBe('model-x');
    expect(editRequest(input({ focus: undefined })).messages.at(-1)!.content as string).toContain('Selection: none');
  });
});

describe('runEdit', () => {
  it('AC: "perbesar judul" → satu operasi pada style.size elemen judul; balasan mengalir; doc dan inverse konsisten', async () => {
    const { p } = fakeProvider([good]);
    const replies: string[] = [];
    const r = await runEdit(p, input(), { onReply: (t) => void replies.push(t) });
    expect(r.ops).toEqual([{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', value: 140 }]);
    expect(r.reply).toBe('Judul saya perbesar.');
    expect(r.scope).toBe('element');
    expect(replies.length).toBeGreaterThan(1);
    expect(replies.at(-1)).toBe('Judul saya perbesar.');
    expect(replies.every((t, i) => i === 0 || t.startsWith(replies[i - 1]!))).toBe(true); // hanya bertumbuh
    const el = r.doc.scenes[0]!.elements[0] as { style: { size: number } };
    expect(el.style.size).toBe(140);
    // Bagian lain tidak berubah dan inverse mengembalikan nilai awal.
    expect(r.doc.scenes[0]!.elements[1]).toEqual(project().scenes[0]!.elements[1]);
    const back = applyIdPatch(r.doc, r.inverse);
    expect(back.ok && (back.doc.scenes[0]!.elements[0] as { style: { size: number } }).style.size).toBe(110);
    expect(r.repaired).toBe(false);
    expect(r.usage).toEqual({ input: 100, output: 20 });
  });

  it('patch tak bisa diterapkan (id salah) → satu kali repair dengan daftar masalah; berhasil → repaired', async () => {
    const bad = { ...good, patch: [{ op: 'replace', path: '/scenes/@s1/elements/@tidak-ada/style/size', valueJson: '140' }] };
    const { p, calls } = fakeProvider([bad, good]);
    const r = await runEdit(p, input());
    expect(r.repaired).toBe(true);
    expect(calls.map((c) => c.kind)).toEqual(['stream', 'structured']);
    const repairMsgs = calls[1]!.req.messages;
    expect(repairMsgs.at(-2)).toMatchObject({ role: 'assistant' });
    expect(repairMsgs.at(-1)!.content as string).toContain('ID_NOT_FOUND');
    expect(r.usage.input).toBe(150);
    expect((r.doc.scenes[0]!.elements[0] as { style: { size: number } }).style.size).toBe(140);
  });

  it('nilai melanggar skema dokumen (ukuran 99999) ditolak validasi, lalu diperbaiki', async () => {
    const bad = { ...good, patch: [{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', valueJson: '99999' }] };
    const { p, calls } = fakeProvider([bad, good]);
    const r = await runEdit(p, input());
    expect(calls[1]!.req.messages.at(-1)!.content as string).toContain('VALIDATION');
    expect(r.repaired).toBe(true);
  });

  it('JSON tak valid / skema salah → repair; gagal dua kali → INVALID_OUTPUT dan dokumen tak disentuh', async () => {
    const { p } = fakeProvider(['bukan json sama sekali', { reply: '', patch: [], scope: 'element' }]);
    const original = project();
    await expect(runEdit(p, input({ project: original }))).rejects.toMatchObject({ code: 'INVALID_OUTPUT' });
    expect(original).toEqual(project());
  });

  it('needsRegenerate: patch diabaikan (tidak ada perubahan diam-diam) dan dokumen = asli', async () => {
    const { p } = fakeProvider([{ reply: 'Ini perlu desain ulang.', patch: [], scope: 'scene', needsRegenerate: { sceneIds: ['s1'], reason: 'Tema 3D berbeda total' } }]);
    const r = await runEdit(p, input({ request: 'ubah total jadi tema 3D' }));
    expect(r.needsRegenerate).toEqual({ sceneIds: ['s1'], reason: 'Tema 3D berbeda total' });
    expect(r.ops).toEqual([]);
    expect(r.doc).toEqual(project());
  });

  it('hanya menjawab (patch kosong) = tanpa operasi', async () => {
    const { p } = fakeProvider([{ reply: 'Judulnya sudah besar.', patch: [], scope: 'element' }]);
    const r = await runEdit(p, input({ request: 'apakah judulnya sudah besar?' }));
    expect(r.ops).toEqual([]);
    expect(r.inverse).toEqual([]);
  });

  it('keluaran terpotong / ditolak model → AIError yang sesuai', async () => {
    const trunc = { id: 'anthropic', async *streamStructured(): AsyncGenerator<StreamChunk> { yield { type: 'text', text: '{"reply":"x' }; yield { type: 'done', usage: { input: 1, output: 1 }, stopReason: 'max_tokens' }; } } as unknown as LLMProvider;
    await expect(runEdit(trunc, input())).rejects.toMatchObject({ code: 'OUTPUT_TRUNCATED' });
    const refuse = { id: 'anthropic', async *streamStructured(): AsyncGenerator<StreamChunk> { yield { type: 'done', usage: { input: 1, output: 0 }, stopReason: 'refusal' }; } } as unknown as LLMProvider;
    await expect(runEdit(refuse, input())).rejects.toBeInstanceOf(AIError);
  });

  it('skema EditOutput ketat: bidang asing ditolak', () => {
    expect(EditOutput.safeParse({ ...good, ekstra: 1 }).success).toBe(false);
    expect(EditOutput.safeParse(good).success).toBe(true);
  });
});

describe('projectOutline — elemen code', () => {
  it('source lengkap hanya bila elemen code dipilih; selain itu diringkas (hemat token)', async () => {
    const { createEmptyProject } = await import('@gerak/scene-spec');
    const d = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
    const source = "return '" + 'x'.repeat(500) + "';";
    d.scenes.push({ id: 's1', storyboardId: 'sb1', name: 's', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false, ambient: [], background: { kind: 'solid', color: '#000' },
      elements: [{ id: 'kode', name: 'Kode', type: 'code', from: 0, mode: 'svg', source, a11yLabel: 'Gelombang', props: [{ name: 'amp', value: 3 }], transform: { x: 0, y: 0, width: 100, height: 100 } }] } as never);
    const scoped = projectOutline(d, { sceneId: 's1' });
    expect(scoped).not.toContain('x'.repeat(500));
    expect(scoped).toContain('Gelombang');
    expect(scoped).toContain('"amp"');
    expect(projectOutline(d, { sceneId: 's1', elementId: 'kode' })).toContain('x'.repeat(500));
  });
});

describe('editRequest — allowCode', () => {
  it('dokumen API elemen code hanya di system EDIT bila allowCode', async () => {
    const { createEmptyProject } = await import('@gerak/scene-spec');
    const project = createEmptyProject({ title: 't', aspect: '9:16', themeId: 'kids-cartoon', id: 'p1', seed: 1, now: new Date('2026-01-01T00:00:00Z') });
    const sys = (allowCode: boolean) => editRequest({ project, request: 'x', uiLanguage: 'id', allowCode }).system!.map((b) => b.text).join('\n');
    expect(sys(false)).not.toContain('api.props');
    expect(sys(true)).toContain('api.props');
  });
});

