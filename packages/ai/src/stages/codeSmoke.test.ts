import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { LLMSceneData, SceneData } from '@gerak/scene-spec';
import { warmIconSearch } from '../icons/search';
import { buildScenePrompt } from '../prompts/build';
import type { LLMProvider, StructuredRequest, StructuredResult } from '../providers/types';
import { ANIMATE_THEME, animateProject, animateResponses, resolveAnimateColor } from './__fixtures__/animateCase';
import { animate } from './animate';
import { applyCodeSmoke, replaceCodeWithIllustration, type CodeSmokeTester } from './codeSmoke';
import { generateScenes } from './repair';

beforeAll(async () => {
  await warmIconSearch();
}, 60_000);

const CODE = {
  id: 'kode', name: 'Gelombang', type: 'code', from: 0, depth: 0.2, mode: 'svg', a11yLabel: 'Gelombang biru merambat',
  transform: { x: 0, y: 100, width: 600, height: 200 }, source: "return '<polyline points=\"0,0 10,10\"/>';", props: [{ name: 'color', value: '$accent' }],
};
const project = animateProject();
const withCode = (r: LLMSceneData, source = CODE.source): LLMSceneData => ({ ...r, elements: [...r.elements, { ...CODE, source } as never] });

function scripted(handler: (req: StructuredRequest<unknown>, call: number) => unknown) {
  const calls: StructuredRequest<unknown>[] = [];
  const provider = {
    id: 'anthropic',
    structured: async (req: StructuredRequest<unknown>): Promise<StructuredResult> => {
      const call = calls.push(req) - 1;
      const data = handler(req, call);
      return { data, rawText: JSON.stringify(data), usage: { input: 10, output: 5 }, stopReason: 'end_turn' };
    },
  } as unknown as LLMProvider;
  return { provider, calls };
}
const userText = (req: StructuredRequest<unknown>) => {
  const c = req.messages[req.messages.length - 1]!.content;
  return typeof c === 'string' ? c : c.map((p) => (p.type === 'text' ? p.text : '')).join('');
};
const oneScene = { scenes: [{ storyboardId: project.storyboard[0]!.id }] };
const base = { project, theme: ANIMATE_THEME, validation: { resolveColor: resolveAnimateColor }, ...oneScene };

describe('prompt SCENE', () => {
  it('dokumen API elemen code hanya ada bila allowCode', () => {
    const p = { canvas: { width: 1080, height: 1920, fps: 30, aspect: '9:16' as const }, theme: ANIMATE_THEME, index: 1, total: 1, scene: { title: 't', layoutHint: 'title', narration: '', onScreenText: '', visualIntent: 'x' }, durationInFrames: 90, iconCandidates: [], libraryCandidates: [], userAssets: [] };
    const sys = (allowCode: boolean) => buildScenePrompt({ ...p, allowCode } as never).system.map((b) => b.text).join('\n');
    expect(sys(false)).not.toContain('api.props');
    expect(sys(true)).toContain('api.props');
    expect(sys(true)).toContain('rand(i)');
  });
});

describe('animate — allowCode', () => {
  it('tanpa allowCode: elemen code dari model diganti ilustrasi request + peringatan', async () => {
    const responses = animateResponses(project);
    const { provider } = scripted(() => withCode(responses[0]!));
    const r = await animate(provider, { ...base, allowCode: false });
    const o = r.outcomes[0]!;
    if (o.status !== 'ok') throw new Error(o.status);
    const el = o.scene.elements.find((e) => e.id === 'kode')!;
    expect(el).toMatchObject({ type: 'illustration', source: { request: 'Gelombang biru merambat' } });
    expect(o.scene.validation?.warnings.join(' ')).toContain('Pro');
  });

  it('dengan allowCode: elemen code dipertahankan', async () => {
    const responses = animateResponses(project);
    const { provider } = scripted(() => withCode(responses[0]!));
    const r = await animate(provider, { ...base, allowCode: true });
    const o = r.outcomes[0]!;
    expect(o.status === 'ok' && o.scene.elements.find((e) => e.id === 'kode')?.type).toBe('code');
  });
});

describe('uji asap runtime', () => {
  it('replaceCodeWithIllustration mempertahankan id, waktu, posisi, depth', () => {
    const scene = { id: 's', elements: [{ ...CODE, duration: 40 }] } as unknown as SceneData;
    expect(replaceCodeWithIllustration(scene, 'kode').elements[0]).toMatchObject({ id: 'kode', type: 'illustration', from: 0, duration: 40, depth: 0.2, transform: CODE.transform, source: { request: CODE.a11yLabel } });
  });

  it('applyCodeSmoke: tanpa tester → adegan apa adanya; tester gagal → failure', async () => {
    const scene = { id: 's', elements: [CODE] } as unknown as SceneData;
    expect(await applyCodeSmoke(scene, undefined, 30)).toEqual({ scene });
    const failing: CodeSmokeTester = async () => ({ ok: false, phase: 'draw', message: 'api.x is undefined' });
    expect((await applyCodeSmoke(scene, failing, 30)).failure).toEqual({ elementId: 'kode', phase: 'draw', message: 'api.x is undefined' });
  });

  it('gagal sekali → satu putaran REPAIR dengan pesan galat runtime, lalu lolos dan kode dipertahankan', async () => {
    const responses = animateResponses(project);
    const { provider, calls } = scripted((_req, call) => withCode(responses[0]!, call === 0 ? 'return api.x.y;' : CODE.source));
    const tester = vi.fn<CodeSmokeTester>(async (_s, el) => (el.source.includes('api.x.y') ? { ok: false, phase: 'draw', message: "Cannot read properties of undefined (reading 'y')" } : { ok: true }));
    const res = await generateScenes(provider, { ...base, allowCode: true, codeSmoke: tester });
    const r = res.results[0]!;
    expect(r.status).toBe('ready');
    expect(r.status === 'ready' && r.scene.elements.find((e) => e.id === 'kode')?.type).toBe('code');
    expect(calls).toHaveLength(2);
    expect(userText(calls[1]!)).toContain("reading 'y'");
    expect(userText(calls[1]!)).toContain('draw');
  });

  it('gagal dua kali → elemen code diganti ilustrasi request + peringatan; adegan tetap ready', async () => {
    const responses = animateResponses(project);
    const { provider } = scripted(() => withCode(responses[0]!, 'return api.x.y;'));
    const tester: CodeSmokeTester = async () => ({ ok: false, phase: 'timeout', message: 'macet' });
    const res = await generateScenes(provider, { ...base, allowCode: true, codeSmoke: tester });
    const r = res.results[0]!;
    if (r.status !== 'ready') throw new Error(r.status);
    expect(r.scene.elements.find((e) => e.id === 'kode')).toMatchObject({ type: 'illustration', source: { request: CODE.a11yLabel } });
    expect(r.scene.validation?.warnings.join(' ')).toContain('macet');
  });
});
