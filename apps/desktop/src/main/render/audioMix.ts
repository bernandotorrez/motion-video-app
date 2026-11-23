import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { sceneStartOffsets, totalFrames, type ProjectDocumentData } from '@gerak/scene-spec';

export interface ResolvedAudioInput {
  kind: 'vo' | 'music' | 'sfx';
  file: string;
  startSec: number;
  volume: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  ducking?: boolean;
}

function safeAssetFile(projectDir: string, relPath: string): string | undefined {
  const abs = resolve(projectDir, relPath);
  const root = resolve(projectDir);
  if (abs !== root && !abs.startsWith(root + sep)) return undefined;
  return existsSync(abs) ? abs : undefined;
}

/** Mengumpulkan dan memvalidasi path berkas audio aktif (VO, musik, SFX) di folder proyek. */
export function resolveAudioInputs(
  doc: ProjectDocumentData,
  projectDir: string,
  exists: (absPath: string) => boolean = existsSync,
): ResolvedAudioInput[] {
  const fps = doc.settings.fps;
  const offsets = sceneStartOffsets(doc.scenes);
  const out: ResolvedAudioInput[] = [];

  for (const vo of doc.audio.voiceover) {
    const startFrame = offsets.get(vo.sceneId);
    if (startFrame === undefined) continue;
    const abs = resolve(projectDir, vo.assetPath);
    const root = resolve(projectDir);
    if (abs !== root && !abs.startsWith(root + sep)) continue;
    if (!exists(abs)) continue;
    out.push({ kind: 'vo', file: abs, startSec: startFrame / fps, volume: 1 });
  }

  if (doc.audio.music) {
    const abs = resolve(projectDir, doc.audio.music.assetPath);
    const root = resolve(projectDir);
    if ((abs === root || abs.startsWith(root + sep)) && exists(abs)) {
      out.push({
        kind: 'music',
        file: abs,
        startSec: 0,
        volume: doc.audio.music.volume,
        fadeInSec: doc.audio.music.fadeInFrames / fps,
        fadeOutSec: doc.audio.music.fadeOutFrames / fps,
        ducking: doc.audio.music.ducking,
      });
    }
  }

  for (const sfx of doc.audio.sfx) {
    const abs = safeAssetFile(projectDir, sfx.assetPath);
    if (!abs && !exists(resolve(projectDir, sfx.assetPath))) continue;
    const resolved = abs ?? resolve(projectDir, sfx.assetPath);
    if (!exists(resolved)) continue;
    out.push({ kind: 'sfx', file: resolved, startSec: sfx.atFrame / fps, volume: sfx.volume });
  }

  return out;
}

export interface AudioMixArgsOptions {
  videoIn: string;
  out: string;
  doc: ProjectDocumentData;
  inputs: readonly ResolvedAudioInput[];
}

/**
 * Menyusun argumen ffmpeg untuk mencampur voiceover, musik (dengan fade & ducking sidechain), SFX,
 * lalu menormalkan kenyaringan ke `-14 LUFS` dan menyandikan AAC ke dalam MP4 akhir (T-104).
 */
export function buildAudioMixArgs({ videoIn, out, doc, inputs }: AudioMixArgsOptions): string[] {
  const fps = doc.settings.fps;
  const totalSec = Math.max(0.1, totalFrames(doc) / fps);
  const master = Math.max(0, Math.min(1, doc.audio.masterVolume));

  const args: string[] = ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoIn];
  const filterParts: string[] = [];

  const voLabels: string[] = [];
  const otherLabels: string[] = [];
  let musicLabel: string | undefined;
  let musicDucking = false;

  inputs.forEach((item, idx) => {
    const inputIdx = idx + 1;
    if (item.kind === 'music') {
      args.push('-stream_loop', '-1', '-i', item.file);
    } else {
      args.push('-i', item.file);
    }

    const label = `a${idx}`;
    const delayMs = Math.max(0, Math.round(item.startSec * 1000));
    const base = `[${inputIdx}:a]aformat=channel_layouts=stereo:sample_rates=48000`;

    if (item.kind === 'music') {
      const fadeIn = Math.max(0, Math.min(totalSec * 0.5, item.fadeInSec ?? 0));
      const fadeOut = Math.max(0, Math.min(totalSec * 0.5, item.fadeOutSec ?? 0));
      const fadeOutStart = Math.max(0, totalSec - fadeOut);
      const chain = [
        `${base}`,
        `atrim=0:${totalSec.toFixed(3)}`,
        `asetpts=PTS-STARTPTS`,
        `volume=${item.volume.toFixed(3)}`,
        ...(fadeIn > 0.01 ? [`afade=t=in:st=0:d=${fadeIn.toFixed(3)}`] : []),
        ...(fadeOut > 0.01 ? [`afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${fadeOut.toFixed(3)}`] : []),
      ].join(',');
      filterParts.push(`${chain}[${label}]`);
      musicLabel = label;
      musicDucking = item.ducking === true;
    } else if (item.kind === 'vo') {
      filterParts.push(`${base},volume=${item.volume.toFixed(3)},adelay=${delayMs}|${delayMs}[${label}]`);
      voLabels.push(`[${label}]`);
    } else {
      filterParts.push(`${base},volume=${item.volume.toFixed(3)},adelay=${delayMs}|${delayMs}[${label}]`);
      otherLabels.push(`[${label}]`);
    }
  });

  const busInputs: string[] = [];

  if (voLabels.length > 0) {
    if (voLabels.length === 1) {
      filterParts.push(`${voLabels[0]}anull[vobus]`);
    } else {
      filterParts.push(`${voLabels.join('')}amix=inputs=${voLabels.length}:duration=longest:normalize=0[vobus]`);
    }

    if (musicLabel && musicDucking) {
      filterParts.push('[vobus]asplit=2[vo_mix][vo_sc]');
      filterParts.push(
        `[${musicLabel}][vo_sc]sidechaincompress=threshold=0.03:ratio=8:attack=40:release=350[music_ducked]`,
      );
      busInputs.push('[vo_mix]', '[music_ducked]');
    } else {
      busInputs.push('[vobus]');
      if (musicLabel) busInputs.push(`[${musicLabel}]`);
    }
  } else if (musicLabel) {
    busInputs.push(`[${musicLabel}]`);
  }

  busInputs.push(...otherLabels);

  const rawMixLabel = busInputs.length === 1 ? busInputs[0]! : '[mixed]';
  if (busInputs.length > 1) {
    filterParts.push(`${busInputs.join('')}amix=inputs=${busInputs.length}:duration=longest:normalize=0[mixed]`);
  }

  filterParts.push(
    `${rawMixLabel}apad,atrim=0:${totalSec.toFixed(3)},volume=${master.toFixed(3)},loudnorm=I=-14:TP=-1.5:LRA=11[aout]`,
  );

  args.push(
    '-filter_complex',
    filterParts.join(';'),
    '-map',
    '0:v:0',
    '-map',
    '[aout]',
    '-c:v',
    'copy',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-ar',
    '48000',
    '-movflags',
    '+faststart',
    '-shortest',
    out,
  );
  return args;
}
