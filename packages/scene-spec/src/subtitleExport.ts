import { buildTimelineCaptions } from './captions';
import type { ProjectDocumentData } from './document';

function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0');
}

function pad3(n: number): string {
  return String(Math.floor(n)).padStart(3, '0');
}

export function formatSubtitleTimestamp(frame: number, fps: number, sep: ',' | '.'): string {
  const totalMs = Math.max(0, Math.round((frame / Math.max(1, fps)) * 1000));
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const totalMin = Math.floor(totalSec / 60);
  const min = totalMin % 60;
  const hrs = Math.floor(totalMin / 60);
  return `${pad2(hrs)}:${pad2(min)}:${pad2(sec)}${sep}${pad3(ms)}`;
}

/** Mengekspor trek takarir timeline menjadi string SRT standar yang sinkron dengan VO/frame proyek (`T-094`). */
export function exportCaptionsSrt(doc: Pick<ProjectDocumentData, 'settings' | 'scenes' | 'audio' | 'captions'>): string {
  const cues = buildTimelineCaptions(doc.audio, doc.captions, doc.scenes);
  const fps = doc.settings.fps;
  return cues
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSubtitleTimestamp(cue.startFrame, fps, ',')} --> ${formatSubtitleTimestamp(cue.endFrame, fps, ',')}\n${cue.text}`,
    )
    .join('\n\n')
    .concat(cues.length > 0 ? '\n' : '');
}

/** Mengekspor trek takarir timeline menjadi string WebVTT standar (`T-094`). */
export function exportCaptionsVtt(doc: Pick<ProjectDocumentData, 'settings' | 'scenes' | 'audio' | 'captions'>): string {
  const cues = buildTimelineCaptions(doc.audio, doc.captions, doc.scenes);
  const fps = doc.settings.fps;
  const body = cues
    .map(
      (cue) =>
        `${formatSubtitleTimestamp(cue.startFrame, fps, '.')} --> ${formatSubtitleTimestamp(cue.endFrame, fps, '.')}\n${cue.text}`,
    )
    .join('\n\n');
  return body ? `WEBVTT\n\n${body}\n` : 'WEBVTT\n';
}
