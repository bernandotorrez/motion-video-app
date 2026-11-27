import { describe, expect, it } from 'vitest';
import { produce } from 'immer';
import { ProjectDocument, createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { locate } from '../canvas/elementOps';
import {
  MAX_AMBIENT_PER_SCENE, RANGES, addSceneAmbient, inRange, isEasing, removeSceneAmbient, setAnimation, setCaptionPosition, setCaptionsEnabled,
  setDurationLocked, setElementTiming, setProjectTitle, setSceneAmbientIntensity, setSceneBackgroundColor, setSceneLook, setSceneName, setSceneRecipe,
  setSceneTransition, setShapeStyle, setStoryboardNarration, setTextStyle, setThemeId, setTransformValue, setCodeProp, setCodeSource } from './inspectorOps';

const base = { from: 0, transform: { x: 0, y: 0 } };
function doc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'K', narration: 'Narasi', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' }];
  d.scenes = [
    {
      id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 90, durationLocked: false,
      background: { kind: 'solid', color: '$bg' }, ambient: [],
      elements: [
        { ...base, id: 't', name: 'Judul', type: 'text', text: 'Halo', style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' } },
        { ...base, id: 'sh', name: 'Kotak', type: 'shape', shape: 'rect', fill: '#FF0000' },
        { ...base, id: 'k', name: 'Kunci', type: 'text', text: 'x', locked: true, style: { font: '$display', size: 80, weight: 700, color: '$text', align: 'center' } },
      ] as SceneElementData[],
    },
  ];
  return d;
}
const run = (fn: (d: ProjectDocumentData) => unknown) => produce(doc(), (d) => void fn(d));
const el = (d: ProjectDocumentData, id: string) => locate(d, 's1', id)!.element;
const valid = (d: ProjectDocumentData) => ProjectDocument.safeParse(d).error?.issues ?? [];

describe('rentang nilai', () => {
  it('inRange menolak NaN, Infinity, dan di luar rentang', () => {
    expect(inRange('opacity', 0.5)).toBe(true);
    expect(inRange('opacity', 1.01)).toBe(false);
    expect(inRange('opacity', Number.NaN)).toBe(false);
    expect(inRange('scale', Infinity)).toBe(false);
    expect(RANGES.rotation).toEqual([-3600, 3600]);
  });
});

describe('transform & waktu', () => {
  it('menetapkan nilai mutlak yang valid; menolak yang di luar rentang tanpa mengubah dokumen', () => {
    const next = run((d) => {
      expect(setTransformValue(d, 's1', 't', 'x', 120)).toBe(true);
      expect(setTransformValue(d, 's1', 't', 'opacity', 0.4)).toBe(true);
      expect(setTransformValue(d, 's1', 't', 'rotation', 45)).toBe(true);
      expect(setTransformValue(d, 's1', 't', 'opacity', 2)).toBe(false);
      expect(setTransformValue(d, 's1', 't', 'scale', 0)).toBe(false);
      expect(setTransformValue(d, 's1', 't', 'x', Number.NaN)).toBe(false);
    });
    expect(el(next, 't').transform).toMatchObject({ x: 120, opacity: 0.4, rotation: 45 });
    expect(valid(next)).toEqual([]);
  });
  it('terkunci / nilai sama → false', () => {
    const d = doc();
    expect(setTransformValue(d, 's1', 'k', 'x', 5)).toBe(false);
    expect(setTransformValue(d, 's1', 't', 'x', 0)).toBe(false);
  });
  it('timing: bilangan bulat dalam rentang', () => {
    const next = run((d) => {
      expect(setElementTiming(d, 's1', 't', 'from', 12)).toBe(true);
      expect(setElementTiming(d, 's1', 't', 'duration', 40)).toBe(true);
      expect(setElementTiming(d, 's1', 't', 'duration', 0)).toBe(false);
      expect(setElementTiming(d, 's1', 't', 'from', 1.5)).toBe(false);
    });
    expect(el(next, 't')).toMatchObject({ from: 12, duration: 40 });
    expect(valid(next)).toEqual([]);
  });
});

describe('gaya', () => {
  it('teks: ukuran, bobot, rata, warna; nilai invalid menolak seluruh patch', () => {
    const next = run((d) => {
      expect(setTextStyle(d, 's1', 't', { size: 120, weight: 900, align: 'left', color: '#112233' })).toBe(true);
      expect(setTextStyle(d, 's1', 't', { size: 5000 })).toBe(false);
      expect(setTextStyle(d, 's1', 't', { weight: 1000 })).toBe(false);
      expect(setTextStyle(d, 's1', 'sh', { size: 10 })).toBe(false);
      expect(setTextStyle(d, 's1', 'k', { size: 10 })).toBe(false);
    });
    expect((el(next, 't') as { style: object }).style).toMatchObject({ size: 120, weight: 900, align: 'left', color: '#112233' });
    expect(valid(next)).toEqual([]);
  });
  it('bentuk: isi, garis, tebal garis', () => {
    const next = run((d) => {
      expect(setShapeStyle(d, 's1', 'sh', { fill: '#00FF00', stroke: '$ink', strokeWidth: 4 })).toBe(true);
      expect(setShapeStyle(d, 's1', 'sh', { strokeWidth: 101 })).toBe(false);
      expect(setShapeStyle(d, 's1', 't', { fill: '#000000' })).toBe(false);
    });
    expect(el(next, 'sh')).toMatchObject({ fill: '#00FF00', stroke: '$ink', strokeWidth: 4 });
    expect(valid(next)).toEqual([]);
  });
});

describe('animasi masuk/keluar', () => {
  it('membuat animasi dengan bawaan, mengubah durasi dan easing, menghapus dengan "none"', () => {
    const next = run((d) => {
      expect(setAnimation(d, 's1', 't', 'enter', { preset: 'pop' })).toBe(true);
      expect(setAnimation(d, 's1', 't', 'enter', { duration: 30, easing: 'easeOutBack' })).toBe(true);
      expect(setAnimation(d, 's1', 't', 'exit', { preset: 'fade' })).toBe(true);
      expect(setAnimation(d, 's1', 't', 'exit', { preset: 'none' })).toBe(true);
    });
    expect(el(next, 't').enter).toEqual({ preset: 'pop', duration: 30, easing: 'easeOutBack' });
    expect(el(next, 't').exit).toBeUndefined();
    expect(valid(next)).toEqual([]);
  });
  it('menolak preset penekanan, durasi tak valid, easing salah; durasi tanpa animasi tak bermakna', () => {
    const d = doc();
    expect(setAnimation(d, 's1', 't', 'enter', { preset: 'pulse' })).toBe(false);
    expect(setAnimation(d, 's1', 't', 'enter', { duration: 30 })).toBe(false);
    setAnimation(d, 's1', 't', 'enter', { preset: 'fade' });
    expect(setAnimation(d, 's1', 't', 'enter', { duration: 0 })).toBe(false);
    expect(setAnimation(d, 's1', 't', 'enter', { duration: 9999 })).toBe(false);
    expect(setAnimation(d, 's1', 't', 'enter', { easing: 'ngawur' })).toBe(false);
    expect(setAnimation(d, 's1', 't', 'enter', { preset: 'fade' })).toBe(false);
    expect(setAnimation(d, 's1', 't', 'exit', { preset: 'none' })).toBe(false);
  });
  it('isEasing: nama bawaan dan cubic-bezier dengan x di 0..1', () => {
    expect(isEasing('linear')).toBe(true);
    expect(isEasing('cubic-bezier(0.2, 0, 0, 1)')).toBe(true);
    expect(isEasing('cubic-bezier(1.5, 0, 0, 1)')).toBe(false);
    expect(isEasing('bounce')).toBe(false);
  });
});

describe('adegan', () => {
  it('nama, latar solid, kunci durasi, narasi storyboard', () => {
    const next = run((d) => {
      expect(setSceneName(d, 's1', '  Pembuka  ')).toBe(true);
      expect(setSceneName(d, 's1', '   ')).toBe(false);
      expect(setSceneName(d, 's1', 'x'.repeat(81))).toBe(false);
      expect(setSceneBackgroundColor(d, 's1', '#102030')).toBe(true);
      expect(setSceneBackgroundColor(d, 's1', 'merah')).toBe(false);
      expect(setDurationLocked(d, 's1', true)).toBe(true);
      expect(setStoryboardNarration(d, 'sb1', 'Narasi baru')).toBe(true);
      expect(setStoryboardNarration(d, 'sb1', 'x'.repeat(3001))).toBe(false);
    });
    expect(next.scenes[0]).toMatchObject({ name: 'Pembuka', durationLocked: true, background: { kind: 'solid', color: '#102030' } });
    expect(next.storyboard[0]!.narration).toBe('Narasi baru');
    expect(valid(next)).toEqual([]);
  });
  it('transisi masuk: tipe berarah mendapat arah, cut berdurasi 0, match-cut ditolak, durasi dibatasi', () => {
    const next = run((d) => {
      expect(setSceneTransition(d, 's1', { type: 'slide' })).toBe(true);
      expect(d.scenes[0]!.transitionIn).toEqual({ type: 'slide', duration: 15, direction: 'left' });
      expect(setSceneTransition(d, 's1', { direction: 'up', duration: 24 })).toBe(true);
      expect(setSceneTransition(d, 's1', { type: 'crossfade' })).toBe(true);
      expect(setSceneTransition(d, 's1', { type: 'match-cut' })).toBe(false);
      expect(setSceneTransition(d, 's1', { duration: 500 })).toBe(false);
      expect(setSceneTransition(d, 's1', { type: 'cut' })).toBe(true);
    });
    expect(next.scenes[0]!.transitionIn).toEqual({ type: 'cut', duration: 0 });
    expect(valid(next)).toEqual([]);
  });
  it('tanpa transisi, mengubah durasi saja tak membuat apa-apa', () => {
    expect(setSceneTransition(doc(), 's1', { duration: 10 })).toBe(false);
  });
});

describe('proyek', () => {
  it('judul, tema, takarir', () => {
    const next = run((d) => {
      expect(setProjectTitle(d, ' Baru ')).toBe(true);
      expect(setProjectTitle(d, '')).toBe(false);
      expect(setThemeId(d, 'retro-neon')).toBe(true);
      expect(setThemeId(d, 'tidak-ada')).toBe(false);
      expect(setCaptionsEnabled(d, false)).toBe(true);
      expect(setCaptionPosition(d, 'top')).toBe(true);
    });
    expect(next.meta.title).toBe('Baru');
    expect(next.settings.themeId).toBe('retro-neon');
    expect(next.captions).toMatchObject({ enabled: false, style: { position: 'top' } });
    expect(valid(next)).toEqual([]);
  });
});

describe('look, ambient, dan recipe (T-156)', () => {
  it('recipe adegan valid diterima dan invalid ditolak', () => {
    const next = run((d) => {
      expect(setSceneRecipe(d, 's1', 'big-number')).toBe(true);
      expect(setSceneRecipe(d, 's1', 'big-number')).toBe(false);
      expect(setSceneRecipe(d, 's1', 'bukan-recipe')).toBe(false);
    });
    expect(next.scenes[0]!.recipe).toBe('big-number');
    expect(valid(next)).toEqual([]);
  });

  it('look adegan: grain, vignette, bloom, tekstur valid terhadap skema dan menolak nilai di luar rentang', () => {
    const next = run((d) => {
      expect(setSceneLook(d, 's1', { grainAmount: 0.4, vignetteStrength: 0.6, bloomIntensity: 1.5, textureKind: 'paper', textureOpacity: 0.3 })).toBe(true);
      expect(setSceneLook(d, 's1', { grainAmount: 1.5 })).toBe(false);
      expect(setSceneLook(d, 's1', { bloomIntensity: 3.5 })).toBe(false);
    });
    expect(next.scenes[0]!.look).toEqual({
      grain: { amount: 0.4, size: 1.2, animated: true },
      vignette: { strength: 0.6, softness: 0.6 },
      bloom: { threshold: 0.75, intensity: 1.5 },
      texture: { kind: 'paper', opacity: 0.3 },
    });
    expect(valid(next)).toEqual([]);
  });

  it('ambient: tambah, atur intensitas, hapus, dan hormati batas maksimal 12', () => {
    const next = run((d) => {
      expect(addSceneAmbient(d, 's1', 'particles-stars')).toBe(true);
      expect(addSceneAmbient(d, 's1', 'bukan-preset')).toBe(false);
      expect(setSceneAmbientIntensity(d, 's1', 0, 0.8)).toBe(true);
      expect(setSceneAmbientIntensity(d, 's1', 0, 2)).toBe(false);
      expect(addSceneAmbient(d, 's1', 'waves-layered')).toBe(true);
      expect(removeSceneAmbient(d, 's1', 0)).toBe(true);
      expect(removeSceneAmbient(d, 's1', 99)).toBe(false);
    });
    expect(next.scenes[0]!.ambient).toEqual([{ preset: 'waves-layered', intensity: 0.5 }]);
    expect(valid(next)).toEqual([]);

    const full = run((d) => {
      for (let i = 0; i < MAX_AMBIENT_PER_SCENE; i += 1) expect(addSceneAmbient(d, 's1', 'particles-dust')).toBe(true);
      expect(addSceneAmbient(d, 's1', 'particles-dust')).toBe(false);
    });
    expect(full.scenes[0]!.ambient).toHaveLength(MAX_AMBIENT_PER_SCENE);
    expect(valid(full)).toEqual([]);
  });
});

describe('elemen code', () => {
  const docWithCode = () => {
    const d = createEmptyProject({ title: 't', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
    d.scenes = [{ id: 's1', storyboardId: 'sb1', name: 'A', recipe: 'object-spotlight', durationInFrames: 60, durationLocked: false, background: { kind: 'solid', color: '#000000' }, ambient: [],
      elements: [{ id: 'kode', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', props: [{ name: 'amp', value: 3 }, { name: 'on', value: true }], transform: { x: 0, y: 0, width: 10, height: 10 } }] as never }];
    return d;
  };
  const code = (d: ProjectDocumentData) => d.scenes[0]!.elements[0] as unknown as { props: { name: string; value: unknown }[]; source: string };

  it('setCodeProp mengubah nilai props bertipe sama; tipe beda atau nama tak dikenal ditolak', () => {
    const d = docWithCode();
    expect(setCodeProp(d, 's1', 'kode', 'amp', 7)).toBe(true);
    expect(code(d).props[0]!.value).toBe(7);
    expect(setCodeProp(d, 's1', 'kode', 'amp', 'tujuh')).toBe(false);
    expect(setCodeProp(d, 's1', 'kode', 'tidakada', 1)).toBe(false);
    expect(setCodeProp(d, 's1', 'kode', 'on', false)).toBe(true);
  });

  it('setCodeSource hanya menerima kode yang lolos cek sintaks dan batas panjang', () => {
    const d = docWithCode();
    expect(setCodeSource(d, 's1', 'kode', 'return "<g/>";')).toBe(true);
    expect(code(d).source).toBe('return "<g/>";');
    expect(setCodeSource(d, 's1', 'kode', 'return <g')).toBe(false);
    expect(setCodeSource(d, 's1', 'kode', 'x'.repeat(8001))).toBe(false);
  });
});

