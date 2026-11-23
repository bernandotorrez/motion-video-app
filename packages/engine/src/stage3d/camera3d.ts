import type { Stage3DData } from '@gerak/scene-spec';
import * as THREE from 'three';

export interface Camera3DPose {
  type: 'perspective' | 'orthographic';
  fov: number;
  position: [number, number, number];
  lookAt: [number, number, number];
  orthoHalfHeight: number;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

function easeInOutQuad(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - ((-2 * x + 2) ** 2) / 2;
}

/**
 * Menghitung pose kamera 3D deterministik pada `frame` tertentu tanpa status tersembunyi.
 */
export function computeStage3DCamera(
  stage3d: Stage3DData,
  frame: number,
  durationInFrames: number,
): Camera3DPose {
  const { camera } = stage3d;
  const total = Math.max(1, durationInFrames - 1);
  const t = easeInOutQuad(clamp01(frame / total));
  const amount = camera.moveAmount ?? 1;

  const [bx, by, bz] = camera.position;
  const [lx, ly, lz] = camera.lookAt;
  let px = bx;
  let py = by;
  let pz = bz;
  const txBase = lx;
  const ty = ly;
  let tx = txBase;
  let tz = lz;

  const move = camera.move ?? 'none';
  if (move === 'orbit') {
    const dx = bx - lx;
    const dz = bz - lz;
    const angle = (t - 0.5) * amount * Math.PI * 0.45;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    px = lx + dx * cos - dz * sin;
    pz = lz + dx * sin + dz * cos;
  } else if (move === 'dolly-in') {
    const factor = Math.min(0.68, t * amount * 0.22);
    px = bx + (lx - bx) * factor;
    py = by + (ly - by) * factor;
    pz = bz + (lz - bz) * factor;
  } else if (move === 'pan') {
    const shift = (t - 0.5) * amount * 1.8;
    const vx = lx - bx;
    const vz = lz - bz;
    const len = Math.hypot(vx, vz) || 1;
    // Vektor kanan di bidang XZ: tegak lurus terhadap arah pandang horizontal.
    const rx = -vz / len;
    const rz = vx / len;
    px = bx + rx * shift;
    pz = bz + rz * shift;
    tx = lx + rx * shift;
    tz = lz + rz * shift;
  }

  return {
    type: camera.type,
    fov: camera.fov ?? 42,
    position: [px, py, pz],
    lookAt: [tx, ty, tz],
    orthoHalfHeight: Math.max(2, Math.hypot(bx - lx, by - ly, bz - lz) * 0.38),
  };
}

/** Membuat kamera Three.js (Perspective atau Orthographic) sesuai pose dan rasio kanvas. */
export function buildThreeCamera(pose: Camera3DPose, aspectRatio: number): THREE.PerspectiveCamera | THREE.OrthographicCamera {
  if (pose.type === 'orthographic') {
    const h = pose.orthoHalfHeight;
    const w = h * aspectRatio;
    const cam = new THREE.OrthographicCamera(-w, w, h, -h, 0.1, 200);
    cam.position.set(...pose.position);
    cam.lookAt(...pose.lookAt);
    cam.updateMatrixWorld();
    return cam;
  }
  const cam = new THREE.PerspectiveCamera(pose.fov, aspectRatio, 0.1, 200);
  cam.position.set(...pose.position);
  cam.lookAt(...pose.lookAt);
  cam.updateMatrixWorld();
  return cam;
}
