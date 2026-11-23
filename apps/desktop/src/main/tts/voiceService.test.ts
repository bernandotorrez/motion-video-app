import { Settings } from '@gerak/ipc-contract';
import { createEmptyProject } from '@gerak/scene-spec';
import { describe, expect, it, vi } from 'vitest';
import { createVoiceService } from './voiceService';

describe('createVoiceService (T-097, T-098, T-100, T-105)', () => {
  it('previewBuiltin & listAudioLibrary mengembalikan 10 musik & 30 SFX CC0', () => {
    const svc = createVoiceService({
      settings: () => Settings.parse({}),
      secrets: { get: async () => undefined },
      projects: { open: async () => createEmptyProject({ title: 'A', aspect: '16:9', themeId: 'flat-2d' }), save: async () => undefined, folderOf: async () => '/tmp/p' },
      assets: { importBytes: async () => ({ ok: false }) },
      ffmpeg: () => undefined,
    });

    const lib = svc.listAudioLibrary();
    expect(lib.music).toHaveLength(10);
    expect(lib.sfx).toHaveLength(30);
    const wav = svc.previewBuiltin({ kind: 'sfx', id: 'whoosh-soft' });
    expect(wav.mime).toBe('audio/wav');
    expect(Buffer.from(wav.base64Wav, 'base64').subarray(0, 4).toString('ascii')).toBe('RIFF');
  });

  it('attachMusic & addSfx menyimpan aset WAV ke proyek dan memperbarui doc.audio', async () => {
    let savedDoc = createEmptyProject({ title: 'Demo', aspect: '16:9', themeId: 'flat-2d' });
    const svc = createVoiceService({
      settings: () => Settings.parse({}),
      secrets: { get: async () => undefined },
      projects: {
        open: async () => structuredClone(savedDoc),
        save: async (_id, d) => { savedDoc = d; },
        folderOf: async () => '/tmp/p',
      },
      assets: {
        importBytes: async (_pid, name, data) => ({
          ok: true,
          ref: { id: `asset-${name}`, kind: 'audio', path: `assets/${name}`, sha256: '0'.repeat(64), bytes: data.byteLength },
        }),
      },
      ffmpeg: () => undefined,
    });

    const r1 = await svc.attachMusic({ projectId: 'p1', trackId: 'cerah-pagi', volume: 0.3 });
    expect(r1.doc.audio.music?.assetPath).toBe('assets/music-cerah-pagi.wav');
    expect(r1.doc.assets.length).toBeGreaterThan(0);

    const r2 = await svc.addSfx({ projectId: 'p1', sfxId: 'pop-bubble', atFrame: 45, volume: 0.7 });
    expect(r2.doc.audio.sfx).toHaveLength(1);
    expect(r2.doc.audio.sfx[0]).toMatchObject({ assetPath: 'assets/sfx-pop-bubble.wav', atFrame: 45, volume: 0.7 });
  });

  it('generateVoice memanggil Gemini TTS, menyimpan aset VO, dan menghitung durasi scene', async () => {
    let savedDoc = createEmptyProject({ title: 'Voice', aspect: '16:9', themeId: 'flat-2d' });
    savedDoc.storyboard = [
      { id: 'sb1', order: 0, title: 'Intro', narration: 'Selamat datang', visualIntent: 'Teks pembuka', targetDurationSec: 4, status: 'ready' },
    ];
    const pcm = Buffer.alloc(48_000, 0);
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: pcm.toString('base64') } }] }, finishReason: 'STOP' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    ) as unknown as typeof fetch;

    const svc = createVoiceService({
      settings: () => Settings.parse({ tts: { provider: 'gemini', voiceId: 'Kore', speed: 1 } }),
      secrets: { get: async () => 'AIza-test-key' },
      projects: {
        open: async () => structuredClone(savedDoc),
        save: async (_id, d) => { savedDoc = d; },
        folderOf: async () => '/tmp/p',
      },
      assets: {
        importBytes: async (_pid, name, data) => ({
          ok: true,
          ref: { id: `asset-${name}`, kind: 'audio', path: `assets/${name}`, sha256: '1'.repeat(64), bytes: data.byteLength },
        }),
      },
      ffmpeg: () => undefined,
      fetch: mockFetch,
    });

    const out = await svc.generateVoice({ projectId: 'p1' });
    expect(out.synthesizedCount).toBe(1);
    expect(out.doc.audio.voiceover[0]).toMatchObject({ sceneId: 'sb1', assetPath: 'assets/vo-sb1.wav', voiceId: 'Kore' });
  });
});
