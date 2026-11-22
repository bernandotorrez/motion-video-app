import type { Camera2DData } from '@gerak/scene-spec';
import { interpolate } from '../time/interpolate';

export interface CameraState {
  /** Pergeseran dalam unit kanvas. */
  x: number;
  y: number;
  zoom: number;
  /** Derajat. */
  rotation: number;
}

export const IDENTITY_CAMERA: CameraState = { x: 0, y: 0, zoom: 1, rotation: 0 };

/**
 * Kamera 2D (Ken Burns) pada `frame` lokal adegan: interpolasi antar keyframe dengan easeInOutSine,
 * menahan nilai di ujung. Tanpa keyframe = kamera diam.
 */
export function cameraAt(camera: Camera2DData | undefined, frame: number): CameraState {
  const kf = camera?.keyframes;
  if (!kf || kf.length === 0) return IDENTITY_CAMERA;
  if (kf.length === 1) {
    const only = kf[0]!;
    return { x: only.x, y: only.y, zoom: only.zoom, rotation: only.rotation ?? 0 };
  }
  const frames = kf.map((k) => k.frame);
  // interpolate() menuntut input naik ketat; keyframe dengan frame sama dipisah 1e-6 agar tetap berurutan.
  const input = frames.map((f, i) => (i > 0 && f <= frames[i - 1]! ? frames[i - 1]! + 1e-6 : f));
  const ease = { easing: 'easeInOutSine' } as const;
  return {
    x: interpolate(frame, input, kf.map((k) => k.x), ease),
    y: interpolate(frame, input, kf.map((k) => k.y), ease),
    zoom: interpolate(frame, input, kf.map((k) => k.zoom), ease),
    rotation: interpolate(frame, input, kf.map((k) => k.rotation ?? 0), ease),
  };
}
