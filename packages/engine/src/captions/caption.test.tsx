// @vitest-environment jsdom
import { cleanup, render, within } from '@testing-library/react';
import { createEmptyProject } from '@gerak/scene-spec';
import { afterEach, describe, expect, it } from 'vitest';
import { Composition } from '../scene/Composition';

afterEach(() => cleanup());

const PRESETS = ['clean', 'bold-pop', 'karaoke', 'boxed', 'kids'] as const;

describe('CaptionView di Composition (T-103)', () => {
  it.each(PRESETS)('merender semua 5 preset (%s) beserta penandaan kata aktif', (preset) => {
    const doc = createEmptyProject({ title: 'Cap', aspect: '16:9', themeId: 'flat-2d' });
    doc.captions = {
      enabled: true,
      style: {
        preset,
        position: 'bottom',
        maxWordsPerLine: 5,
        font: 'Plus Jakarta Sans',
        color: '#ffffff',
        highlightColor: '#ffdd00',
        bg: '#0f172a',
      },
    };
    doc.scenes = [
      {
        id: 'sc1',
        storyboardId: 'sb1',
        name: 'S1',
        recipe: 'hero-landscape-title',
        durationInFrames: 90,
        durationLocked: false,
        background: { kind: 'solid', color: '#000000' },
        ambient: [],
        elements: [],
      },
    ];
    doc.audio.voiceover = [
      {
        sceneId: 'sc1',
        assetPath: 'assets/vo1.wav',
        durationInFrames: 90,
        voiceId: 'Kore',
        words: [
          { text: 'Langit', startFrame: 0, endFrame: 15 },
          { text: 'biru', startFrame: 16, endFrame: 35 },
        ],
      },
    ];

    const { container } = render(<Composition doc={doc} frame={20} />);
    const root = container.querySelector('[data-gk-captions]');
    expect(root).not.toBeNull();
    expect(root?.getAttribute('data-preset')).toBe(preset);
    const active = within(container).getByText('biru');
    expect(active.getAttribute('data-active')).toBe('true');
    expect(within(container).getByText('Langit').getAttribute('data-active')).toBeNull();
  });
});
