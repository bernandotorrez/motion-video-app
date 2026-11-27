import type { ProjectDocumentData, SceneElementData } from '@gerak/scene-spec';
import { useEffect, useState } from 'react';
import { CodeHost, type CodeHostOptions } from './CodeHost';
import { codeErrorStore } from './codeErrors';

const realClock: CodeHostOptions['clock'] = {
  setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms),
  clearTimeout: (h) => globalThis.clearTimeout(h as number),
};

const hasCode = (els: readonly SceneElementData[]): boolean => els.some((e) => e.type === 'code' || (e.type === 'group' && hasCode(e.children)));
/** iframe runner hanya dibuat bila dokumen benar-benar berisi elemen code. */
export const docHasCode = (doc: Pick<ProjectDocumentData, 'scenes'>): boolean => doc.scenes.some((s) => hasCode(s.elements));

export function createCodeHost(mode: CodeHostOptions['mode'], onError?: CodeHostOptions['onError'], onSuccess?: CodeHostOptions['onSuccess']): CodeHost {
  return new CodeHost({ mode, clock: realClock, ...(onError ? { onError } : {}), ...(onSuccess ? { onSuccess } : {}) });
}

/** Satu CodeHost per komponen pemakai selama dokumen berisi elemen code; dibuang saat tidak lagi dibutuhkan. */
export function useCodeHost(mode: CodeHostOptions['mode'], enabled: boolean): CodeHost | undefined {
  const [host, setHost] = useState<CodeHost | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    // Galat pratinjau ditampilkan inspector (lencana + "Minta AI memperbaiki").
    const h = createCodeHost(mode, (elementId, r) => codeErrorStore.set(elementId, r), (elementId) => codeErrorStore.clear(elementId));
    setHost(h);
    return () => {
      h.dispose();
      setHost(undefined);
    };
  }, [mode, enabled]);
  return host;
}
