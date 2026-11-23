import type { SceneElementData, Stage3DData } from '@gerak/scene-spec';
import * as THREE from 'three';

type Model3DElementData = Extract<SceneElementData, { type: 'model3d' }>;
import { elementState } from '../animate/element';
import { computeStage3DCamera, buildThreeCamera } from './camera3d';

export interface BuiltStage3D {
  scene: THREE.Scene;
  nodes: Map<string, THREE.Object3D>;
  disposables: Set<THREE.Object3D>;
}

/** Mengumpulkan semua elemen `model3d` secara berurutan (termasuk dalam grup). */
export function collectModel3DElements(elements: readonly SceneElementData[]): Model3DElementData[] {
  const out: Model3DElementData[] = [];
  const visit = (list: readonly SceneElementData[]) => {
    for (const el of list) {
      if (el.type === 'model3d') out.push(el);
      else if (el.type === 'group') visit(el.children);
    }
  };
  visit(elements);
  return out;
}

const TEXTURE_KEYS = [
  'map',
  'alphaMap',
  'aoMap',
  'bumpMap',
  'displacementMap',
  'emissiveMap',
  'envMap',
  'lightMap',
  'metalnessMap',
  'normalMap',
  'roughnessMap',
] as const;

function disposeMaterial(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>;
  for (const key of TEXTURE_KEYS) {
    const val = rec[key];
    if (val instanceof THREE.Texture) val.dispose();
  }
  mat.dispose();
}

/** Melepas seluruh geometry, material, dan texture di bawah sebuah Object3D agar nol kebocoran GPU. */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const withGeo = obj as unknown as { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (withGeo.geometry) {
      withGeo.geometry.dispose();
    }
    if (withGeo.material) {
      if (Array.isArray(withGeo.material)) {
        for (const m of withGeo.material) disposeMaterial(m);
      } else {
        disposeMaterial(withGeo.material);
      }
    }
  });
}

function makeMaterial(
  kind: Model3DElementData['material'],
  colorHex: string,
  emissiveHex?: string,
): THREE.Material {
  const color = new THREE.Color(colorHex);
  switch (kind) {
    case 'toon':
      return new THREE.MeshToonMaterial({ color });
    case 'matte':
      return new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0.02 });
    case 'glossy':
      return new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.35 });
    case 'wireframe':
      return new THREE.MeshBasicMaterial({ color, wireframe: true });
    case 'emissive':
      return new THREE.MeshStandardMaterial({
        color,
        emissive: new THREE.Color(emissiveHex ?? colorHex),
        emissiveIntensity: 0.9,
        roughness: 0.4,
      });
    case 'soft-pbr':
    default:
      return new THREE.MeshStandardMaterial({ color, roughness: 0.52, metalness: 0.12 });
  }
}

function addLights(scene: THREE.Scene, preset: Stage3DData['lights']): void {
  if (preset === 'flat') {
    scene.add(new THREE.AmbientLight('#ffffff', 1.45));
    const key = new THREE.DirectionalLight('#ffffff', 0.45);
    key.position.set(4, 8, 6);
    scene.add(key);
    return;
  }
  if (preset === 'sunset') {
    scene.add(new THREE.HemisphereLight('#ffb88c', '#2c1e38', 0.85));
    const key = new THREE.DirectionalLight('#ff7e47', 1.85);
    key.position.set(-7, 5, 5);
    const rim = new THREE.DirectionalLight('#ffd166', 0.75);
    rim.position.set(6, 4, -6);
    scene.add(key, rim);
    return;
  }
  if (preset === 'night') {
    scene.add(new THREE.HemisphereLight('#4f7cac', '#09101c', 0.65));
    const moon = new THREE.DirectionalLight('#9ec5ff', 1.25);
    moon.position.set(5, 9, -4);
    const fill = new THREE.PointLight('#5bc0be', 1.2, 24);
    fill.position.set(-3, 2, 4);
    scene.add(moon, fill);
    return;
  }
  if (preset === 'dramatic') {
    scene.add(new THREE.AmbientLight('#1f2438', 0.35));
    const spot = new THREE.DirectionalLight('#fff2dc', 2.4);
    spot.position.set(6, 10, 5);
    const rim = new THREE.DirectionalLight('#4ecdc4', 0.95);
    rim.position.set(-6, 3, -5);
    scene.add(spot, rim);
    return;
  }
  // studio-soft
  scene.add(new THREE.HemisphereLight('#ffffff', '#334155', 0.95));
  const key = new THREE.DirectionalLight('#fffbf2', 1.35);
  key.position.set(5, 9, 7);
  const fill = new THREE.DirectionalLight('#cbd5e1', 0.6);
  fill.position.set(-6, 4, 4);
  scene.add(key, fill);
}

