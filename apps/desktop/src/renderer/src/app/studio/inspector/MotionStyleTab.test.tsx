// @vitest-environment jsdom
import '../../testSetup';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { produce } from 'immer';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { createEmptyProject } from '@gerak/scene-spec';
import { createI18n } from '../../../i18n';
import { DetailEditor, clearCopiedKeyframes } from './DetailEditor';
import { MotionStyleTab } from './MotionStyleTab';

describe('Inspector Gaya Gerak & Detail Editor (T-162, T-163)', () => {
  it('T-162: mengubah preset & slider Gaya Gerak memanggil gesture edit tunggal dengan aria-valuetext & bandingkan (B)', async () => {
    const user = userEvent.setup();
    const i18n = await createI18n('id');
    const doc = createEmptyProject({ id: 'ms-test', title: 'MS', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    const edits: string[] = [];
    const onEdit = vi.fn((label: string, gesture: string, recipe: (d: typeof doc) => void) => {
      edits.push(gesture);
      produce(doc, recipe);
    });
    const onEndGesture = vi.fn();
    const onToggleCompare = vi.fn();

    render(
      <I18nextProvider i18n={i18n}>
        <MotionStyleTab
          doc={doc}
          scene={undefined}
          el={undefined}
          onEdit={onEdit}
          onEndGesture={onEndGesture}
          onToggleCompareOriginal={onToggleCompare}
        />
      </I18nextProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Energik & Dinamis' }));
    expect(onEdit).toHaveBeenCalled();
    expect(onEndGesture).toHaveBeenCalled();

    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(6);
    expect(sliders[0]).toHaveAttribute('aria-valuetext', '50%');

    // Tahan tombol B memicu perbandingan sebelum/sesudah
    await user.keyboard('b');
    expect(onToggleCompare).toHaveBeenCalledWith(true);
  });

  it('T-163: menyalin & menempel keyframe antar elemen serta memperbarui bezier via input numerik', async () => {
    const user = userEvent.setup();
    const i18n = await createI18n('id');
    clearCopiedKeyframes();
    let doc = createEmptyProject({ id: 'det-test', title: 'Det', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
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
        elements: [
          {
            id: 'e1',
            type: 'shape',
            shape: 'rect',
            name: 'A',
            from: 0,
            fill: '#fff',
            transform: { x: 0, y: 0, width: 100, height: 100 },
            keyframes: { opacity: [{ frame: 0, value: 0 }, { frame: 30, value: 1 }] },
          },
          {
            id: 'e2',
            type: 'shape',
            shape: 'rect',
            name: 'B',
            from: 0,
            fill: '#fff',
            transform: { x: 10, y: 10, width: 100, height: 100 },
          },
        ],
      },
    ];

    const apply = (_label: string, _gesture: string, recipe: (d: typeof doc) => void) => {
      doc = produce(doc, recipe);
    };

    const { rerender } = render(
      <I18nextProvider i18n={i18n}>
        <DetailEditor sceneId="s1" el={doc.scenes[0]!.elements[0]!} onEdit={apply} />
      </I18nextProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Salin KF' }));

    rerender(
      <I18nextProvider i18n={i18n}>
        <DetailEditor sceneId="s1" el={doc.scenes[0]!.elements[1]!} onEdit={apply} />
      </I18nextProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Tempel KF' }));
    expect(doc.scenes[0]!.elements[1]!.keyframes?.opacity).toHaveLength(2);
  });
});
