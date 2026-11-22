import { browserScheduler, performanceClock, type FrameScheduler, type PlayerClock } from './clock';
import { initialQuality, nextQuality, qualityScale, type QualityState } from './quality';

export interface PlayerTimeline {
  fps: number;
  /** Frame awal tiap adegan. */
  starts: readonly number[];
  total: number;
}

export interface LoopRange {
  /** Frame awal (inklusif) dan akhir (eksklusif). */
  start: number;
  end: number;
}

export interface PlayerSnapshot {
  /** Frame bilangan bulat yang sedang ditampilkan. */
  frame: number;
  playing: boolean;
  loop: boolean;
  rate: number;
  /** Faktor skala resolusi 0..1 (kualitas adaptif). */
  quality: number;
  /** fps tampilan terukur (EMA); 0 bila belum ada sampel. */
  fps: number;
  /** Total frame yang dilewati karena tampilan lebih lambat dari jam. */
  droppedFrames: number;
}

export interface PlayerOptions {
  clock?: PlayerClock;
  scheduler?: FrameScheduler;
  /** Dipanggil saat jam harus mulai/berhenti/dipindah, mis. untuk menyelaraskan audio. */
  onTransport?: (event: { type: 'play' | 'pause' | 'seek'; timeSeconds: number; rate: number }) => void;
  /** Log fps (mode dev): dipanggil sekitar sekali per detik saat memutar. */
  onFpsLog?: (fps: number, quality: number) => void;
}

type Listener = () => void;

const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.floor(v)));
/** Toleransi galat floating point di batas frame (1/30 × 30 = 0,999…): tanpa ini frame bisa telat satu tick. */
const EPS = 1e-6;

/**
 * Pengendali pemutaran preview. Satu requestAnimationFrame berada DI LUAR engine; frame diturunkan dari jam
 * (bisa jam audio) sehingga frame yang terlewat dilompati, bukan membuat video tertinggal dari suara.
 * Frame selalu bilangan bulat: seek tepat ±0 frame.
 */
export class PlayerController {
  private timeline: PlayerTimeline;
  private readonly clock: PlayerClock;
  private readonly scheduler: FrameScheduler;
  private readonly opts: PlayerOptions;
  private readonly listeners = new Set<Listener>();

  private state: PlayerSnapshot;
  private snapshot: PlayerSnapshot;
  private loopRange: LoopRange | undefined;
  private handle: number | undefined;
  /** Titik acuan: pada waktu jam `anchorTime` pemutaran berada di frame (pecahan) `anchorFrame`. */
  private anchorTime = 0;
  private anchorFrame = 0;
  private lastTick = 0;
  private lastLog = 0;
  private qualityState: QualityState = initialQuality();
  private lastShown = 0;

  constructor(timeline: PlayerTimeline, options: PlayerOptions = {}) {
    this.timeline = timeline;
    this.opts = options;
    this.clock = options.clock ?? performanceClock;
    this.scheduler = options.scheduler ?? browserScheduler;
    this.state = { frame: 0, playing: false, loop: false, rate: 1, quality: 1, fps: 0, droppedFrames: 0 };
    this.snapshot = this.state;
  }

  // --- pembacaan -----------------------------------------------------------------------------------

  /** Referensi stabil sampai ada perubahan (aman untuk useSyncExternalStore). */
  getSnapshot = (): PlayerSnapshot => this.snapshot;

