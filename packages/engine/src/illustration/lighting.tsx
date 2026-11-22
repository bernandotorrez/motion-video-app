import type { SceneData } from '@gerak/scene-spec';
import { createContext, useContext, type ReactNode } from 'react';

export interface Lighting {
  /** Arah datangnya cahaya, derajat searah jarum jam dari atas (0 = atas, 90 = kanan, 180 = bawah, 270 = kiri). */
  direction: number;
  /** Warna rim light. */
  color: string;
}

export const DEFAULT_LIGHTING: Lighting = { direction: 315, color: '#FFE9B8' };

/** Warna cahaya tepi tiap preset pencahayaan adegan (docs/03 `lighting.preset`). */
export const LIGHT_COLORS: Record<NonNullable<SceneData['lighting']>['preset'], string> = {
  day: '#FFF3D6',
  'golden-hour': '#FFC773',
  sunset: '#FF9A6B',
  'night-moon': '#BFD0FF',
  'interior-warm': '#FFD9A0',
  studio: '#FFFFFF',
};

export function lightingOf(lighting: SceneData['lighting']): Lighting {
  if (!lighting) return DEFAULT_LIGHTING;
  return { direction: lighting.direction ?? DEFAULT_LIGHTING.direction, color: LIGHT_COLORS[lighting.preset] };
}

const Ctx = createContext<Lighting>(DEFAULT_LIGHTING);
export const LightingProvider = ({ value, children }: { value: Lighting; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useLighting = (): Lighting => useContext(Ctx);

/**
 * Vektor (dx, dy) tempat tepi yang menghadap cahaya berada: cahaya dari kiri-atas → tepi kiri-atas bercahaya, jadi
 * bentuk digeser ke arah SEBALIKNYA (kanan-bawah) lalu bagian yang tak tertutup = tepi terang.
 */
export function rimOffset(direction: number, distance: number): { dx: number; dy: number } {
  const rad = (direction * Math.PI) / 180;
  // Arah datang cahaya (layar: x kanan, y bawah) = (sin, −cos); pergeseran bentuk berlawanan arah itu.
  return { dx: Math.round(-Math.sin(rad) * distance * 1e3) / 1e3, dy: Math.round(Math.cos(rad) * distance * 1e3) / 1e3 };
}
