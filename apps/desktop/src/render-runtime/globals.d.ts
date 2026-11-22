/** Jembatan dari `preload/render.ts` (hanya ada di jendela offscreen render). */
interface Window {
  gerakRender?: {
    register(handlers: { load(doc: unknown): Promise<void>; seek(frame: number): Promise<void> }): void;
    isReady(): boolean;
    load(doc: unknown): Promise<void>;
    seek(frame: number): Promise<void>;
  };
}
