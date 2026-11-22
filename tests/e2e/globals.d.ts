import type { GerakBridge } from '../../packages/ipc-contract/src/bridge';

declare global {
  interface Window {
    /** Diekspos oleh preload aplikasi; hanya tersedia di dalam `page.evaluate`. */
    gerak: GerakBridge;
  }
}
