import type { AmbientPresetData, SceneElementData } from '@gerak/scene-spec';
import { createContext, useContext, type ReactNode } from 'react';

export interface SceneElements {
  /** Elemen tingkat atas adegan menurut id (target `face.attachTo`). */
  byId: ReadonlyMap<string, SceneElementData>;
  sceneDuration: number;
  /** Elemen yang diminta bergerak mengikuti sebuah rute (id traveler → elemen `route`). */
  travelers: ReadonlyMap<string, SceneElementData>;
  /** Seluruh preset ambient adegan; `ambientFor(el)` = yang berlaku pada elemen itu. */
  ambient: readonly AmbientPresetData[];
}

const Ctx = createContext<SceneElements | undefined>(undefined);
export const SceneElementsProvider = ({ value, children }: { value: SceneElements; children: ReactNode }) => <Ctx.Provider value={value}>{children}</Ctx.Provider>;
export const useSceneElements = (): SceneElements | undefined => useContext(Ctx);
