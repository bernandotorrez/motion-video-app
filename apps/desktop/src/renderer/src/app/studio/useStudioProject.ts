import { useCallback, useEffect, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { invoke } from '../../lib/api';
import { createProjectStore, type ProjectStore } from './projectStore';

/**
 * Sesi penyuntingan satu proyek: store (undo/redo + autosave 1 dtk) dibuat per proyek, dimuat dari main, dan dilepas
 * (flush) saat layar ditutup agar tidak ada perubahan yang hilang.
 */
export function useStudioProject(projectId: string) {
  const [session, setSession] = useState<ProjectStore | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const storeRef = useRef<ProjectStore | undefined>(undefined);

  useEffect(() => {
    const ps = createProjectStore({ save: (doc) => invoke('project:save', { id: projectId, doc }).then(() => undefined) });
    storeRef.current = ps;
    let alive = true;
    invoke('project:open', { id: projectId }).then(
      (doc) => {
        if (!alive) return;
        ps.load(doc);
        setLoadFailed(false);
        setSession(ps);
      },
      () => alive && setLoadFailed(true),
    );
    return () => {
      alive = false;
      if (storeRef.current === ps) storeRef.current = undefined;
      void ps.flush().finally(() => ps.dispose());
      setSession(undefined);
    };
  }, [projectId]);

  const reload = useCallback(async () => {
    const ps = storeRef.current;
    if (!ps) return;
    try {
      const doc = await invoke('project:open', { id: projectId });
      if (storeRef.current === ps) ps.load(doc);
    } catch {
      // Penulisan parsial/gagal sementara diabaikan; muat ulang final saat job:done tetap dipanggil.
    }
  }, [projectId]);

  return { session, loadFailed, reload };
}

const EMPTY_STORE = createProjectStore({ save: () => Promise.resolve() });

/** Membaca potongan state dari store sesi (store kosong sebelum proyek termuat). */
export function useSessionState<T>(session: ProjectStore | undefined, selector: (s: ReturnType<ProjectStore['store']['getState']>) => T): T {
  return useStore((session ?? EMPTY_STORE).store, selector);
}
