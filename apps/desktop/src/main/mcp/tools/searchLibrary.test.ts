import { beforeAll, describe, expect, it } from 'vitest';
import { warmIconSearch, type LibraryItem } from '@gerak/ai';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { searchLibraryTool } from './searchLibrary';

beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

const userItem = { id: 'user/kapal-saya-12345678', kind: 'prop', tags: { id: ['kapal'], en: ['ship'] }, description: 'Kapal saya sendiri', parts: [{ id: 'sail-front' }] } as unknown as LibraryItem;
const run = async (input: unknown, userItems: LibraryItem[] = []) => {
  const { services } = fakeServices({ userItems });
  return searchLibraryTool.run(searchLibraryTool.input.parse(input), ctxFor(services));
};

describe('gerak_search_library', () => {
  it('menghasilkan baris kandidat dengan id persis (pustaka tema + pustaka pengguna) dan ikon', async () => {
    const text = textOf(await run({ query: 'kapal', themeId: 'kids-cartoon' }, [userItem]));
    expect(text).toContain('user/kapal-saya-12345678');
    expect(text).toContain('(prop)');
    expect(text.toLowerCase()).toContain('icon');
  });

  it('limit di atas 30 ditolak skema; limit bawaan dipakai bila kosong', () => {
    expect(searchLibraryTool.input.safeParse({ query: 'x', limit: 31 }).success).toBe(false);
    expect(searchLibraryTool.input.safeParse({ query: 'x', limit: 30 }).success).toBe(true);
    expect(searchLibraryTool.input.safeParse({ query: '' }).success).toBe(false);
  });

  it('tanpa hasil: petunjuk memakai gerak_import_svg (bukan source.request)', async () => {
    const text = textOf(await run({ query: 'zzqqxxvv' }));
    expect(text).toContain('gerak_import_svg');
    expect(text).not.toContain('source.request');
  });

  it('themeId tak dikenal → isError dengan daftar id sah', async () => {
    const r = await run({ query: 'kapal', themeId: 'nope' });
    expect(r.isError).toBe(true);
    expect(textOf(r)).toContain('kids-cartoon');
  });
});
