import { ThumbsResult } from '@gerak/ipc-contract';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { invoke } from '../../../lib/api';
import type { PlayerController } from '../../../studio/player';

/** Jeda setelah perubahan terakhir sebelum meminta thumbnail baru: perubahan beruntun (geser, ketik) digabung. */
export const THUMB_DEBOUNCE_MS = 600;

/**
 * URL thumbnail per adegan (T-073). Setelah dokumen berubah dan tenang selama `THUMB_DEBOUNCE_MS`, dokumen terkini dikirim ke
 * main yang menggambar HANYA adegan yang isinya berubah di jendela offscreen terpisah. Tidak meminta apa pun selama pratinjau
 * sedang diputar (agar tak bersaing dengan pemutaran); begitu dijeda, permintaan yang tertunda dikirim.
 */
export function useSceneThumbnails(projectId: string, doc: ProjectDocumentData, controller: PlayerController): ReadonlyMap<string, string> {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(new Map());
  const playing = useSyncExternalStore(controller.subscribe, () => controller.getSnapshot().playing, () => false);
  const docRef = useRef(doc);
  useEffect(() => {
    docRef.current = doc;
  });

  // Struktur dokumen dibagi (Immer): identitas bagian ini hanya berganti bila isinya berubah.
  const { scenes, settings, assets } = doc;
  useEffect(() => {
    if (playing) return;
    let alive = true;
    const timer = setTimeout(() => {
      invoke('thumbs:generate', { projectId, doc: docRef.current }).then(
        (raw) => {
          const parsed = ThumbsResult.safeParse(raw);
          if (alive && parsed.success) setUrls(new Map(parsed.data.scenes.map((s) => [s.sceneId, s.url])));
        },
        () => undefined, // thumbnail hanya hiasan: gagal menggambar tidak boleh mengganggu penyuntingan
      );
    }, THUMB_DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [projectId, scenes, settings, assets, playing]);

  return urls;
}
