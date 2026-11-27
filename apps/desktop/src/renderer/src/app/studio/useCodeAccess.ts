import { useCallback, useEffect, useState } from 'react';
import { invoke } from '../../lib/api';
import { useSettings } from '../../lib/useSettings';
import type { CodeAccess } from './inspector/CodeStyle';

interface Loaded {
  projectId: string;
  pro: boolean;
  trusted: boolean;
}

/** Panggilan IPC yang gagal (juga yang melempar sinkron, mis. preload lama tanpa kanal) menjadi penolakan biasa. */
const attempt = <T,>(run: () => Promise<T>): Promise<T> => {
  try {
    return run();
  } catch (e) {
    return Promise.reject(e);
  }
};

/**
 * Hak Pro, persetujuan menjalankan kode proyek, dan pengaturan elemen code (spec custom-code-scene §5.6–5.7).
 * GAGAL-TERTUTUP: selama jawaban belum datang (juga saat pindah proyek) atau bila IPC gagal, kode tidak dijalankan,
 * proyek dianggap belum disetujui, dan pengguna dianggap Gratis. Penegakan sebenarnya tetap di main.
 */
export function useCodeAccess(projectId: string): CodeAccess & { enabled: boolean } {
  const { settings } = useSettings();
  const [loaded, setLoaded] = useState<Loaded | undefined>();
  useEffect(() => {
    let alive = true;
    void Promise.allSettled([attempt(() => invoke('app:entitlements', undefined)), attempt(() => invoke('project:codeTrust', { id: projectId }))]).then(([ent, trust]) => {
      if (!alive) return;
      setLoaded({ projectId, pro: ent.status === 'fulfilled' && ent.value.pro, trusted: trust.status === 'fulfilled' && trust.value.trusted });
    });
    return () => {
      alive = false;
    };
  }, [projectId]);
  const current = loaded?.projectId === projectId ? loaded : undefined;
  const pro = current?.pro ?? false;
  const trusted = current?.trusted ?? false;
  const onTrust = useCallback(() => {
    void attempt(() => invoke('project:trustCode', { id: projectId })).then(
      () => setLoaded((prev) => ({ projectId, pro: prev?.projectId === projectId ? prev.pro : false, trusted: true })),
      () => undefined,
    );
  }, [projectId]);
  return { pro, trusted, onTrust, enabled: current !== undefined && trusted && settings?.ai.codeScenes === 'auto' };
}
