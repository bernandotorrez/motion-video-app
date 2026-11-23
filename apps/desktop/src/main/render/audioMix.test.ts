import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { wrapPcmAsWav } from '@gerak/ai';
import { createEmptyProject } from '@gerak/scene-spec';
import { afterEach, describe, expect, it } from 'vitest';
import { buildAudioMixArgs, resolveAudioInputs } from './audioMix';
import { measureIntegratedLufs, probeAudio, resolveFfmpeg, runTool } from './ffmpeg';

const tempDirs: string[] = [];
afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
});

function sineWav(freqHz: number, durationSec: number, amp = 0.45): Buffer {
  const sr = 24_000;
  const n = Math.round(sr * durationSec);
  const pcm = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const val = Math.sin((2 * Math.PI * freqHz * i) / sr) * amp;
    pcm.writeInt16LE(Math.round(val * 32767), i * 2);
  }
  return wrapPcmAsWav(pcm, sr, 1, 16);
}

describe('audioMix & loudnorm (T-104)', () => {
  it('resolveAudioInputs menolak path traversal dan membangun filter sidechaincompress + loudnorm', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'gerak-mix-'));
    tempDirs.push(dir);
    await writeFile(join(dir, 'vo.wav'), sineWav(440, 1));
    await writeFile(join(dir, 'music.wav'), sineWav(220, 2));
    await writeFile(join(dir, 'sfx.wav'), sineWav(880, 0.3));

    const doc = createEmptyProject({ title: 'AudioMix', aspect: '16:9', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 'sc1', storyboardId: 'sb1', name: 'S1', recipe: 'hero-landscape-title', durationInFrames: 90, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
    ];
    doc.audio = {
      masterVolume: 1,
      voiceover: [
        { sceneId: 'sc1', assetPath: 'vo.wav', durationInFrames: 90, voiceId: 'Kore' },
        { sceneId: 'sc1', assetPath: '../escape.wav', durationInFrames: 30, voiceId: 'Kore' },
      ],
      music: { assetPath: 'music.wav', volume: 0.3, fadeInFrames: 12, fadeOutFrames: 12, ducking: true },
      sfx: [{ id: 's1', assetPath: 'sfx.wav', atFrame: 30, volume: 0.8 }],
    };

    const inputs = resolveAudioInputs(doc, dir);
    expect(inputs).toHaveLength(3);
    const args = buildAudioMixArgs({ videoIn: 'in.mp4', out: 'out.mp4', doc, inputs });
    const fc = args[args.indexOf('-filter_complex') + 1]!;
    expect(fc).toContain('sidechaincompress');
    expect(fc).toContain('loudnorm=I=-14:TP=-1.5:LRA=11');
    expect(args).toContain('aac');
  });

  it('menjalankan ffmpeg nyata: mencampur video + VO + musik ducked + SFX -> stream AAC terukur ~ -14 LUFS', async () => {
    const tools = resolveFfmpeg({ env: process.env, packaged: false, resourcesPath: '', platform: process.platform });
    if (!tools) return;

    const dir = await mkdtemp(join(tmpdir(), 'gerak-mix-real-'));
    tempDirs.push(dir);

    const videoOnly = join(dir, 'vid.mp4');
    const finalOut = join(dir, 'final.mp4');
    await writeFile(join(dir, 'vo.wav'), sineWav(440, 2.5, 0.5));
    await writeFile(join(dir, 'music.wav'), sineWav(180, 3.0, 0.3));
    await writeFile(join(dir, 'sfx.wav'), sineWav(920, 0.25, 0.4));

    // Buat video uji 4 detik tanpa audio
    await runTool(tools.ffmpeg, [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=navy:s=320x180:d=4:r=30',
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-an', videoOnly,
    ]);

    const doc = createEmptyProject({ title: 'RealMix', aspect: '16:9', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 'sc1', storyboardId: 'sb1', name: 'S1', recipe: 'hero-landscape-title', durationInFrames: 120, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [], elements: [] },
    ];
    doc.audio = {
      masterVolume: 1,
      voiceover: [{ sceneId: 'sc1', assetPath: 'vo.wav', durationInFrames: 120, voiceId: 'Kore' }],
      music: { assetPath: 'music.wav', volume: 0.25, fadeInFrames: 15, fadeOutFrames: 15, ducking: true },
      sfx: [{ id: 's1', assetPath: 'sfx.wav', atFrame: 15, volume: 0.7 }],
    };

    const inputs = resolveAudioInputs(doc, dir);
    await runTool(tools.ffmpeg, buildAudioMixArgs({ videoIn: videoOnly, out: finalOut, doc, inputs }));

    const audio = await probeAudio(tools.ffprobe, finalOut);
    expect(audio).toBeDefined();
    expect(audio!.codec).toBe('aac');
    expect(audio!.durationSec).toBeGreaterThan(3.5);

    const lufs = await measureIntegratedLufs(tools.ffmpeg, finalOut);
    expect(lufs).toBeDefined();
    // Loudnorm 1-pass I=-14 menghasilkan integrated loudness dekat -14 LUFS
    expect(lufs!).toBeGreaterThan(-17);
    expect(lufs!).toBeLessThan(-11);
  });
});