function addEnvironment(scene: THREE.Scene, env: Stage3DData['environment'], surfaceColor: string, outlineColor: string): void {
  if (!env || env === 'none') return;
  if (env === 'grid') {
    const grid = new THREE.GridHelper(18, 18, outlineColor, surfaceColor);
    grid.position.y = -0.01;
    scene.add(grid);
    return;
  }
  if (env === 'floor' || env === 'sky') {
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 24),
      new THREE.MeshStandardMaterial({ color: surfaceColor, roughness: 0.9, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    scene.add(floor);
  }
}

function buildPrimitiveMesh(
  primitive: NonNullable<Model3DElementData['primitive']>,
  materialKind: Model3DElementData['material'],
  primaryColor: string,
  accentColor: string,
): THREE.Object3D {
  const mat = makeMaterial(materialKind, primaryColor, accentColor);
  switch (primitive) {
    case 'sphere':
      return new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 18), mat);
    case 'cylinder':
      return new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.5, 20), mat);
    case 'cone':
      return new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.6, 18), mat);
    case 'torus':
      return new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.25, 14, 28), mat);
    case 'plane':
      return new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), mat);
    case 'text3d': {
      // Lencana 3D berlapis deterministik tanpa perlu berkas font eksternal.
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.72, 0.28), makeMaterial(materialKind, accentColor, primaryColor));
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.42, 0.34), mat);
      g.add(base, bar);
      return g;
    }
    case 'cube':
    default:
      return new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), mat);
  }
}

function buildLibraryMesh(
  libraryId: string,
  materialKind: Model3DElementData['material'],
  primaryColor: string,
  accentColor: string,
  secondaryColor: string,
): THREE.Object3D {
  const group = new THREE.Group();
  if (libraryId.includes('tree') || libraryId.includes('pine')) {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.9, 6), makeMaterial('matte', accentColor));
    trunk.position.y = 0.45;
    const crown1 = new THREE.Mesh(new THREE.ConeGeometry(0.85, 1.2, 6), makeMaterial(materialKind, primaryColor));
    crown1.position.y = 1.25;
    const crown2 = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.95, 6), makeMaterial(materialKind, secondaryColor));
    crown2.position.y = 1.9;
    group.add(trunk, crown1, crown2);
    return group;
  }
  if (libraryId.includes('mountain') || libraryId.includes('peak')) {
    const base = new THREE.Mesh(new THREE.ConeGeometry(1.3, 1.9, 5), makeMaterial(materialKind, primaryColor));
    base.position.y = 0.95;
    const snow = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.65, 5), makeMaterial('matte', '#f8fafc'));
    snow.position.y = 1.58;
    group.add(base, snow);
    return group;
  }
  if (libraryId.includes('server') || libraryId.includes('cube') || libraryId.includes('block')) {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.6, 0.95), makeMaterial(materialKind, primaryColor));
    chassis.position.y = 0.8;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.14, 1.0), makeMaterial('emissive', accentColor, accentColor));
    led.position.y = 1.25;
    const topCap = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.14, 1.0), makeMaterial('matte', secondaryColor));
    topCap.position.y = 1.62;
    group.add(chassis, led, topCap);
    return group;
  }
  if (libraryId.includes('rocket')) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 1.5, 8), makeMaterial(materialKind, primaryColor));
    body.position.y = 0.85;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.7, 8), makeMaterial(materialKind, accentColor));
    nose.position.y = 1.95;
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.55, 6), makeMaterial('emissive', secondaryColor, secondaryColor));
    flame.rotation.x = Math.PI;
    flame.position.y = -0.1;
    group.add(body, nose, flame);
    return group;
  }
  if (libraryId.includes('island')) {
    const rock = new THREE.Mesh(new THREE.ConeGeometry(1.4, 1.1, 7), makeMaterial(materialKind, accentColor));
    rock.rotation.x = Math.PI;
    rock.position.y = 0.15;
    const turf = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.35, 0.25, 7), makeMaterial(materialKind, primaryColor));
    turf.position.y = 0.82;
    group.add(rock, turf);
    return group;
  }
  // Rakitan default elegan (kubus bertumpuk + cincin) untuk id pustaka umum.
  const main = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), makeMaterial(materialKind, primaryColor));
  main.position.y = 0.6;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.12, 10, 20), makeMaterial(materialKind, accentColor));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.6;
  group.add(main, ring);
  return group;
}

