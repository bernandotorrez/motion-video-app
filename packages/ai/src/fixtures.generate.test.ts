/**
 * Pembuat fixture SINTETIS untuk replay (T-041/T-043). Dinonaktifkan kecuali `GENERATE_FIXTURES=1`:
 *
 *   pnpm --filter @gerak/ai fixtures:synthetic
 *
 * Rekaman sungguhan dibuat dengan `AI_RECORD=1` dan key asli. Jalankan ulang ini hanya bila bentuk permintaan berubah
 * (prompt, skema, model → hash berubah; hapus fixture yatim secara manual).
 */
import { describe, it } from 'vitest';
import { AnthropicProvider } from './providers/anthropic';
import { createAIFetch } from './replay/replay';
import { ANIMATE_THEME, animateProject, animateResponses, resolveAnimateColor } from './stages/__fixtures__/animateCase';
import { ILLUSTRATE_GOOD, ILLUSTRATE_INPUT, ILLUSTRATE_MISSING_PARTS, ILLUSTRATE_UNSAFE } from './stages/__fixtures__/illustrateCase';
import { PLAN_INPUT, PLAN_RESPONSE } from './stages/__fixtures__/planCase';
import { CINE_BRIEF, CINE_PLAN_RESPONSE, goldenLLMScenes, goldenProject, KAWAII_BRIEF, KAWAII_PLAN_RESPONSE } from './stages/__fixtures__/themeCases';
import { illustrate } from './stages/illustrate';
import { createEmptyProject } from '@gerak/scene-spec';
import { planInputFor, promptThemeOf, regenInputFor, themeLibraryItemsFor } from './pipeline';
import { createLibraryIndex } from './library/search';
import { REGEN_RESPONSE } from './stages/__fixtures__/regenCase';
import { regenerateRequest } from './stages/regenerate';
import { SEGMENT_INPUT, SEGMENT_RESPONSE } from './stages/__fixtures__/segmentCase';
import { animateRequest, scenePromptFor } from './stages/animate';
import { generateScenes } from './stages/repair';
import { planRequest, toStoryboard } from './stages/plan';
import { segmentRequest } from './stages/segment';
import { FIXTURES_DIR } from './testing/fixturesDir';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ProjectDocument } from '@gerak/scene-spec';
import { editRequest } from './stages/edit';
import { criticRequest } from './stages/critic';
import { CRITIC_THEME, CRITIC_WEAK_IMPROVE, makeWeakProject, TINY_PNG_BASE64 } from './stages/__fixtures__/criticCase';


