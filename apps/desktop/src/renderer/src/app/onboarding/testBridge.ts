import type { AppErrorData } from '@gerak/ipc-contract';

type Handler = (input: unknown) => unknown;
type Listener = (payload: unknown) => void;

/** Registri pendengar event yang SAMA antar tes: `getJobStore()` menempel pada jembatan pertama, jadi event harus lewat registri bersama. */
const registry: Map<string, Set<Listener>> = ((globalThis as unknown as { __gerakTestListeners?: Map<string, Set<Listener>> }).__gerakTestListeners ??= new Map());

/** Memancarkan event main → renderer (mis. `job:done`) ke semua pendengar terdaftar. */
export function emitEvent(name: string, payload: unknown): void {
  for (const l of registry.get(name) ?? []) l(payload);
}

/** `window.gerak` palsu untuk tes renderer: `handlers[channel]` mengembalikan data, atau melempar `{ error }` untuk galat IPC. */
export function installBridge(handlers: Record<string, Handler>) {
  const calls: { channel: string; input: unknown }[] = [];
  const bridge = {
    invoke: async (channel: string, input: unknown) => {
      calls.push({ channel, input });
      const handler = handlers[channel];
      if (!handler) throw new Error(`channel tak dikenal di tes: ${channel}`);
      try {
        return { ok: true as const, data: await handler(input) };
      } catch (e) {
        const error = (e as { appError?: AppErrorData }).appError;
        if (error) return { ok: false as const, error };
        throw e;
      }
    },
    on: (name: string, cb: Listener) => {
      const set = registry.get(name) ?? new Set<Listener>();
      set.add(cb);
      registry.set(name, set);
      return () => set.delete(cb);
    },
  };
  (globalThis as unknown as { window: { gerak: unknown } }).window.gerak = bridge;
  return { calls, of: (channel: string) => calls.filter((c) => c.channel === channel).map((c) => c.input) };
}

export const ipcError = (code: AppErrorData['code'], userMessage: string): Error => Object.assign(new Error(userMessage), { appError: { code, userMessage, retryable: false } });

export const DEFAULT_SETTINGS = { locale: 'id', onboardingCompleted: false };
