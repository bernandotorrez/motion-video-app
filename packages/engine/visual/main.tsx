import '@fontsource/baloo-2/latin-700.css';
import '@fontsource/baloo-2/latin-800.css';
import '@fontsource/plus-jakarta-sans/latin-400.css';
import '@fontsource/plus-jakarta-sans/latin-700.css';
import '@fontsource/plus-jakarta-sans/latin-800.css';
import { createEmptyProject } from '@gerak/scene-spec';
import { getTheme, resolveThemeLut, resolveThemeSvg, toRenderTheme } from '@gerak/themes';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { Composition, ReadinessRegistry } from '../src';
import { CASES, THEME } from './cases';

declare global {
  interface Window {
    /** true setelah font/aset siap dan frame tergambar: sinyal bagi Playwright. */
    __gerakReady?: boolean;
    __gerakCaseIds?: string[];
    __gerakWarnings?: string[];
    __gerakSetFrame?: (frame: number) => Promise<void>;
  }
}

window.__gerakCaseIds = CASES.map((c) => c.id);
window.__gerakWarnings = [];

const params = new URLSearchParams(location.search);
const previewThemeId = params.get('previewTheme');
const id = params.get('case');
const found = CASES.find((c) => c.id === id);
const readiness = new ReadinessRegistry();

if (previewThemeId) {
  const themeDef = getTheme(previewThemeId);
  if (themeDef && themeDef.fewShotScenes.length > 0) {
    const baseDoc = createEmptyProject({
      id: `preview-${themeDef.id}`,
      title: themeDef.name.id,
      brief: themeDef.description.id,
      aspect: '9:16',
      themeId: themeDef.id,
      seed: 7,
      now: new Date('2026-11-22T00:00:00Z'),
    });
    const doc = { ...baseDoc, scenes: themeDef.fewShotScenes.slice(0, 2) };
    const renderTheme = toRenderTheme(themeDef.id);
    const width = Number(params.get('width') ?? 360);
    const root = createRoot(document.getElementById('root')!);
    const draw = (f: number) =>
      flushSync(() =>
        root.render(
          <Composition
            doc={doc}
            frame={f}
            theme={renderTheme}
            svgSource={resolveThemeSvg}
            lutSource={resolveThemeLut}
            mode="render"
            outputWidth={width}
            readiness={readiness}
            reportWarning={(m) => window.__gerakWarnings?.push(m)}
          />,
        ),
      );
    const waitFrame = () =>
      readiness
        .waitUntilReady()
        .then(() => document.fonts.ready)
        .then(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
    window.__gerakSetFrame = async (f: number) => {
      draw(f);
      await waitFrame();
    };
    draw(0);
    void waitFrame().then(() => {
      window.__gerakReady = true;
    });
  }
} else if (found) {
  createRoot(document.getElementById('root')!).render(
    <Composition
      doc={found.doc}
      frame={found.frame}
      theme={found.theme ?? THEME}
      mode="render"
      // Prop uji: `test/frame` dan `test/ship` → visual/assets; id `test/*` lain (galeri recipe) memakai kapal sebagai pengganti.
      assetUrl={(id) => (id.startsWith('test/') ? `/assets/test-${id === 'test/frame' || id === 'test/ship' ? id.slice(5) : 'ship'}.svg` : undefined)}
      outputWidth={found.width ?? 360}
      readiness={readiness}
      reportWarning={(m) => window.__gerakWarnings?.push(m)}
    />,
  );
  void readiness.waitUntilReady().then(() => document.fonts.ready).then(() => requestAnimationFrame(() => requestAnimationFrame(() => { window.__gerakReady = true; })));
}