const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** Respons SSE bergaya Anthropic dengan teks dipotong kecil agar parser parsial benar-benar teruji. */
function sse(text: string, chunkSize = 48): Response {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const deltas: string[] = [];
  for (let i = 0; i < text.length; i += chunkSize) deltas.push(text.slice(i, i + chunkSize));
  const body = [
    ev('message_start', { message: { id: 'msg_synthetic', type: 'message', role: 'assistant', model: 'claude-sonnet-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1800, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ...deltas.map((t) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: Math.ceil(text.length / 4) } }),
    ev('message_stop', {}),
  ].join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const models = {
  data: [{ id: 'claude-sonnet-5-5', type: 'model', display_name: 'Claude Sonnet 5.5', created_at: '2026-06-01T00:00:00Z', max_input_tokens: 1_000_000, max_tokens: 128_000 }],
  has_more: false, first_id: 'claude-sonnet-5-5', last_id: 'claude-sonnet-5-5',
};
const unauthorized = { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' }, request_id: 'req_synthetic' };

describe.runIf(process.env['GENERATE_FIXTURES'] === '1')('pembuat fixture sintetis', () => {
  const recorder = (response: Response, stage?: string) =>
    createAIFetch({ mode: 'record', dir: FIXTURES_DIR, synthetic: true, ...(stage ? { stage } : {}), baseFetch: (async () => response) as unknown as typeof fetch });

  it('uji key Anthropic: valid (default) dan invalid', async () => {
    await new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(json(200, models)), retry: { maxAttempts: 1 } }).testKey();
    await new AnthropicProvider({ apiKey: 'replay-invalid-0000000000', fetch: recorder(json(401, unauthorized)), retry: { maxAttempts: 1 } }).testKey();
  });

  it('Stage PLAN: storyboard 6 adegan (kids-cartoon, 9:16, 45 dtk)', async () => {
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(PLAN_RESPONSE)), 'plan') });
    for await (const _ of provider.streamStructured(planRequest(PLAN_INPUT))) void _;
  });

  it('Stage SEGMENT: naskah 11 kalimat → 6 adegan', async () => {
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(SEGMENT_RESPONSE)), 'segment') });
    await provider.structured(segmentRequest(SEGMENT_INPUT));
  });

  it('Stage ANIMATE: 6 adegan kids-cartoon (satu rekaman per adegan)', async () => {
    const project = animateProject();
    const responses = animateResponses(project);
    const input = { project, theme: ANIMATE_THEME };
    const specs = project.storyboard.map((s) => ({ storyboardId: s.id }));
    for (const [i, response] of responses.entries()) {
      const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(response)), 'animate') });
      const { prompt } = await scenePromptFor(input, specs, i);
      await provider.structured(animateRequest(prompt));
    }
  });

  /** Urutan jawaban berurutan per panggilan (animate lalu tiap putaran repair); `string` dikirim apa adanya (bukan JSON). */
  const sequence = (answers: (object | string)[], stage: string) => {
    let i = 0;
    const baseFetch = (async () => {
      const a = answers[i++];
      if (a === undefined) throw new Error('urutan jawaban habis: ada panggilan tak terduga');
      return sse(typeof a === 'string' ? a : JSON.stringify(a));
    }) as unknown as typeof fetch;
    return createAIFetch({ mode: 'record', dir: FIXTURES_DIR, synthetic: true, stage, baseFetch });
  };

  it('Stage REPAIR: varian "broken" (rusak lalu diperbaiki di putaran 1) dan "hopeless" (gagal 2× → cadangan), adegan 2', async () => {
    const project = animateProject();
    const good = animateResponses(project)[1]!;
    const badSchema = { ...good, recipe: 'tidak-ada', unknownField: 1 };
    const dupId = { ...good, elements: good.elements.map((e, i) => (i === 1 ? { ...e, id: good.elements[0]!.id } : e)) };
    const input = { project, theme: ANIMATE_THEME, scenes: [{ storyboardId: 'sb2' }], validation: { resolveColor: resolveAnimateColor } };

    const broken = new AnthropicProvider({ apiKey: 'replay-broken-0000000000', fetch: sequence([badSchema, good], 'animate') });
    await generateScenes(broken, input);
    const hopeless = new AnthropicProvider({ apiKey: 'replay-hopeless-0000000000', fetch: sequence([badSchema, dupId, 'Maaf, saya tidak bisa membuat adegan ini.'], 'animate') });
    await generateScenes(hopeless, input);
  });

  /** Alur aplikasi utuh lewat IPC (tests/e2e/pipeline.spec.ts): stage `_`, brief dari meta proyek, tema interim 'kids-cartoon'. */
  it('Pipeline aplikasi: PLAN + 6 ANIMATE untuk proyek 9:16 kids-cartoon (E2E)', async () => {
    const brief = 'Jelaskan kenapa langit berwarna biru untuk anak SD';
    const project = createEmptyProject({ title: 'Langit', brief, language: 'id', audience: 'anak SD', aspect: '9:16', themeId: 'kids-cartoon', id: 'e2e-pipeline', seed: 5 });
    const planProvider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(PLAN_RESPONSE))) });
    for await (const _ of planProvider.streamStructured(planRequest(planInputFor(project, { text: brief, durationSec: 30, quality: 'balanced' })))) void _;

    let n = 0;
    project.storyboard = toStoryboard(PLAN_RESPONSE.scenes, () => `sb${++n}`);
    const responses = animateResponses(project);
    const library = createLibraryIndex(themeLibraryItemsFor(project.settings.themeId));
    const input = { project, theme: promptThemeOf(project), library };
    const specs = project.storyboard.map((s) => ({ storyboardId: s.id }));
    for (const [i, response] of responses.entries()) {
      const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(response))) });
      const { prompt } = await scenePromptFor(input, specs, i);
      await provider.structured(animateRequest(prompt, 'balanced'));
    }
  });

  it('Stage ILLUSTRATE: varian default (valid), redraw (ditolak lalu benar), hopeless (2× ditolak)', async () => {
    for (const [variant, answers] of [
      ['valid', [ILLUSTRATE_GOOD]],
      ['redraw', [ILLUSTRATE_UNSAFE, ILLUSTRATE_GOOD]],
      ['hopeless', [ILLUSTRATE_UNSAFE, ILLUSTRATE_MISSING_PARTS]],
    ] as const) {
      const provider = new AnthropicProvider({ apiKey: `replay-${variant}-0000000000`, fetch: sequence([...answers], 'illustrate') });
      await illustrate(provider, ILLUSTRATE_INPUT);
    }
  });

  /** Alur Storyboard di aplikasi (tests/e2e/storyboard.spec.ts): sama dengan proyek E2E pipeline, lalu buat ulang adegan ke-3. */
  it('Storyboard: buat ulang adegan 3 (stage `_`)', async () => {
    const brief = 'Jelaskan kenapa langit berwarna biru untuk anak SD';
    const project = createEmptyProject({ title: 'Langit', brief, language: 'id', audience: 'anak SD', aspect: '9:16', themeId: 'kids-cartoon', id: 'e2e-storyboard', seed: 5 });
    let n = 0;
    project.storyboard = toStoryboard(PLAN_RESPONSE.scenes, () => `sb${++n}`);
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(REGEN_RESPONSE))) });
    await provider.structured(regenerateRequest(regenInputFor(project, 'sb3', { quality: 'balanced' })!));
  });

  /**
   * Chat edit di aplikasi (tests/e2e/studio.spec.ts): proyek = tests/fixtures/spec-v1.json (adegan s1, judul e3 berukuran 110),
   * fokus = adegan s1 + elemen e3, bahasa UI `id`, riwayat kosong. Hash permintaan tidak memuat id proyek (ringkasan sengaja
   * tanpa id/cap waktu), jadi proyek E2E dengan id acak memakai rekaman yang sama.
   */
  it('Chat edit: "perbesar judul" → style.size judul 110 → 140 (E2E)', async () => {
    const project = ProjectDocument.parse(JSON.parse(readFileSync(join(import.meta.dirname, '../../../tests/fixtures/spec-v1.json'), 'utf8')));
    const answer = { reply: 'Judulnya sudah saya perbesar.', patch: [{ op: 'replace', path: '/scenes/@s1/elements/@e3/style/size', valueJson: '140' }], scope: 'element' };
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(answer)), '_') });
    for await (const _ of provider.streamStructured(editRequest({ project, request: 'perbesar judul', focus: { sceneId: 's1', elementId: 'e3' }, history: [], uiLanguage: 'id' }))) void _;
  });

  it('Stage CRITIC: adegan lemah menerima patch perbaikan', async () => {
    const project = makeWeakProject();
    const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(CRITIC_WEAK_IMPROVE)), 'critic') });
    await provider.structured(
      criticRequest({
        scene: project.scenes[0]!,
        theme: CRITIC_THEME,
        framesPngBase64: [TINY_PNG_BASE64, TINY_PNG_BASE64, TINY_PNG_BASE64],
      }),
    );
  });

  it('T-106 & T-107 Tema Alpha: PLAN + ANIMATE replay untuk cinematic-story dan kawaii-explainer', async () => {
    for (const [themeId, brief, planResp] of [
      ['cinematic-story', CINE_BRIEF, CINE_PLAN_RESPONSE],
      ['kawaii-explainer', KAWAII_BRIEF, KAWAII_PLAN_RESPONSE],
    ] as const) {
      const project = goldenProject(themeId, brief, planResp, `e2e-${themeId}`);
      const planProvider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(planResp))) });
      for await (const _ of planProvider.streamStructured(planRequest(planInputFor(project, { text: brief, durationSec: 30, quality: 'balanced' })))) void _;

      let n = 0;
      project.storyboard = toStoryboard(planResp.scenes, () => `sb${++n}`);
      const library = createLibraryIndex(themeLibraryItemsFor(themeId));
      const input = { project, theme: promptThemeOf(project), library };
      const specs = project.storyboard.map((s) => ({ storyboardId: s.id }));
      const scenes = goldenLLMScenes(themeId);
      for (const [i, sceneObj] of scenes.entries()) {
        const provider = new AnthropicProvider({ apiKey: 'replay-valid-0000000000', fetch: recorder(sse(JSON.stringify(sceneObj))) });
        const { prompt } = await scenePromptFor(input, specs, i);
        await provider.structured(animateRequest(prompt, 'balanced'));
      }
    }
  });
});
