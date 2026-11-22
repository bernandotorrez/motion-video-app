import { useCallback, useEffect, useRef, useState } from 'react';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import { invoke } from '../../lib/api';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';
const SAVE_DELAY_MS = 600;

/**
 * Dokumen proyek untuk layar yang mengedit: dimuat dari main, perubahan lokal disimpan otomatis (debounce 600 ms) dan
 * dilepas (flush) saat layar ditutup. Selama AI mengerjakan proyek (`locked`) tidak ada penyimpanan: main menulis
 * hasilnya sendiri, lalu layar memuat ulang (`reload`).
 */
export function useProjectDoc(projectId: string, locked: boolean) {
  const [doc, setDoc] = useState<ProjectDocumentData | undefined>();
  const [loadFailed, setLoadFailed] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const latest = useRef<ProjectDocumentData | undefined>(undefined);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const lockedRef = useRef(locked);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);

  const reload = useCallback(async () => {
    try {
      const next = await invoke('project:open', { id: projectId });
      latest.current = next;
      dirty.current = false;
      setDoc(next);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    }
  }, [projectId]);

  // Muat awal (promise langsung: setState hanya di callback, bukan sinkron di dalam efek).
  useEffect(() => {
    let alive = true;
    invoke('project:open', { id: projectId }).then(
      (next) => {
        if (!alive) return;
        latest.current = next;
        dirty.current = false;
        setDoc(next);
        setLoadFailed(false);
      },
      () => alive && setLoadFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [projectId]);

  const flush = useCallback(async () => {
    clearTimeout(timer.current);
    if (!dirty.current || !latest.current || lockedRef.current) return;
    dirty.current = false;
    setSaveState('saving');
    try {
      await invoke('project:save', { id: projectId, doc: latest.current });
      setSaveState('saved');
    } catch {
      dirty.current = true;
      setSaveState('error');
    }
  }, [projectId]);

  const update = useCallback(
    (change: (d: ProjectDocumentData) => ProjectDocumentData) => {
      if (!latest.current || lockedRef.current) return;
      latest.current = change(latest.current);
      dirty.current = true;
      setDoc(latest.current);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), SAVE_DELAY_MS);
    },
    [flush],
  );

  // Simpan sisa perubahan saat layar ditutup/berpindah.
  useEffect(() => () => void flush(), [flush]);

  return { doc, loadFailed, saveState, update, reload, flush };
}
