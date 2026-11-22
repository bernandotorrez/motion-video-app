import { useSyncExternalStore } from 'react';
import type { PlayerController, PlayerSnapshot } from './PlayerController';

/** Berlangganan status pemutar; render ulang hanya saat frame/kualitas/transport berubah. */
export function usePlayer(controller: PlayerController): PlayerSnapshot {
  return useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
}
