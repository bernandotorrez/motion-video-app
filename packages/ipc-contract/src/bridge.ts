import type { ChannelInput, ChannelName, ChannelOutput } from './channels';
import type { IpcResult } from './errors';
import type { EventName, EventPayload } from './events';

/** Bentuk `window.gerak` yang diekspos preload (tanpa ipcRenderer mentah). */
export interface GerakBridge {
  readonly platform: string;
  invoke<C extends ChannelName>(
    channel: C,
    input: ChannelInput<C>,
  ): Promise<IpcResult<ChannelOutput<C>>>;
  /** Berlangganan event dari main. Mengembalikan fungsi untuk berhenti berlangganan. */
  on<E extends EventName>(event: E, listener: (payload: EventPayload<E>) => void): () => void;
}
