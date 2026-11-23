import { describe, expect, it } from 'vitest';
import { createEmptyProject } from './helpers';
import { reframeDocumentForAspect } from './reframe';
import { exportCaptionsSrt, exportCaptionsVtt } from './subtitleExport';
import { estimateTextBox, safeRect } from './geometry';

describe('Reframe multi-rasio & ekspor subtitle (T-165, T-094)', () => {
  it('T-165: satu proyek 9:16 bisa diadaptasi ke 4 rasio dengan teks tetap di dalam safe area masing-masing', () => {
    const base = createEmptyProject({ id: 'rf-1', title: 'Multi', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    base.scenes = [
      {
        id: 's1',
        storyboardId: 'sb1',
        name: 'Adegan 1',
        recipe: 'quote-kinetic',
        durationInFrames: 90,
        durationLocked: false,
        background: { kind: 'solid', color: '$bg' },
        ambient: [],
        elements: [
          {
            id: 't1',
            type: 'text',
            name: 'Judul',
            from: 0,
            text: 'Judul Utama',
            style: { font: '$display', size: 68, weight: 700, align: 'center', color: '$ink', lineHeight: 1.2 },
            transform: { x: 0, y: 400, width: 760 },
          },
        ],
      },
    ];

    for (const aspect of ['9:16', '16:9', '1:1', '4:5'] as const) {
      const adapted = reframeDocumentForAspect(base, aspect);
      expect(adapted.settings.aspect).toBe(aspect);
      const safe = safeRect(adapted.settings);
      const el = adapted.scenes[0]!.elements[0]!;
      expect(el.type).toBe('text');
      if (el.type === 'text') {
        const box = estimateTextBox({
          text: el.text,
          size: el.style.size,
          lineHeight: el.style.lineHeight,
          width: el.transform.width,
          maxWidth: el.maxWidth,
          anchor: el.transform.anchor,
          x: el.transform.x,
          y: el.transform.y,
        });
        expect(box.left).toBeGreaterThanOrEqual(safe.left - 1);
        expect(box.right).toBeLessThanOrEqual(safe.right + 1);
        expect(box.top).toBeGreaterThanOrEqual(safe.top - 1);
        expect(box.bottom).toBeLessThanOrEqual(safe.bottom + 1);
      }
    }
  });

  it('T-094: SRT dan WebVTT dihasilkan sinkron dengan word timings VO', () => {
    const doc = createEmptyProject({ id: 'sub-1', title: 'Sub', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    doc.scenes = [
      {
        id: 's1',
        storyboardId: 'sb1',
        name: 'S1',
        recipe: 'quote-kinetic',
        durationInFrames: 90,
        durationLocked: false,
        background: { kind: 'solid', color: '$bg' },
        ambient: [],
        elements: [],
      },
    ];
    doc.audio.voiceover = [
      {
        sceneId: 'sb1',
        assetPath: 'assets/vo.wav',
        durationInFrames: 60,
        voiceId: 'gemini-Aoede',
        words: [
          { text: 'Halo', startFrame: 0, endFrame: 15 },
          { text: 'dunia', startFrame: 15, endFrame: 45 },
        ],
      },
    ];

    const srt = exportCaptionsSrt(doc);
    const vtt = exportCaptionsVtt(doc);
    expect(srt).toContain('00:00:00,000 --> 00:00:01,500');
    expect(srt).toContain('Halo dunia');
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('00:00:00.000 --> 00:00:01.500');
  });
});
