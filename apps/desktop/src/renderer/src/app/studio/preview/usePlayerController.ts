import { buildTimeline } from '@gerak/engine';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useEffect, useMemo, useState } from 'react';
import { AudioPreviewEngine } from '../../../studio/audio/AudioEngine';
import { PlayerController, type PlayerTimeline } from '../../../studio/player';

/**
 * Satu pemutar untuk seluruh Studio (preview dan timeline berbagi playhead) beserta mesin audio Web Audio API.
 */
export function usePlayerController(doc: Pick<ProjectDocumentData, 'scenes' | 'settings'>): {
  controller: PlayerController;
  timeline: PlayerTimeline;
  audioEngine: AudioPreviewEngine;
} {
  const fps = doc.settings.fps;
  const timeline = useMemo<PlayerTimeline>(() => {
    const idx = buildTimeline(doc);
    return { fps, starts: idx.starts, total: idx.total };
    // Hanya adegan dan fps yang memengaruhi garis waktu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.scenes, fps]);
  const [audioEngine] = useState(() => new AudioPreviewEngine());
  const [controller] = useState(() => new PlayerController(timeline, { onTransport: (e) => audioEngine.onTransport(e) }));
  useEffect(() => {
    controller.setTimeline(timeline);
  }, [controller, timeline]);
  useEffect(
    () => () => {
      controller.dispose();
      audioEngine.dispose();
    },
    [controller, audioEngine],
  );
  return { controller, timeline, audioEngine };
}
