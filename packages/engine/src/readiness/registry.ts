/** Terlempar bila aset belum siap setelah batas waktu; membawa nama aset yang masih menunggu. */
export class AssetTimeoutError extends Error {
  readonly code = 'ASSET_TIMEOUT' as const;
  constructor(
    readonly pending: readonly string[],
    readonly timeoutMs: number,
  ) {
    super(`Aset belum siap setelah ${timeoutMs} ms: ${pending.join(', ')}`);
    this.name = 'AssetTimeoutError';
  }
}

/** Jam yang dapat disuntikkan: engine tidak memakai timer global, dan tes memakai jam palsu. */
export interface ReadinessClock {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

const defaultClock: ReadinessClock = {
  setTimeout: (cb, ms) => globalThis.setTimeout(cb, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as number),
};

export interface WaitOptions {
  /** Default 10 detik. */
  timeoutMs?: number;
  clock?: ReadinessClock;
  /** Dipanggil setelah semua aset siap, mis. menunggu dua kali paint sebelum mengambil frame. */
  settle?: () => Promise<void>;
}

/**
 * Mencatat aset yang sedang dimuat (gambar, font, Lottie, model 3D). Mode render menunggu `waitUntilReady`
 * sebelum mengambil frame, sehingga video tidak pernah berisi gambar yang belum termuat.
 */
export class ReadinessRegistry {
  readonly #pending = new Map<string, number>();
  readonly #listeners = new Set<() => void>();

  /** Mendaftarkan aset yang sedang dimuat. Kembalian `done` aman dipanggil berulang kali. */
  register(key: string): () => void {
    this.#pending.set(key, (this.#pending.get(key) ?? 0) + 1);
    let finished = false;
    return () => {
      if (finished) return;
      finished = true;
      const left = (this.#pending.get(key) ?? 1) - 1;
      if (left <= 0) this.#pending.delete(key);
      else this.#pending.set(key, left);
      if (this.#pending.size === 0) for (const l of [...this.#listeners]) l();
    };
  }

  get pending(): string[] {
    return [...this.#pending.keys()];
  }

  get isReady(): boolean {
    return this.#pending.size === 0;
  }

  async waitUntilReady(options: WaitOptions = {}): Promise<void> {
    const { timeoutMs = 10_000, clock = defaultClock, settle } = options;
    while (!this.isReady) {
      await new Promise<void>((resolve, reject) => {
        const handle = clock.setTimeout(() => {
          this.#listeners.delete(onIdle);
          reject(new AssetTimeoutError(this.pending, timeoutMs));
        }, timeoutMs);
        const onIdle = () => {
          clock.clearTimeout(handle);
          this.#listeners.delete(onIdle);
          resolve();
        };
        this.#listeners.add(onIdle);
      });
    }
    await settle?.();
    // Aset baru bisa terdaftar saat settle berjalan (mis. React memasang elemen berikutnya).
    if (!this.isReady) await this.waitUntilReady(options);
  }
}
