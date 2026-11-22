import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { EventPayload, GerakBridge, IpcResult } from '@gerak/ipc-contract';
import { EVENT_CHANNEL_PREFIX, isChannelName, isEventName } from '@gerak/ipc-contract/names';

// Satu-satunya jembatan renderer ↔ main. Tidak mengekspos ipcRenderer mentah: hanya channel dan
// event yang terdaftar di kontrak yang bisa dilewati. Validasi isi input terjadi di main (Zod).
const bridge: GerakBridge = {
  platform: process.platform,

  invoke(channel, input) {
    if (!isChannelName(channel)) {
      const error: IpcResult<never> = {
        ok: false,
        error: { code: 'VALIDATION', userMessage: 'error.ipc.unknownChannel', retryable: false },
      };
      return Promise.resolve(error);
    }
    return ipcRenderer.invoke(channel, input);
  },

  on(event, listener) {
    if (!isEventName(event)) return () => undefined;
    const name = `${EVENT_CHANNEL_PREFIX}${event}`;
    const handler = (_e: IpcRendererEvent, payload: EventPayload<typeof event>) => listener(payload);
    ipcRenderer.on(name, handler);
    return () => {
      ipcRenderer.removeListener(name, handler);
    };
  },
};

contextBridge.exposeInMainWorld('gerak', bridge);
