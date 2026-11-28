import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it } from 'vitest';
import { ctxFor, fakeServices, textOf } from '../testing/fakeServices';
import { audioTool } from './audio';

describe('gerak_audio', () => {
  it('list mengembalikan daftar musik & SFX CC0 serta status ttsConfigured', async () => {
    const doc = createEmptyProject({ title: 'Audio', aspect: '9:16', themeId: 'kawaii-explainer', id: 'pa1', seed: 1 });
    const { services } = fakeServices({ docs: [doc] });

    const res = await audioTool.run(audioTool.input.parse({ projectId: 'pa1', action: 'list' }), ctxFor(services));
    expect(res.isError).toBeUndefined();
    const data = JSON.parse(textOf(res)) as { ttsConfigured: boolean; music: { id: string }[]; sfx: { id: string }[] };
    expect(data.ttsConfigured).toBe(false);
    expect(data.music.length).toBeGreaterThan(0);
    expect(data.sfx.length).toBeGreaterThan(0);
  });

  it('attach_music, add_sfx, dan captions menyimpan konfigurasi audio & takarir ke proyek', async () => {
    const doc = createEmptyProject({ title: 'Audio', aspect: '9:16', themeId: 'kids-cartoon', id: 'pa2', seed: 1 });
    const { services, store } = fakeServices({ docs: [doc] });

    const listData = JSON.parse(textOf(await audioTool.run(audioTool.input.parse({ projectId: 'pa2', action: 'list' }), ctxFor(services)))) as {
      music: { id: string }[];
      sfx: { id: string }[];
    };

    const mRes = await audioTool.run(
      audioTool.input.parse({ projectId: 'pa2', action: 'attach_music', trackId: listData.music[0]!.id, volume: 0.2 }),
      ctxFor(services),
    );
    expect(mRes.isError).toBeUndefined();
    expect(store.docs.get('pa2')!.audio.music?.volume).toBe(0.2);

    const sRes = await audioTool.run(
      audioTool.input.parse({ projectId: 'pa2', action: 'add_sfx', sfxId: listData.sfx[0]!.id, atFrame: 30, volume: 0.7 }),
      ctxFor(services),
    );
    expect(sRes.isError).toBeUndefined();
    expect(store.docs.get('pa2')!.audio.sfx).toHaveLength(1);
    expect(store.docs.get('pa2')!.audio.sfx[0]!.atFrame).toBe(30);

    const cRes = await audioTool.run(
      audioTool.input.parse({ projectId: 'pa2', action: 'captions', captionsEnabled: true, captionPreset: 'karaoke', captionPosition: 'bottom' }),
      ctxFor(services),
    );
    expect(cRes.isError).toBeUndefined();
    expect(store.docs.get('pa2')!.captions.style.preset).toBe('karaoke');
  });

  it('generate_voice saat TTS belum aktif mengembalikan pesan jelas tanpa crash', async () => {
    const doc = createEmptyProject({ title: 'Audio', aspect: '9:16', themeId: 'kawaii-explainer', id: 'pa3', seed: 1 });
    const { services } = fakeServices({ docs: [doc] });

    const res = await audioTool.run(audioTool.input.parse({ projectId: 'pa3', action: 'generate_voice' }), ctxFor(services));
    expect(res.isError).toBe(true);
    expect(textOf(res)).toContain('Settings → Voice');
  });
});
