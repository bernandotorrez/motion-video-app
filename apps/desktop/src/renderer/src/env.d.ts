/// <reference types="vite/client" />
import type { GerakBridge } from '@gerak/ipc-contract';

declare global {
  interface Window {
    /** Diekspos oleh preload (`src/preload/index.ts`). */
    gerak: GerakBridge;
  }
}