  subscribe = (listener: Listener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  get lastFrame(): number {
    return Math.max(0, this.timeline.total - 1);
  }

  /** Indeks adegan yang memuat frame sekarang. */
  get sceneIndex(): number {
    const { starts } = this.timeline;
    let idx = 0;
    for (let i = 0; i < starts.length; i += 1) if (starts[i]! <= this.state.frame) idx = i;
    return idx;
  }

  // --- kendali -------------------------------------------------------------------------------------

  play(): void {
    if (this.state.playing || this.timeline.total === 0) return;
    // Memutar dari akhir = mulai ulang dari awal rentang.
    const range = this.effectiveRange();
    let frame = this.state.frame;
    if (frame >= range.end - 1) frame = range.start;
    this.anchor(frame);
    this.set({ playing: true, frame });
    this.opts.onTransport?.({ type: 'play', timeSeconds: frame / this.timeline.fps, rate: this.state.rate });
    this.lastTick = this.clock.now();
    this.lastLog = this.lastTick;
    this.schedule();
  }

  pause(): void {
    if (!this.state.playing) return;
    this.cancel();
    this.set({ playing: false });
    this.opts.onTransport?.({ type: 'pause', timeSeconds: this.state.frame / this.timeline.fps, rate: this.state.rate });
  }

  toggle(): void {
    if (this.state.playing) this.pause();
    else this.play();
  }

  /** Pindah ke frame global (dijepit ke [0, total−1]). Tetap memutar bila sedang memutar. */
  seek(frame: number): void {
    const f = clampInt(Number.isFinite(frame) ? frame : 0, 0, this.lastFrame);
    this.anchor(f);
    this.set({ frame: f });
    this.opts.onTransport?.({ type: 'seek', timeSeconds: f / this.timeline.fps, rate: this.state.rate });
  }

  seekBy(delta: number): void {
    this.seek(this.state.frame + delta);
  }

  seekToScene(index: number): void {
    const { starts } = this.timeline;
    if (starts.length === 0) return;
    this.seek(starts[Math.min(starts.length - 1, Math.max(0, Math.floor(index)))]!);
  }

  setLoop(loop: boolean): void {
    this.set({ loop });
  }

  /** Mengulang satu adegan (atau rentang bebas). `undefined` = seluruh video. Rentang di luar batas dijepit. */
  setLoopRange(range: LoopRange | undefined): void {
    if (!range) {
      this.loopRange = undefined;
      return;
    }
    const start = clampInt(range.start, 0, this.lastFrame);
    const end = clampInt(range.end, start + 1, this.timeline.total);
    this.loopRange = { start, end };
    this.set({ loop: true });
    if (this.state.frame < start || this.state.frame >= end) this.seek(start);
  }

  loopScene(index: number | undefined): void {
    if (index === undefined) {
      this.setLoopRange(undefined);
      return;
    }
    const { starts, total } = this.timeline;
    const i = Math.min(starts.length - 1, Math.max(0, Math.floor(index)));
    if (i < 0) return;
    this.setLoopRange({ start: starts[i]!, end: i + 1 < starts.length ? starts[i + 1]! : total });
  }

  setRate(rate: number): void {
    const r = Math.min(4, Math.max(0.25, Number.isFinite(rate) ? rate : 1));
    if (this.state.playing) this.anchor(this.state.frame);
    this.set({ rate: r });
  }

  /** Dokumen berubah (adegan ditambah/diperpanjang): frame dijepit ulang, pemutaran dilanjutkan dari frame sekarang. */
  setTimeline(timeline: PlayerTimeline): void {
    this.timeline = timeline;
    if (this.loopRange && this.loopRange.end > timeline.total) this.loopRange = undefined;
    const f = clampInt(this.state.frame, 0, this.lastFrame);
    this.anchor(f);
    this.set({ frame: f });
  }

  dispose(): void {
    this.cancel();
    this.listeners.clear();
  }

  // --- internal ------------------------------------------------------------------------------------

  private effectiveRange(): LoopRange {
    return this.loopRange ?? { start: 0, end: this.timeline.total };
  }

  private anchor(frame: number): void {
    this.anchorTime = this.clock.now();
    this.anchorFrame = frame;
  }

  private schedule(): void {
    this.handle = this.scheduler.request(this.tick);
  }

  private cancel(): void {
    if (this.handle !== undefined) this.scheduler.cancel(this.handle);
    this.handle = undefined;
  }

  private readonly tick = (): void => {
    this.handle = undefined;
    if (!this.state.playing) return;
    const now = this.clock.now();
    const { fps } = this.timeline;
    const range = this.effectiveRange();
    const length = range.end - range.start;
    let exact = this.anchorFrame + (now - this.anchorTime) * fps * this.state.rate;
    let ended = false;

    if (exact + EPS >= range.end) {
      if (this.state.loop && length > 0) {
        // Bungkus ke dalam rentang tanpa kehilangan fase; jangkar digeser agar tidak terus mengakumulasi.
        exact = range.start + ((exact - range.start) % length);
        this.anchorFrame = exact;
        this.anchorTime = now;
      } else {
        exact = range.end - 1;
        ended = true;
      }
    }

    const frame = clampInt(exact + EPS, 0, this.lastFrame);
    const interval = now - this.lastTick;
    this.lastTick = now;

    let dropped = this.state.droppedFrames;
    const advanced = frame >= this.lastShown ? frame - this.lastShown : 0;
    if (advanced > 1 && !ended) dropped += advanced - 1;
    this.lastShown = frame;

    this.qualityState = nextQuality(this.qualityState, interval, fps);
    const quality = qualityScale(this.qualityState.step);
    const shownFps = this.qualityState.avgInterval > 0 ? 1 / this.qualityState.avgInterval : 0;

    if (this.opts.onFpsLog && now - this.lastLog >= 1) {
      this.lastLog = now;
      this.opts.onFpsLog(Math.round(shownFps * 10) / 10, quality);
    }

    if (ended) {
      this.cancel();
      this.set({ frame, playing: false, quality, fps: shownFps, droppedFrames: dropped });
      this.opts.onTransport?.({ type: 'pause', timeSeconds: frame / fps, rate: this.state.rate });
      return;
    }
    // fps berubah terus; hanya terbitkan bila frame/kualitas berubah agar React tidak render ulang tanpa perlu.
    if (frame !== this.state.frame || quality !== this.state.quality) {
      this.set({ frame, quality, fps: shownFps, droppedFrames: dropped });
    } else {
      this.state = { ...this.state, fps: shownFps, droppedFrames: dropped };
    }
    this.schedule();
  };

  private set(patch: Partial<PlayerSnapshot>): void {
    const next = { ...this.state, ...patch };
    const changed = (Object.keys(patch) as (keyof PlayerSnapshot)[]).some((k) => this.state[k] !== next[k]);
    this.state = next;
    if (!changed) return;
    this.lastShown = next.frame;
    this.snapshot = next;
    for (const l of [...this.listeners]) l();
  }
}
