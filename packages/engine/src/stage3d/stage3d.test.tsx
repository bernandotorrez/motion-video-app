import { createEmptyProject, type SceneData } from '@gerak/scene-spec';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Composition } from '../scene/Composition';
import { buildStage3DScene, collectModel3DElements, computeStage3DFingerprint, disposeObject3D, updateStage3DNodes } from './scene3d';
import { computeStage3DCamera } from './camera3d';

function make3dScene(move: 'orbit' | 'dolly-in' | 'pan' | 'none' = 'orbit'): SceneData {
  return {
    id: 's3d',
    storyboardId: 'sb3d',
    recipe: 'object-spotlight',
    durationLocked: false,
    name: 'Adegan 3D',
    durationInFrames: 120,
    background: { kind: 'solid', color: '$bg' },
    ambient: [],
    transitionIn: { type: 'crossfade', duration: 15 },
    stage3d: {
      camera: { type: 'perspective', fov: 45, position: [4, 3, 6], lookAt: [0, 0.5, 0], move, moveAmount: 1.5 },
      lights: 'studio-soft',
      environment: 'grid',
    },
    elements: [
      {
        id: 'm1',
        type: 'model3d',
        name: 'Server',
        from: 0,
        primitive: 'cube',
        material: 'toon',
        transform: { x: 0, y: 0 },
        position3d: [-1, 0, 0],
        rotation3d: [0, 20, 0],
        enter: { preset: 'pop', duration: 18, easing: 'easeOutBack' },
      },
      {
        id: 'm2',
        type: 'model3d',
        name: 'Pohon',
        from: 10,
        libraryId: 'lowpoly/pine-tree',
        material: 'soft-pbr',
        transform: { x: 0, y: 0 },
        position3d: [1.5, 0, -0.5],
      },
      {
        id: 'm3',
        type: 'model3d',
        name: 'Judul 3D',
        from: 0,
        primitive: 'text3d',
        material: 'emissive',
        transform: { x: 0, y: 0 },
        position3d: [0, 2, 0],
      },
    ],
  };
}

const resolveColor = (c: string) =>
  ({ $bg: '#0f172a', $primary: '#3b82f6', $accent: '#f59e0b', $accent2: '#10b981', $surface: '#1e293b', $outline: '#09101c', $ink: '#f8fafc' }[c] ?? c);

