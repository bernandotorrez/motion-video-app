/** Sumber waktu pemutaran dalam detik. Dipisah agar audio bisa menjadi jam utama dan test memakai jam palsu. */
export interface PlayerClock {
  /** Waktu monoton saat ini (detik). */
  now(): number;
}

export const performanceClock: PlayerClock = { now: () => performance.now() / 1000 };

/** Jam dari AudioContext: audio dan video tidak bergeser satu sama lain selama pemutaran panjang. */
export function audioContextClock(ctx: Pick<AudioContext, 'currentTime'>): PlayerClock {
  return { now: () => ctx.currentTime };
}

/** Penjadwal frame. Di renderer = requestAnimationFrame; di test = penjadwal manual. */
export interface FrameScheduler {
  request(cb: () => void): number;
  cancel(handle: number): void;
}

export const browserScheduler: FrameScheduler = {
  request: (cb) => requestAnimationFrame(() => cb()),
  cancel: (h) => cancelAnimationFrame(h),
};
