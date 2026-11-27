import { describe, expect, it } from 'vitest';
import { createEmptyProject } from '@gerak/scene-spec';
import type { LibraryItem } from '@gerak/ai';
import { buildSceneContext } from './sceneContext';

const project = (themeId: 'kids-cartoon' | 'flat-2d' = 'kids-cartoon') => createEmptyProject({ title: 't', aspect: '9:16', themeId, id: 'p1', seed: 1 });
const userItem = { id: 'user/kapal-saya-12345678', kind: 'prop', tags: { id: ['kapal'], en: ['ship'] }, description: 'Kapal saya', parts: [{ id: 'sail-front' }] } as unknown as LibraryItem;

describe('buildSceneContext', () => {
  it('libraryIds.illustration memuat id pustaka tema DAN item pengguna; ikon diteruskan; warna tema ter-resolve', () => {
    const icons = new Set(['phosphor/rocket']);
    const { validation, library } = buildSceneContext(project(), [userItem], icons);
    expect(validation.libraryIds?.illustration?.has('user/kapal-saya-12345678')).toBe(true);
    expect((validation.libraryIds?.illustration?.size ?? 0)).toBeGreaterThan(1);
    expect(validation.icons).toBe(icons);
    expect(validation.resolveColor?.('$ink')).toMatch(/^#[0-9a-f]{6}$/i);
    expect(library).toBeDefined();
  });

  it('tanpa item pengguna dan tema tanpa pustaka → library tetap sesuai item tema; bukan error', () => {
    const { library } = buildSceneContext(project('flat-2d'), [], new Set());
    expect(library === undefined || typeof library.search === 'function').toBe(true);
  });
});