describe('Stage3D & Model3D (T-074)', () => {
  it('kamera deterministik (orbit, dolly-in, pan): frame sama identik, frame beda berubah halus', () => {
    for (const move of ['orbit', 'dolly-in', 'pan'] as const) {
      const stage3d = make3dScene(move).stage3d!;
      const p0 = computeStage3DCamera(stage3d, 30, 120);
      const p0b = computeStage3DCamera(stage3d, 30, 120);
      const pEnd = computeStage3DCamera(stage3d, 100, 120);
      expect(p0).toEqual(p0b);
      expect(p0.position).not.toEqual(pEnd.position);
    }
  });

  it('AC: frame yang sama menghasilkan fingerprint/hash identik', () => {
    const scene = make3dScene('orbit');
    const models = collectModel3DElements(scene.elements);
    const h1 = computeStage3DFingerprint(scene.stage3d!, models, 42, scene.durationInFrames, 30, 1);
    const h2 = computeStage3DFingerprint(scene.stage3d!, models, 42, scene.durationInFrames, 30, 1);
    const hDiff = computeStage3DFingerprint(scene.stage3d!, models, 84, scene.durationInFrames, 30, 1);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(hDiff);
  });

  it('mendukung seluruh primitive, libraryId lowpoly/isometric, preset cahaya & material tanpa error', () => {
    const primitives = ['cube', 'sphere', 'cylinder', 'cone', 'torus', 'plane', 'text3d'] as const;
    const materials = ['toon', 'soft-pbr', 'matte', 'glossy', 'wireframe', 'emissive'] as const;
    const lights = ['studio-soft', 'sunset', 'night', 'flat', 'dramatic'] as const;

    for (let i = 0; i < primitives.length; i++) {
      const scene = make3dScene('orbit');
      scene.stage3d!.lights = lights[i % lights.length]!;
      scene.elements.push({
        id: `p-${i}`,
        type: 'model3d',
        name: `Prim ${i}`,
        from: 0,
        primitive: primitives[i]!,
        material: materials[i % materials.length]!,
        transform: { x: 0, y: 0 },
      });
      const built = buildStage3DScene(scene.stage3d!, collectModel3DElements(scene.elements), resolveColor);
      updateStage3DNodes(built, collectModel3DElements(scene.elements), 25, 120, 30, 7);
      expect(built.nodes.size).toBe(4);
      disposeObject3D(built.scene);
    }

    // Uji model prosedural baru (cloud, cutaway-house, cutaway-engine, server-rack, rocket)
    for (const libraryId of ['iso/cloud-node', 'iso/cutaway-house', 'iso/cutaway-engine', 'iso/server-rack', 'lowpoly/rocket']) {
      const scene = make3dScene('orbit');
      scene.elements = [{ id: 'custom', type: 'model3d', name: libraryId, from: 0, libraryId, material: 'soft-pbr', transform: { x: 0, y: 0 } }];
      const built = buildStage3DScene(scene.stage3d!, collectModel3DElements(scene.elements), resolveColor);
      updateStage3DNodes(built, collectModel3DElements(scene.elements), 30, 120, 30, 1);
      expect(built.nodes.get('custom')?.children.length).toBeGreaterThanOrEqual(2); // mesh + contact shadow disc
      if (libraryId === 'iso/cutaway-engine') {
        let rotorRot = 0;
        built.nodes.get('custom')?.traverse((o) => {
          if (o.userData.spinAxis === 'x') rotorRot = o.rotation.x;
        });
        expect(rotorRot).toBeGreaterThan(0); // bilah kipas turbofan berputar deterministik
      }
      disposeObject3D(built.scene);
    }
  });

  it('AC: tidak ada kebocoran memori setelah 50x buat & buang adegan 3D (seluruh geometry & material di-dispose)', () => {
    let liveGeometries = 0;
    let liveMaterials = 0;
    const protoGeoDispose = THREE.BufferGeometry.prototype.dispose;
    const protoMatDispose = THREE.Material.prototype.dispose;
    const geoSpy = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose').mockImplementation(function (this: THREE.BufferGeometry) {
      liveGeometries--;
      return protoGeoDispose.call(this);
    });
    const matSpy = vi.spyOn(THREE.Material.prototype, 'dispose').mockImplementation(function (this: THREE.Material) {
      liveMaterials--;
      return protoMatDispose.call(this);
    });

    try {
      const scene = make3dScene('dolly-in');
      const models = collectModel3DElements(scene.elements);
      for (let i = 0; i < 50; i++) {
        const built = buildStage3DScene(scene.stage3d!, models, resolveColor);
        built.scene.traverse((o) => {
          const anyObj = o as unknown as { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
          if (anyObj.geometry) liveGeometries++;
          if (anyObj.material) {
            liveMaterials += Array.isArray(anyObj.material) ? anyObj.material.length : 1;
          }
        });
        updateStage3DNodes(built, models, i * 2, scene.durationInFrames, 30, 1);
        disposeObject3D(built.scene);
      }
      expect(liveGeometries).toBe(0);
      expect(liveMaterials).toBe(0);
    } finally {
      geoSpy.mockRestore();
      matSpy.mockRestore();
    }
  });

  it('Composition merender adegan 3D tanpa peringatan belum didukung', () => {
    const doc = createEmptyProject({ title: 'Demo 3D', aspect: '16:9', themeId: 'isometric-3d' });
    doc.scenes = [make3dScene('orbit')];
    const warnings: string[] = [];
    const html = renderToStaticMarkup(
      <Composition
        doc={doc}
        frame={40}
        theme={{
          colors: { bg: '#0f172a', primary: '#3b82f6', accent: '#f59e0b', accent2: '#10b981', surface: '#1e293b', outline: '#09101c', ink: '#f8fafc' },
          fonts: { display: 'sans-serif', body: 'sans-serif' },
        }}
        reportWarning={(w) => warnings.push(w)}
      />,
    );
    expect(html).toContain('data-gk-stage3d="s3d"');
    expect(warnings).toEqual([]);
  });
});
