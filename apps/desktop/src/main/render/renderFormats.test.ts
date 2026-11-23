import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject } from '@gerak/scene-spec';
import { gifPaletteArgs, gifRenderArgs, pngSequenceArgs, webmTranscodeArgs } from './ffmpeg';
import { runRenderJob, type RenderJobDeps } from './renderJob';
import { generateCoversForProject } from '../thumbnails/coverGenerator';

const hasFfmpeg = (() => {
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe('M6 Export Formats, Hardware Fallback & Cover PNG (T-094, T-095, T-166)', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'gerak-m6-ren-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('T-095: encoder hardware gagal -> otomatis fallback ke libx264 tanpa error bagi pengguna', async () => {
    const doc = createEmptyProject({ id: 'hw-fb', title: 'HW', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 's1', storyboardId: 'sb1', name: 'S1', recipe: 'quote-kinetic', durationInFrames: 10, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [] },
    ];

    const calls: string[][] = [];
    const deps: RenderJobDeps = {
      createWindow: async () => ({
        load: async () => undefined,
        seek: async () => undefined,
        capture: async () => ({ bitmap: Buffer.alloc(720 * 1280 * 4, 0) }),
        dispose: () => undefined,
      }),
      spawnEncoder: (args) => {
        calls.push(args);
        const outFile = args[args.length - 1]!;
        const isHw = args.includes('h264_videotoolbox');
        return {
          write: async () => undefined,
          finish: async () => {
            if (isHw) throw new Error('Hardware session failed');
            writeFileSync(outFile, 'fake-mp4-data');
          },
          kill: () => undefined,
        };
      },
      runFfmpeg: async () => undefined,
    };

    const res = await runRenderJob(deps, {
      doc,
      preset: 'draft',
      workers: 1,
      workDir: join(dir, 'work'),
      out: join(dir, 'out.mp4'),
      hardware: 'h264_videotoolbox',
    });

    expect(res.frames).toBe(10);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toContain('h264_videotoolbox');
    expect(calls[1]).toContain('libx264');
  });

  it('T-166: generator cover PNG menghasilkan 1280x720 dan 1080x1920 tepat', async () => {
    const doc = createEmptyProject({ id: 'cov', title: 'Cover Demo', brief: 'x', aspect: '9:16', themeId: 'flat-2d' });
    doc.scenes = [
      { id: 's1', storyboardId: 'sb1', name: 'S1', recipe: 'quote-kinetic', durationInFrames: 60, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [], elements: [] },
    ];
    const res = await generateCoversForProject({ projectDir: dir, doc });
    const lBuf = readFileSync(res.landscapePath);
    const pBuf = readFileSync(res.portraitPath);
    expect(lBuf.readUInt32BE(16)).toBe(1280);
    expect(lBuf.readUInt32BE(20)).toBe(720);
    expect(pBuf.readUInt32BE(16)).toBe(1080);
    expect(pBuf.readUInt32BE(20)).toBe(1920);
  });

  it.skipIf(!hasFfmpeg)('T-094: ffmpeg nyata menghasilkan WebM, GIF dua-lintasan palettegen, dan urutan PNG', () => {
    const sampleMp4 = join(dir, 'src.mp4');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'color=c=#1e293b:s=320x240:d=0.4', '-r', '15', '-c:v', 'libx264', sampleMp4]);

    const webmOut = join(dir, 'out.webm');
    execFileSync('ffmpeg', webmTranscodeArgs(sampleMp4, webmOut, false));
    expect(readFileSync(webmOut).length).toBeGreaterThan(100);

    const pal = join(dir, 'palette.png');
    const gifOut = join(dir, 'out.gif');
    execFileSync('ffmpeg', gifPaletteArgs(sampleMp4, pal, 15, 320));
    execFileSync('ffmpeg', gifRenderArgs(sampleMp4, pal, gifOut, 15, 320));
    expect(readFileSync(gifOut).subarray(0, 3).toString('ascii')).toBe('GIF');

    const seqDir = join(dir, 'seq');
    execFileSync('mkdir', ['-p', seqDir]);
    execFileSync('ffmpeg', pngSequenceArgs(sampleMp4, join(seqDir, 'frame-%05d.png')));
    expect(readdirSync(seqDir).length).toBeGreaterThanOrEqual(4);
  });
});
