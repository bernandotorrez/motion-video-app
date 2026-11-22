import type { SceneElementData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createStageContext, StageProvider, type StageOptions } from '../stage/context';
import { ElementView } from './ElementView';

const MASCOT_SVG = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 240">
  <g id="part-body" data-pivot="0.5,0.8">
    <circle cx="100" cy="140" r="60" fill="var(--p-primary, #FF5E5B)" />
    <circle cx="100" cy="70" r="45" fill="var(--p-primary, #FF5E5B)" />
    <g id="part-eyes">
      <circle cx="84" cy="64" r="6" fill="var(--p-outline, #1E1B4B)" />
      <circle cx="116" cy="64" r="6" fill="var(--p-outline, #1E1B4B)" />
      <g id="part-pupils"><circle cx="86" cy="63" r="2" fill="#FFF" /><circle cx="118" cy="63" r="2" fill="#FFF" /></g>
    </g>
    <g id="part-mouth-closed"><path d="M88 86 Q100 94 112 86" stroke="#1E1B4B" stroke-width="4" fill="none" /></g>
    <g id="part-mouth-open"><ellipse cx="100" cy="90" rx="12" ry="9" fill="#1E1B4B" /></g>
  </g>
  <g id="pose-idle"><rect x="35" y="130" width="16" height="40" rx="8" fill="var(--p-accent, #FFD23F)" /></g>
  <g id="pose-wave"><g id="part-arm-wave" data-pivot="0.8,0.8"><rect x="150" y="60" width="16" height="48" rx="8" fill="var(--p-accent, #FFD23F)" /></g></g>
  <g id="pose-point"><rect x="150" y="115" width="40" height="14" rx="7" fill="var(--p-accent, #FFD23F)" /></g>
</svg>`.trim();

function renderChar(el: Partial<Extract<SceneElementData, { type: 'character' }>>, frame = 10, extra: Partial<StageOptions> = {}) {
  const warnings: string[] = [];
  const stage = createStageContext({
    width: 1080,
    height: 1920,
    fps: 30,
    seed: 7,
    theme: { colors: { primary: '#C92A2D', accent: '#FFD23F', outline: '#1E1B4B' }, fonts: { display: 'Baloo 2', body: 'Plus Jakarta Sans' } },
    svgSource: (id) => (id === 'kids/mascot-bear' ? MASCOT_SVG : undefined),
    reportWarning: (m) => warnings.push(m),
    ...extra,
  });
  const charEl = {
    id: 'm1',
    name: 'Maskot',
    type: 'character',
    from: 0,
    transform: { x: 0, y: 0 },
    libraryId: 'kids/mascot-bear',
    ...el,
  } as SceneElementData;

  const html = renderToStaticMarkup(
    <StageProvider value={stage}>
      <ElementView el={charEl} frame={frame} sceneDuration={150} />
    </StageProvider>,
  );
  return { html, warnings };
}

describe('CharacterView (AC T-108)', () => {
  it('AC: mengganti pose sesuai spec — hanya pose aktif yang tampil', () => {
    const idle = renderChar({ pose: 'idle' });
    expect(idle.html).toContain('data-gk-pose="idle"');
    expect(idle.html).toMatch(/id="pose-idle"[^>]*style="[^"]*display:inline/);
    expect(idle.html).toMatch(/id="pose-wave"[^>]*style="[^"]*display:none/);

    const wave = renderChar({ pose: 'wave' }, 20);
    expect(wave.html).toContain('data-gk-pose="wave"');
    expect(wave.html).toMatch(/id="pose-wave"[^>]*style="[^"]*display:inline/);
    expect(wave.html).toMatch(/id="pose-idle"[^>]*style="[^"]*display:none/);
    expect(wave.html).toContain('rotate('); // part-arm-wave berayun saat pose wave

    const point = renderChar({ pose: 'point' });
    expect(point.html).toContain('data-gk-pose="point"');
    expect(point.html).toMatch(/id="pose-point"[^>]*style="[^"]*display:inline/);
  });

  it('AC: mulut bergerak HANYA saat ada amplitudo VO > 0,05', () => {
    // Tanpa voiceLevel (walaupun talking: true): mulut tetap tertutup!
    const noVo = renderChar({ pose: 'idle', talking: true }, 15);
    expect(noVo.html).toContain('data-gk-mouth-open="false"');
    expect(noVo.html).toMatch(/id="part-mouth-closed"[^>]*style="[^"]*display:inline/);
    expect(noVo.html).toMatch(/id="part-mouth-open"[^>]*style="[^"]*display:none/);

    // Ada voiceLevel <= 0,05 (hening di antara kata): mulut tertutup.
    const silent = renderChar({ pose: 'idle', talking: true }, 15, { voiceLevel: () => 0.02 });
    expect(silent.html).toContain('data-gk-mouth-open="false"');

    // Ada voiceLevel > 0,05: mulut terbuka mengikuti amplitudo.
    const speaking = renderChar({ pose: 'idle', talking: true }, 15, { voiceLevel: () => 0.8 });
    expect(speaking.html).toContain('data-gk-mouth-open="true"');
    expect(speaking.html).toContain('data-gk-mouth-value="0.8"');
    expect(speaking.html).toMatch(/id="part-mouth-open"[^>]*style="[^"]*display:inline/);
    expect(speaking.html).toMatch(/id="part-mouth-closed"[^>]*style="[^"]*display:none/);

    // Bila talking: false secara eksplisit: tetap tertutup meski ada suara VO lain.
    const muted = renderChar({ pose: 'idle', talking: false }, 15, { voiceLevel: () => 0.9 });
    expect(muted.html).toContain('data-gk-mouth-open="false"');
  });

  it('id library hilang → placeholder Missing + peringatan, bukan crash', () => {
    const missing = renderChar({ libraryId: 'kids/tidak-ada' });
    expect(missing.html).toContain('data-gk-missing');
  });
});
