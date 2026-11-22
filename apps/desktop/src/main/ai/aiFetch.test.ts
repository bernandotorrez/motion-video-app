import { describe, expect, it } from 'vitest';
import { resolveAIFetch } from './aiFetch';

const base = { defaultDir: '/tmp/fixtures-ai-tidak-ada' };

describe('resolveAIFetch', () => {
  it('live → undefined (pakai fetch asli)', () => {
    expect(resolveAIFetch({ ...base, env: {}, packaged: false })).toBeUndefined();
  });

  it('build terpaket mengabaikan AI_REPLAY/AI_RECORD sepenuhnya', () => {
    expect(resolveAIFetch({ ...base, env: { AI_REPLAY: '1' }, packaged: true })).toBeUndefined();
    expect(resolveAIFetch({ ...base, env: { AI_RECORD: '1' }, packaged: true })).toBeUndefined();
  });

  it('replay → fetch pemutar yang tidak pernah memanggil jaringan (fixture hilang = error jelas)', async () => {
    const f = resolveAIFetch({ ...base, env: { AI_REPLAY: '1' }, packaged: false });
    expect(f).toBeTypeOf('function');
    await expect(f!('https://api.anthropic.com/v1/models?limit=1')).rejects.toMatchObject({ name: 'ReplayError', replayCode: 'MISSING_FIXTURE' });
  });

  it('AI_RECORD dan AI_REPLAY bersamaan → error', () => {
    expect(() => resolveAIFetch({ ...base, env: { AI_REPLAY: '1', AI_RECORD: '1' }, packaged: false })).toThrow(/bersamaan/);
  });
});