/**
 * Membangun adegan Three.js dari Stage3D + daftar elemen `model3d`.
 */
export function buildStage3DScene(
  stage3d: Stage3DData,
  models: readonly Model3DElementData[],
  resolveColor: (c: string) => string,
): BuiltStage3D {
  const scene = new THREE.Scene();
  const primary = resolveColor('$primary');
  const accent = resolveColor('$accent');
  const accent2 = resolveColor('$accent2');
  const surface = resolveColor('$surface');
  const outline = resolveColor('$outline');

  if (stage3d.fog) {
    scene.fog = new THREE.Fog(resolveColor(stage3d.fog.color), stage3d.fog.near, stage3d.fog.far);
  }
  addLights(scene, stage3d.lights);
  addEnvironment(scene, stage3d.environment, surface, outline);

  const nodes = new Map<string, THREE.Object3D>();
  const disposables = new Set<THREE.Object3D>();

  for (let i = 0; i < models.length; i++) {
    const el = models[i]!;
    const holder = new THREE.Group();
    holder.name = el.id;

    let mesh: THREE.Object3D;
    if (el.primitive) {
      mesh = buildPrimitiveMesh(el.primitive, el.material, i % 2 === 0 ? primary : accent, accent2);
    } else if (el.libraryId) {
      mesh = buildLibraryMesh(el.libraryId, el.material, primary, accent, accent2);
    } else {
      // Placeholder untuk model glTF yang dimuat asinkron oleh Stage3DView.
      mesh = new THREE.Group();
    }

    holder.add(mesh);
    scene.add(holder);
    nodes.set(el.id, holder);
    disposables.add(holder);
  }

  return { scene, nodes, disposables };
}

/**
 * Memperbarui transformasi seluruh objek 3D pada `frame` tertentu secara deterministik.
 */
export function updateStage3DNodes(
  built: BuiltStage3D,
  models: readonly Model3DElementData[],
  frame: number,
  sceneDuration: number,
  fps: number,
  seed: number,
): void {
  for (const el of models) {
    const node = built.nodes.get(el.id);
    if (!node) continue;
    const s = elementState(el, { frame, sceneDuration, fps, seed });
    const [bx, by, bz] = el.position3d ?? [0, 0, 0];
    const [rx, ry, rz] = el.rotation3d ?? [0, 0, 0];
    const [sx, sy, sz] = el.scale3d ?? [1, 1, 1];
    const deg = Math.PI / 180;
    const visScale = s.opacity <= 0.005 ? 0 : s.scale;
    node.visible = s.opacity > 0.005;
    node.position.set(bx, by, bz);
    node.rotation.set(rx * deg, ry * deg + (s.rotation * deg), rz * deg);
    node.scale.set(sx * visScale, sy * visScale, sz * visScale);
  }
}

/** Hash FNV-1a deterministik dari array angka (kamera + transform) untuk menguji konsistensi frame. */
export function computeStage3DFingerprint(
  stage3d: Stage3DData,
  models: readonly Model3DElementData[],
  frame: number,
  sceneDuration: number,
  fps: number,
  seed: number,
): string {
  const pose = computeStage3DCamera(stage3d, frame, sceneDuration);
  const cam = buildThreeCamera(pose, 16 / 9);
  const values: number[] = [...cam.matrixWorld.elements];
  for (const el of models) {
    const s = elementState(el, { frame, sceneDuration, fps, seed });
    const [px, py, pz] = el.position3d ?? [0, 0, 0];
    const [rx, ry, rz] = el.rotation3d ?? [0, 0, 0];
    const [sx, sy, sz] = el.scale3d ?? [1, 1, 1];
    values.push(px, py, pz, rx, ry, rz, sx, sy, sz, s.opacity, s.scale, s.rotation);
  }
  let hash = 2166136261;
  for (const n of values) {
    const q = Math.round(n * 10000);
    hash ^= q;
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
