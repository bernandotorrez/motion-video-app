import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { getTheme } from './registry';
import { analyzeThemeSwitch, switchProjectTheme } from './switchTheme';

describe('T-076 Ganti tema seluruh proyek', () => {
  it('memetakan token, captionPreset, look, serta libraryId saat berpindah tema sambil mempertahankan teks dan timing', () => {
    const sourceTheme = getTheme('cinematic-story')!;
    const doc = createEmptyProject({
      id: 'switch-test',
      title: 'Tes Ganti Tema',
      brief: 'Sejarah',
      aspect: '9:16',
      themeId: 'cinematic-story',
    });
    doc.scenes = sourceTheme.fewShotScenes.slice(0, 2).map((s) => structuredClone(s));
    const originalTexts = doc.scenes.map((s) => s.elements.filter((e) => e.type === 'text').map((e) => e.text));
    const originalDurations = doc.scenes.map((s) => s.durationInFrames);

    const report = switchProjectTheme(doc, 'flat-2d');
    expect(doc.settings.themeId).toBe('flat-2d');
    expect(doc.captions.style.preset).toBe('bold-pop');
    expect(report.mappedAssets.length).toBeGreaterThan(0);

    // Teks dan timing adegan 100% dipertahankan
    expect(doc.scenes.map((s) => s.durationInFrames)).toEqual(originalDurations);
    expect(doc.scenes.map((s) => s.elements.filter((e) => e.type === 'text').map((e) => e.text))).toEqual(originalTexts);
  });

  it('mengidentifikasi elemen tak terpetakan (mis. sceneKit saat target tidak punya kits) dan mengubahnya menjadi request regenerasi AI', () => {
    const sourceTheme = getTheme('cinematic-story')!;
    const doc = createEmptyProject({ id: 'switch-unmapped', title: 'Unmapped', brief: 'x', aspect: '9:16', themeId: 'cinematic-story' });
    doc.scenes = [structuredClone(sourceTheme.fewShotScenes[0]!)];

    const analysis = analyzeThemeSwitch(doc, 'kinetic-type');
    expect(analysis.unmappedElements.length).toBeGreaterThan(0);

    switchProjectTheme(doc, 'kinetic-type');
    expect(doc.settings.themeId).toBe('kinetic-type');
    expect(doc.scenes[0]!.sceneKit).toBeUndefined();
    const regenReq = doc.scenes[0]!.elements.find((e) => e.type === 'illustration' && 'request' in e.source);
    expect(regenReq).toBeDefined();
  });
});
