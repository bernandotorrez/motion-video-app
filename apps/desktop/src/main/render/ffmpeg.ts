import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { AppError } from '@gerak/ipc-contract';
import { PRESETS, type RenderPreset } from './renderPlan';

export interface FfmpegPaths {
  ffmpeg: string;
  ffprobe: string;
}

export interface ResolveOptions {
  env: Record<string, string | undefined>;
  packaged: boolean;
  /** `process.resourcesPath` (folder `extraResources`, di luar asar). */
  resourcesPath: string;
  platform: NodeJS.Platform;
  exists?: (path: string) => boolean;
}

const exe = (name: string, platform: NodeJS.Platform) => (platform === 'win32' ? `${name}.exe` : name);
const DEV_DIRS = ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin'];

/**
 * Letak biner ffmpeg/ffprobe (ADR-005): terpaket = `extraResources/ffmpeg/` (di luar asar, bisa dieksekusi); pengembangan =
 * `GERAK_FFMPEG`/`GERAK_FFPROBE`, lalu PATH dan lokasi umum. Tidak ketemu → `undefined` (pemanggil melempar `FFMPEG_MISSING`).
 * Env hanya dibaca pada build non-terpaket: build rilis tak bisa diarahkan ke biner lain lewat lingkungan.
 */
export function resolveFfmpeg(options: ResolveOptions): FfmpegPaths | undefined {
  const exists = options.exists ?? existsSync;
  const { platform } = options;
  if (options.packaged) {
    const dir = join(options.resourcesPath, 'ffmpeg');
    const paths = { ffmpeg: join(dir, exe('ffmpeg', platform)), ffprobe: join(dir, exe('ffprobe', platform)) };
    return exists(paths.ffmpeg) && exists(paths.ffprobe) ? paths : undefined;
  }
  const find = (name: string, override: string | undefined): string | undefined => {
    if (override && exists(override)) return override;
    const dirs = [...(options.env['PATH'] ?? '').split(delimiter).filter(Boolean), ...DEV_DIRS];
    for (const dir of dirs) {
      const candidate = join(dir, exe(name, platform));
      if (exists(candidate)) return candidate;
    }
    return undefined;
  };
  const ffmpeg = find('ffmpeg', options.env['GERAK_FFMPEG']);
  const ffprobe = find('ffprobe', options.env['GERAK_FFPROBE']);
  return ffmpeg && ffprobe ? { ffmpeg, ffprobe } : undefined;
}

export const ffmpegMissing = (): AppError => new AppError('FFMPEG_MISSING', 'error.render.ffmpegMissing');

export type HardwareEncoder = 'h264_videotoolbox' | 'h264_mf' | 'h264_vaapi';

export interface EncodeOptions {
  width: number;
  height: number;
  fps: number;
  preset: RenderPreset;
  out: string;
  /** Encoder bawaan OS (`h264_videotoolbox` / `h264_mf` / `h264_vaapi`) bila tersedia; selain itu libx264. */
  hardware?: HardwareEncoder | undefined;
}

/** Mendeteksi encoder H.264 hardware terbaik pada OS saat ini lewat daftar encoder `ffmpeg` (T-095). */
export async function detectHardwareEncoder(ffmpegPath: string, platform: NodeJS.Platform): Promise<HardwareEncoder | undefined> {
  const candidate: HardwareEncoder | undefined =
    platform === 'darwin' ? 'h264_videotoolbox' : platform === 'win32' ? 'h264_mf' : platform === 'linux' ? 'h264_vaapi' : undefined;
  if (!candidate) return undefined;
  try {
    const out = await runTool(ffmpegPath, ['-hide_banner', '-encoders']);
    return out.includes(candidate) ? candidate : undefined;
  } catch {
    return undefined;
  }
}

/** Argumen transcoding MP4 -> WebM (VP9 + Opus/tanpa audio, T-094). */
export function webmTranscodeArgs(mp4In: string, webmOut: string, hasAudio: boolean): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', mp4In,
    '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '4',
    ...(hasAudio ? ['-c:a', 'libopus', '-b:a', '128k'] : ['-an']),
    '-f', 'webm', webmOut,
  ];
}

