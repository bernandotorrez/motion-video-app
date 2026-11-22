import { describe, expect, it } from 'vitest';
import { concatArgs, concatList, encodeArgs, ffmpegMissing, resolveFfmpeg } from './ffmpeg';

const base = { env: {}, packaged: false, resourcesPath: '/Aplikasi/Resources', platform: 'darwin' as const };
const present = (...paths: string[]) => (p: string) => paths.includes(p);

describe('resolveFfmpeg', () => {
  it('terpaket: hanya dari extraResources/ffmpeg, env diabaikan', () => {
    const r = resolveFfmpeg({ ...base, packaged: true, env: { GERAK_FFMPEG: '/curang/ffmpeg' }, exists: present('/Aplikasi/Resources/ffmpeg/ffmpeg', '/Aplikasi/Resources/ffmpeg/ffprobe', '/curang/ffmpeg') });
    expect(r).toEqual({ ffmpeg: '/Aplikasi/Resources/ffmpeg/ffmpeg', ffprobe: '/Aplikasi/Resources/ffmpeg/ffprobe' });
  });
  it('terpaket di Windows memakai .exe; biner hilang → undefined', () => {
    const win = resolveFfmpeg({ ...base, platform: 'win32', packaged: true, resourcesPath: 'C:/App/resources', exists: present('C:/App/resources/ffmpeg/ffmpeg.exe', 'C:/App/resources/ffmpeg/ffprobe.exe') });
    expect(win?.ffmpeg.endsWith('ffmpeg.exe')).toBe(true);
    expect(resolveFfmpeg({ ...base, packaged: true, exists: () => false })).toBeUndefined();
    expect(resolveFfmpeg({ ...base, packaged: true, exists: present('/Aplikasi/Resources/ffmpeg/ffmpeg') })).toBeUndefined(); // ffprobe hilang
  });
  it('pengembangan: env dulu, lalu PATH, lalu lokasi umum', () => {
    expect(resolveFfmpeg({ ...base, env: { GERAK_FFMPEG: '/x/ffmpeg', GERAK_FFPROBE: '/x/ffprobe' }, exists: present('/x/ffmpeg', '/x/ffprobe') })).toEqual({ ffmpeg: '/x/ffmpeg', ffprobe: '/x/ffprobe' });
    expect(resolveFfmpeg({ ...base, env: { PATH: '/a:/b' }, exists: present('/b/ffmpeg', '/b/ffprobe') })).toEqual({ ffmpeg: '/b/ffmpeg', ffprobe: '/b/ffprobe' });
    expect(resolveFfmpeg({ ...base, exists: present('/opt/homebrew/bin/ffmpeg', '/opt/homebrew/bin/ffprobe') })?.ffmpeg).toBe('/opt/homebrew/bin/ffmpeg');
    expect(resolveFfmpeg({ ...base, exists: () => false })).toBeUndefined();
  });
  it('FFMPEG_MISSING membawa kunci i18n', () => {
    expect(ffmpegMissing()).toMatchObject({ code: 'FFMPEG_MISSING', userMessage: 'error.render.ffmpegMissing' });
  });
});

describe('argumen', () => {
  it('encode: bgra mentah dari stdin → H.264 yuv420p tanpa audio, CRF dan preset sesuai preset ekspor (docs/02 §7.2)', () => {
    const a = encodeArgs({ width: 1080, height: 1920, fps: 30, preset: 'standard', out: '/tmp/c.mp4.part' });
    const joined = a.join(' ');
    expect(joined).toContain('-f rawvideo -pix_fmt bgra -s 1080x1920 -r 30 -i -');
    expect(joined).toContain('-c:v libx264 -crf 18 -preset medium');
    expect(joined).toContain('-pix_fmt yuv420p');
    expect(a).toContain('-an');
    expect(a.at(-1)).toBe('/tmp/c.mp4.part');
    expect(encodeArgs({ width: 2, height: 2, fps: 30, preset: 'draft', out: 'x' }).join(' ')).toContain('-crf 28 -preset veryfast');
  });
  it('encoder perangkat keras bila diminta', () => {
    const a = encodeArgs({ width: 1080, height: 1920, fps: 30, preset: 'standard', out: 'x', hardware: 'h264_videotoolbox' });
    expect(a).toContain('h264_videotoolbox');
    expect(a).not.toContain('libx264');
  });
  it('concat: copy tanpa encode ulang; daftar meng-escape kutip tunggal', () => {
    expect(concatArgs('list.txt', 'out.mp4').join(' ')).toContain('-f concat -safe 0 -i list.txt -c copy');
    expect(concatList(['/a/b.mp4', "/c/d's.mp4"])).toBe("file '/a/b.mp4'\nfile '/c/d'\\''s.mp4'\n");
  });
});
