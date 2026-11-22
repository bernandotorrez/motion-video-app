import { buildTimeline } from '@gerak/engine';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useEffect, useMemo, useState } from 'react';
import { PlayerController, type PlayerTimeline } from '../../../studio/player';

/**
 * Satu pemutar untuk seluruh Studio (preview dan timeline berbagi playhead). Timeline mengikuti dokumen: menambah,
 * memangkas, atau mengurutkan adegan tidak memulai ulang pemutaran.
 */
export function usePlayerController(doc: Pick<ProjectDocumentData, 'scenes' | 'settings'>): { controller: PlayerController; timeline: PlayerTimeline } {
  const fps = doc.settings.fps;
  const timeline = useMemo<PlayerTimeline>(() => {
    const idx = buildTimeline(doc);
    return { fps, starts: idx.starts, total: idx.total };
    // Hanya adegan dan fps yang memengaruhi garis waktu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.scenes, fps]);
  const [controller] = useState(() => new PlayerController(timeline));
  useEffect(() => {
    controller.setTimeline(timeline);
  }, [controller, timeline]);
  useEffect(() => () => controller.dispose(), [controller]);
  return { controller, timeline };
}
