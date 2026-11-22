import { useEffect, useState } from 'react';
import type { SettingsData, SettingsPatchData } from '@gerak/ipc-contract';
import { invoke } from './api';

export interface SettingsState {
  /** undefined selama pemuatan pertama. */
  settings: SettingsData | undefined;
  update: (patch: SettingsPatchData) => Promise<SettingsData>;
}

/** Salinan settings di renderer; tetap sinkron lewat event `settings:changed` (dari jendela mana pun). */
export function useSettings(): SettingsState {
  const [settings, setSettings] = useState<SettingsData | undefined>();

  useEffect(() => {
    let alive = true;
    const off = window.gerak.on('settings:changed', (next) => {
      if (alive) setSettings(next);
    });
    void invoke('settings:get', undefined).then((s) => {
      // Event yang datang lebih dulu (lebih baru) tidak boleh ditimpa hasil `get` yang terlambat.
      if (alive) setSettings((prev) => prev ?? s);
    });
    return () => {
      alive = false;
      off();
    };
  }, []);

  return { settings, update: (patch) => invoke('settings:set', patch) };
}
