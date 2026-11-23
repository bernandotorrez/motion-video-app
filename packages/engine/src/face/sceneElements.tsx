import type { AmbientPresetData, MotionStyleData, SceneElementData } from '@gerak/scene-spec';
import { createContext, useContext, type ReactNode } from 'react';

export interface SceneElements {
  /** Elemen tingkat atas adegan menurut id (target `face.attachTo`). */
  byId: ReadonlyMap<string, SceneElementData>;
  sceneDuration: number;
  /** Elemen yang diminta bergerak mengikuti sebuah rute (id traveler → elemen `route`). */
  travelers: ReadonlyMap<string, SceneElementData>;
  /** Seluruh preset ambient adegan; `ambientFor(el)` = yang berlaku pada elemen itu. */
  ambient: readonly AmbientPresetData[];
  /** True bila adegan memiliki lapisan Stage3D aktif (elemen `model3d` ditangani Stage3DView). */
  hasStage3d?: boolean;
  /** Gaya gerak proyek & adegan aktif (T-161). */
  projectMotionStyle?: MotionStyleData | undefined;
  sceneMotionStyle?: MotionStyleData | undefined;
}

const Ctx = createContext<SceneElements | undefined>(undefined);
export const SceneElementsProvider = ({ value, children }: { value: SceneElements; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useSceneElements = (): SceneElements | undefined => useContext(Ctx);
