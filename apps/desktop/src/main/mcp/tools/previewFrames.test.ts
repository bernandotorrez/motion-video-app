import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData, type SceneData } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { previewFramesTool } from './previewFrames';

const cinematic = JSON.parse(readFileSync(new URL('../../../../../../tests/fixtures/spec-v3-cinematic.json', import.meta.url), 'utf8')) as { scenes: SceneData[] };
const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const project = (withScene = true): ProjectDocumentData => {
  const d = createEmptyProject({ title: 'Uji', aspect: '9:16', themeId: 'cinematic-story', id: 'p1', seed: 1 });
  if (withScene) {
    d.storyboard.push({ id: 'sb1', order: 0, title: 'A', narration: '', visualIntent: 'x', targetDurationSec: 6, status: 'ready' } as never);
    d.scenes.push({ ...structuredClone(cinematic.scenes[0]!), id: 's1', storyboardId: 'sb1' });
  }
  return d;
};
const setup = (withScene = true) => {
  const calls: { doc: ProjectDocumentData; frames: readonly number[]; width: number }[] = [];
  const t = fakeServices({ docs: [project(withScene)] }, {
    frames: async (doc, frames, width) => {
      calls.push({ doc, frames, width });
      return frames.map(() => PNG);
    },
  });
  return { ...t, calls };
};
const run = (t: ReturnType<typeof setup>, input: Record<string, unknown>) => previewFramesTool.run(previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1', ...input }), ctxFor(t.services));

describe('gerak_preview_frames', () => {
  it('bawaan: 3 frame di 25/60/95% durasi dan lebar 540; keluaran satu teks + satu PNG per frame', async () => {
    const t = setup();
    const r = await run(t, {});
    expect(r.isError).toBeFalsy();
    expect(t.calls).toHaveLength(1);
    expect(t.calls[0]!.frames).toEqual([41, 98, 156]); // 165 frame: last=164 → 25%, 60%, 95%
    expect(t.calls[0]!.width).toBe(540);
    expect(r.content.map((c) => c.type)).toEqual(['text', 'image', 'image', 'image']);
    expect(r.content[1]).toEqual({ type: 'image', data: PNG.toString('base64'), mimeType: 'image/png' });
    expect(textOf(r)).toContain('41');
  });

  it('dokumen yang dirender hanya berisi adegan itu dan storyboard-nya', async () => {
    const t = setup();
    await run(t, { frames: [0] });
    expect(t.calls[0]!.doc.scenes.map((s) => s.id)).toEqual(['s1']);
    expect(t.calls[0]!.doc.storyboard.map((s) => s.id)).toEqual(['sb1']);
  });

  it('frame di luar rentang → isError menyebut rentang sah 0..durasi-1 (Review Focus 2); tidak merender', async () => {
    const t = setup();
    for (const frames of [[0, 9999], [-1], [165]]) {
      const r = await run(t, { frames });
      expect(r.isError, frames.join()).toBe(true);
      expect(textOf(r)).toContain('0..164');
    }
    expect(t.calls).toHaveLength(0);
  });

  it('skema: > 4 frame, width 721 atau 15, frame non-bulat ditolak', () => {
    expect(() => previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1', frames: [0, 1, 2, 3, 4] })).toThrow();
    expect(() => previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1', width: 721 })).toThrow();
    expect(() => previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1', width: 15 })).toThrow();
    expect(() => previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1', frames: [1.5] })).toThrow();
  });

  it('proyek tanpa adegan, sceneId tak dikenal dan projectId tak dikenal → isError jelas', async () => {
    const empty = setup(false);
    const r0 = await run(empty, {});
    expect(r0.isError).toBe(true);
    expect(textOf(r0)).toMatch(/no scenes/i);
    const t = setup();
    const r1 = await run(t, { sceneId: 'hantu' });
    expect(r1.isError).toBe(true);
    expect(textOf(r1)).toContain('s1');
    const r2 = await previewFramesTool.run(previewFramesTool.input.parse({ projectId: 'nope', sceneId: 's1' }), ctxFor(t.services));
    expect(r2.isError).toBe(true);
    expect(t.calls).toHaveLength(0);
  });

  it('sinyal batal diteruskan ke perender frame', async () => {
    let seen: AbortSignal | undefined;
    const t = fakeServices({ docs: [project()] }, { frames: async (_d, f, _w, signal) => ((seen = signal), f.map(() => PNG)) });
    const ac = new AbortController();
    await previewFramesTool.run(previewFramesTool.input.parse({ projectId: 'p1', sceneId: 's1' }), { ...ctxFor(t.services), signal: ac.signal });
    expect(seen).toBe(ac.signal);
  });
});