/** Pass 1 GIF: menghasilkan palet optimal (`palettegen`, T-094). */
export function gifPaletteArgs(mp4In: string, paletteOut: string, fps = 15, width = 540): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', mp4In,
    '-vf', `fps=${fps},scale=${width}:-1:flags=lanczos,palettegen=stats_mode=diff`,
    paletteOut,
  ];
}

/** Pass 2 GIF: menyandikan GIF dengan `paletteuse` dua lintasan (T-094). */
export function gifRenderArgs(mp4In: string, paletteIn: string, gifOut: string, fps = 15, width = 540): string[] {
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', mp4In, '-i', paletteIn,
    '-lavfi', `fps=${fps},scale=${width}:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer`,
    '-f', 'gif', gifOut,
  ];
}

/** Argumen mengekspor urutan gambar PNG berurutan per frame (`frame-%05d.png`, T-094). */
export function pngSequenceArgs(mp4In: string, patternOut: string): string[] {
  return ['-hide_banner', '-loglevel', 'error', '-y', '-i', mp4In, patternOut];
}

/** Argumen untuk menyandikan frame mentah BGRA dari stdin menjadi potongan MP4 tanpa audio (docs/02 §7.2). */
export function encodeArgs(o: EncodeOptions): string[] {
  const p = PRESETS[o.preset];
  const video = o.hardware
    ? ['-c:v', o.hardware, '-b:v', `${Math.round((o.width * o.height * o.fps * (p.crf <= 18 ? 0.12 : 0.06)) / 1000)}k`]
    : ['-c:v', 'libx264', '-crf', String(p.crf), '-preset', p.x264Preset];
  return [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'bgra', '-s', `${o.width}x${o.height}`, '-r', String(o.fps), '-i', '-',
    ...video,
    // Keyframe di awal tiap potongan dan GOP tetap: sambungan antar potongan (concat copy) tak butuh encode ulang.
    '-g', String(Math.max(1, Math.round(o.fps * 2))), '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart',
    // Format ditulis eksplisit: berkas kerja berakhiran `.part` (tak ada berkas setengah jadi di nama akhir).
    '-f', 'mp4', o.out,
  ];
}

/** Argumen penyambung potongan (demuxer concat, tanpa encode ulang). `list` berisi baris `file '<path>'`. */
export const concatArgs = (listFile: string, out: string): string[] => ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', '-f', 'mp4', out];

/** Isi berkas daftar concat; kutip tunggal di path di-escape sesuai aturan demuxer. */
export const concatList = (files: readonly string[]): string => files.map((f) => `file '${f.replaceAll("'", "'\\''")}'`).join('\n') + '\n';

export interface FfmpegProcess {
  /** Menulis satu frame; selesai saat ffmpeg siap menerima lagi (backpressure). */
  write(frame: Buffer): Promise<void>;
  /** Menutup stdin dan menunggu ffmpeg selesai. Menolak bila kode keluar ≠ 0. */
  finish(): Promise<void>;
  /** Mematikan paksa (pembatalan). Aman dipanggil berulang. */
  kill(): void;
}

/** Menjalankan ffmpeg dengan stdin sebagai pipa frame. Galat proses dilaporkan lewat `finish`/`write`. */
export function spawnEncoder(ffmpeg: string, args: string[]): FfmpegProcess {
  const child = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  child.stderr.on('data', (d: Buffer) => {
    if (stderr.length < 4000) stderr += d.toString();
  });
  let failure: Error | undefined;
  const exit = new Promise<void>((resolve, reject) => {
    child.on('error', (e) => {
      failure = e;
      reject(e);
    });
    child.on('close', (code, signal) => {
      if (code === 0) resolve();
      else {
        failure = new Error(`ffmpeg berhenti (${code ?? signal}): ${stderr.trim().slice(0, 500)}`);
        reject(failure);
      }
    });
  });
  exit.catch(() => undefined); // dilaporkan oleh finish()/write(), bukan sebagai penolakan tak tertangani
  child.stdin.on('error', () => undefined); // EPIPE saat ffmpeg mati: ditangani lewat `failure`

  return {
    async write(frame) {
      if (failure) throw failure;
      if (child.stdin.destroyed) throw new Error('stdin ffmpeg sudah tertutup');
      if (!child.stdin.write(frame)) {
        await new Promise<void>((resolve, reject) => {
          const onDrain = () => {
            child.stdin.off('error', onError);
            resolve();
          };
          const onError = (e: Error) => {
            child.stdin.off('drain', onDrain);
            reject(e);
          };
          child.stdin.once('drain', onDrain);
          child.stdin.once('error', onError);
          child.once('close', () => reject(failure ?? new Error('ffmpeg berhenti')));
        });
      }
      if (failure) throw failure;
    },
    async finish() {
      child.stdin.end();
      await exit;
    },
    kill() {
      if (!child.killed && child.exitCode === null) child.kill('SIGKILL');
    },
  };
}

