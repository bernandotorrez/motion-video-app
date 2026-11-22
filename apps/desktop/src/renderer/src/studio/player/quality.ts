/** Skala resolusi preview. Preview memakai ukuran lebih kecil dengan rasio sama (Composition.outputWidth). */
export const QUALITY_STEPS = [1, 0.75, 0.5] as const;

export interface QualityState {
  step: number;
  /** EMA lama antar-frame tampilan (detik). */
  avgInterval: number;
  slowStreak: number;
  fastStreak: number;
}

export const initialQuality = (): QualityState => ({ step: 0, avgInterval: 0, slowStreak: 0, fastStreak: 0 });

const EMA = 0.15;
/** Turun bila fps nyata < 85% target selama 20 tick; naik lagi bila ≥ 97% selama 180 tick (histeresis). */
const SLOW_RATIO = 0.85;
const FAST_RATIO = 0.97;
const SLOW_TICKS = 20;
const FAST_TICKS = 180;

/** Murni: satu sampel interval frame nyata → status kualitas berikutnya. */
export function nextQuality(state: QualityState, interval: number, targetFps: number): QualityState {
  if (!(interval > 0) || !(targetFps > 0)) return state;
  const avgInterval = state.avgInterval === 0 ? interval : state.avgInterval + (interval - state.avgInterval) * EMA;
  const fps = 1 / avgInterval;
  const { step } = state;
  let { slowStreak, fastStreak } = state;
  if (fps < targetFps * SLOW_RATIO) {
    slowStreak += 1;
    fastStreak = 0;
  } else if (fps >= targetFps * FAST_RATIO) {
    fastStreak += 1;
    slowStreak = 0;
  } else {
    slowStreak = 0;
    fastStreak = 0;
  }
  if (slowStreak >= SLOW_TICKS && step < QUALITY_STEPS.length - 1) {
    return { step: step + 1, avgInterval, slowStreak: 0, fastStreak: 0 };
  }
  if (fastStreak >= FAST_TICKS && step > 0) {
    return { step: step - 1, avgInterval, slowStreak: 0, fastStreak: 0 };
  }
  return { step, avgInterval, slowStreak, fastStreak };
}

export const qualityScale = (step: number): number => QUALITY_STEPS[Math.min(QUALITY_STEPS.length - 1, Math.max(0, step))]!;
