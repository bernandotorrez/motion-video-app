import { describe, expect, it } from 'vitest';
import { listThemes } from '@gerak/themes';
import { ASPECTS } from '@gerak/scene-spec';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { allowCodeFor, guideTool } from './guide';

const call = async (input: unknown, opts: Parameters<typeof fakeServices>[0] = {}) => {
  const { services } = fakeServices(opts);
  return guideTool.run(guideTool.input.parse(input), ctxFor(services));
};

describe('gerak_guide', () => {
  it('tanpa argumen: daftar semua tema dan rasio, plus alur kerja alat', async () => {
    const text = textOf(await call({}));
    for (const t of listThemes()) expect(text).toContain(t.id);
    for (const a of ASPECTS) expect(text).toContain(a);
    expect(text).toContain('gerak_write_scene');
    expect(text).toContain('gerak_preview_frames');
  });

  it('aspect tanpa themeId tetap memberi ikhtisar (bukan galat)', async () => {
    const r = await call({ aspect: '16:9' });
    expect(r.isError).toBeUndefined();
    expect(textOf(r)).toContain('cinematic-story');
  });

  it('dengan tema + rasio: panduan lengkap (katalog elemen, ritme, preset baru), tanpa dokumen kode bila tidak diizinkan', async () => {
    const text = textOf(await call({ themeId: 'cinematic-story', aspect: '9:16' }));
    expect(text).toContain('ELEMENT CATALOG');
    expect(text).toContain('BEATS');
    expect(text).toContain('dash-travel');
    expect(text).not.toContain('api.props');
  });

  it('dokumen elemen code hanya bila Pro DAN ai.codeScenes = auto', async () => {
    expect(textOf(await call({ themeId: 'cinematic-story', aspect: '9:16' }, { pro: true, codeScenes: 'auto' }))).toContain('api.props');
    expect(textOf(await call({ themeId: 'cinematic-story', aspect: '9:16' }, { pro: true, codeScenes: 'off' }))).not.toContain('api.props');
    expect(textOf(await call({ themeId: 'cinematic-story', aspect: '9:16' }, { pro: false, codeScenes: 'auto' }))).not.toContain('api.props');
  });

  it('allowCodeFor mengikuti aturan yang sama dengan pipeline AI', () => {
    expect(allowCodeFor(fakeServices({ pro: true, codeScenes: 'auto' }).services)).toBe(true);
    expect(allowCodeFor(fakeServices({ pro: true, codeScenes: 'off' }).services)).toBe(false);
    expect(allowCodeFor(fakeServices({ pro: false, codeScenes: 'auto' }).services)).toBe(false);
  });

  it('themeId tak dikenal → isError dengan daftar id yang sah; rasio tak sah ditolak skema', async () => {
    const r = await call({ themeId: 'tidak-ada', aspect: '9:16' });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('tidak-ada');
    expect(textOf(r)).toContain('kids-cartoon');
    expect(guideTool.input.safeParse({ themeId: 'kids-cartoon', aspect: '3:2' }).success).toBe(false);
  });
});