/** Menjalankan ffmpeg/ffprobe sampai selesai (tanpa stdin). */
export function runTool(bin: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(bin, args, { maxBuffer: 16 * 1024 * 1024 }, (error, stdout, stderr) => {
      if (error) reject(new Error(`${bin} gagal: ${stderr.trim().slice(0, 500) || error.message}`));
      else resolve(stdout);
    });
  });
}

export interface ProbeResult {
  codec: string;
  pixFmt: string;
  width: number;
  height: number;
  fps: number;
  frames: number;
  durationSec: number;
}

/** Ringkasan aliran video lewat ffprobe (dipakai uji dan verifikasi hasil ekspor). */
export async function probeVideo(ffprobe: string, file: string): Promise<ProbeResult> {
  const out = await runTool(ffprobe, ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,pix_fmt,width,height,r_frame_rate,nb_read_frames,duration', '-of', 'json', file]);
  const s = (JSON.parse(out) as { streams: Record<string, string>[] }).streams[0];
  if (!s) throw new Error('Tidak ada aliran video');
  const [n, d] = (s['r_frame_rate'] ?? '0/1').split('/').map(Number);
  return { codec: s['codec_name'] ?? '', pixFmt: s['pix_fmt'] ?? '', width: Number(s['width']), height: Number(s['height']), fps: (n ?? 0) / (d || 1), frames: Number(s['nb_read_frames']), durationSec: Number(s['duration']) };
}

export interface AudioProbeResult {
  codec: string;
  sampleRate: number;
  channels: number;
  durationSec: number;
}

/** Memeriksa stream audio pertama (codec, sample rate, durasi) lewat ffprobe. */
export async function probeAudio(ffprobe: string, file: string): Promise<AudioProbeResult | undefined> {
  const out = await runTool(ffprobe, [
    '-v', 'error', '-select_streams', 'a:0',
    '-show_entries', 'stream=codec_name,sample_rate,channels,duration:format=duration',
    '-of', 'json', file,
  ]);
  const parsed = JSON.parse(out) as { streams?: Record<string, string>[]; format?: Record<string, string> };
  const s = parsed.streams?.[0];
  if (!s) return undefined;
  const dur = Number(s['duration'] ?? parsed.format?.['duration'] ?? 0);
  return {
    codec: s['codec_name'] ?? '',
    sampleRate: Number(s['sample_rate'] ?? 0),
    channels: Number(s['channels'] ?? 0),
    durationSec: Number.isFinite(dur) ? dur : 0,
  };
}

/** Mengukur integrated loudness (LUFS) berkas video/audio via filter ffmpeg `ebur128` atau `loudnorm`. */
export async function measureIntegratedLufs(ffmpeg: string, file: string): Promise<number | undefined> {
  return new Promise((resolve, reject) => {
    execFile(
      ffmpeg,
      ['-hide_banner', '-nostats', '-i', file, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
      { maxBuffer: 8 * 1024 * 1024 },
      (error, _stdout, stderr) => {
        if (error && !stderr.includes('I:')) {
          reject(new Error(`${ffmpeg} ebur128 gagal: ${stderr.slice(0, 300)}`));
          return;
        }
        const m = /Integrated loudness:\s*\n\s*I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/i.exec(stderr);
        resolve(m ? Number(m[1]) : undefined);
      },
    );
  });
}
