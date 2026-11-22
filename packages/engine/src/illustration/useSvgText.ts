import { useLayoutEffect, useState } from 'react';
import { useReadiness } from '../readiness/react';

const textCache = new Map<string, Promise<string>>();
const loadText = (url: string): Promise<string> => {
  let hit = textCache.get(url);
  if (!hit) {
    hit = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.text();
    });
    textCache.set(url, hit);
    hit.catch(() => textCache.delete(url)); // jangan menyimpan kegagalan
  }
  return hit;
};

/**
 * Isi SVG prop: dari `svgSource` (sudah dimuat, sinkron) bila ada; kalau tidak diunduh dari `url` dan didaftarkan di
 * registry kesiapan sampai selesai (render ekspor menunggu `waitUntilReady`).
 */
export function useSvgText(url: string | undefined, preloaded: string | undefined, onError: (message: string) => void): string | undefined {
  const registry = useReadiness();
  const [loaded, setLoaded] = useState<{ url: string; text: string } | undefined>();
  useLayoutEffect(() => {
    if (preloaded !== undefined || !url) return;
    let cancelled = false;
    const done = registry?.register(`illustration:${url}`);
    loadText(url)
      .then((text) => {
        if (!cancelled) setLoaded({ url, text });
      })
      .catch((error: unknown) => onError(`Ilustrasi gagal dimuat (${url}): ${error instanceof Error ? error.message : String(error)}`))
      .finally(() => done?.());
    return () => {
      cancelled = true;
      done?.();
    };
    // `onError` berasal dari konteks panggilan; pemuatan hanya bergantung pada url.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, preloaded, registry]);
  if (preloaded !== undefined) return preloaded;
  return loaded && loaded.url === url ? loaded.text : undefined;
}

