import { createContext, useCallback, useContext, useLayoutEffect, useRef, type ReactNode, type RefCallback } from 'react';
import type { ReadinessRegistry } from './registry';

const Ctx = createContext<ReadinessRegistry | undefined>(undefined);

export function ReadinessProvider({ registry, children }: { registry: ReadinessRegistry | undefined; children: ReactNode }) {
  return <Ctx.Provider value={registry}>{children}</Ctx.Provider>;
}

export const useReadiness = (): ReadinessRegistry | undefined => useContext(Ctx);

/**
 * Melacak pemuatan sebuah <img>: terdaftar saat dipasang (sebelum paint), selesai saat `load`/`error`
 * (atau langsung bila gambar sudah di cache). Tanpa registry, hook ini tidak melakukan apa-apa.
 */
export function useTrackedImage(url: string | undefined, onError?: (url: string) => void) {
  const registry = useReadiness();
  const doneRef = useRef<(() => void) | undefined>(undefined);
  const elementRef = useRef<HTMLImageElement | null>(null);

  useLayoutEffect(() => {
    if (!registry || !url) return;
    const done = registry.register(`img:${url}`);
    doneRef.current = done;
    if (elementRef.current?.complete && elementRef.current.naturalWidth > 0) done();
    return () => {
      done();
      doneRef.current = undefined;
    };
  }, [registry, url]);

  const ref: RefCallback<HTMLImageElement> = useCallback((node) => {
    elementRef.current = node;
  }, []);

  return {
    ref,
    onLoad: () => doneRef.current?.(),
    onError: () => {
      if (url) onError?.(url);
      doneRef.current?.(); // gagal tetap "selesai": jangan menahan render selamanya; peringatan sudah dilaporkan
    },
  };
}

/** Mendaftarkan font yang dipakai agar render menunggu sampai font benar-benar siap. */
export function useFontReadiness(descriptors: readonly string[]): void {
  const registry = useReadiness();
  const key = descriptors.join('|');
  useLayoutEffect(() => {
    if (!registry || typeof document === 'undefined' || !document.fonts) return;
    const dones = descriptors.map((d) => {
      const done = registry.register(`font:${d}`);
      document.fonts.load(d).then(done, done);
      return done;
    });
    return () => dones.forEach((d) => d());
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` mewakili isi `descriptors`
  }, [registry, key]);
}
