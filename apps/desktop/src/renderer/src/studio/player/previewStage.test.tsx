import { buildTimeline } from '@gerak/engine';
import specV1 from '../../../../../../../tests/fixtures/spec-v1.json';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../../i18n';
import { PlayerController } from './PlayerController';
import { PreviewStage } from './PreviewStage';

// Fixture hanya punya satu adegan: gandakan dengan id & nama berbeda agar ada tiga adegan.
const base = specV1 as unknown as { settings: { fps: number }; scenes: { id: string; name: string }[] };
const doc = {
  settings: base.settings,
  scenes: [1, 2, 3].map((n) => ({ ...base.scenes[0]!, id: `s${n}`, name: `Adegan ${n}` })),
};
const i18n = await createI18n('id');

function setup() {
  const timeline = buildTimeline(doc as never);
  const controller = new PlayerController({ fps: (doc.settings as { fps: number }).fps, starts: timeline.starts, total: timeline.total });
  const html = () => renderToStaticMarkup(
    <I18nextProvider i18n={i18n}><PreviewStage controller={controller} doc={doc as never} initialWidth={480} /></I18nextProvider>,
  );
  return { controller, html };
}

describe('PreviewStage', () => {
  it('menampilkan frame pemutar sebagai region berlabel adegan', () => {
    const { controller, html } = setup();
    expect(html()).toContain('role="region"');
    expect(html()).toMatch(/Pratinjau video, adegan 1 dari \d+: /);
    controller.seekToScene(1);
    expect(html()).toMatch(/adegan 2 dari/);
  });

  it('frame yang sama → markup identik; frame berbeda → markup berbeda', () => {
    const { controller, html } = setup();
    controller.seek(20);
    const a = html();
    expect(html()).toBe(a);
    controller.seek(21);
    expect(html()).not.toBe(a);
  });

  it('proyek tanpa adegan menampilkan keadaan kosong', () => {
    const empty = { settings: doc.settings, scenes: [] };
    const controller = new PlayerController({ fps: 30, starts: [], total: 0 });
    const out = renderToStaticMarkup(
      <I18nextProvider i18n={i18n}><PreviewStage controller={controller} doc={empty as never} /></I18nextProvider>,
    );
    expect(out).toContain('Belum ada adegan untuk dipratinjau.');
  });
});
