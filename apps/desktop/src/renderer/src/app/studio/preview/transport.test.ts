import { describe, expect, it } from 'vitest';
import { stageWidth, transportAction } from './transport';

const key = (k: string, mods: Partial<{ shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }> = {}) => ({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

describe('transportAction (docs/06 §5)', () => {
  it.each([
    [key(' '), { type: 'toggle' }],
    [key('ArrowRight'), { type: 'seekBy', frames: 1 }],
    [key('ArrowLeft'), { type: 'seekBy', frames: -1 }],
    [key('ArrowRight', { shiftKey: true }), { type: 'seekBy', frames: 30 }],
    [key('ArrowLeft', { shiftKey: true }), { type: 'seekBy', frames: -30 }],
    [key('ArrowRight', { altKey: true }), { type: 'scene', delta: 1 }],
    [key('ArrowLeft', { altKey: true }), { type: 'scene', delta: -1 }],
    [key('Home'), { type: 'start' }],
    [key('End'), { type: 'end' }],
    [key('l'), { type: 'loopScene' }],
    [key('L', { shiftKey: true }), { type: 'loopScene' }],
  ])('%j → %j', (e, expected) => {
    expect(transportAction(e, 30)).toEqual(expected);
  });

  it('1 detik mengikuti fps proyek', () => {
    expect(transportAction(key('ArrowRight', { shiftKey: true }), 24)).toEqual({ type: 'seekBy', frames: 24 });
    expect(transportAction(key('ArrowLeft', { shiftKey: true }), 60)).toEqual({ type: 'seekBy', frames: -60 });
  });

  it('kombinasi dengan ⌘/Ctrl dan tombol lain tidak diambil (undo, salin, dll. tetap milik aplikasi/OS)', () => {
    expect(transportAction(key('ArrowRight', { metaKey: true }), 30)).toBeUndefined();
    expect(transportAction(key('l', { ctrlKey: true }), 30)).toBeUndefined();
    expect(transportAction(key('a'), 30)).toBeUndefined();
    expect(transportAction(key(' ', { altKey: true }), 30)).toBeUndefined();
    expect(transportAction(key('Enter'), 30)).toBeUndefined();
  });
});

describe('stageWidth', () => {
  const portrait = { width: 1080, height: 1920 };
  it('fit: dibatasi tinggi untuk potret, dibatasi lebar untuk lanskap', () => {
    expect(stageWidth('fit', portrait, { width: 800, height: 600 })).toBe(337); // 600 × 9/16
    expect(stageWidth('fit', { width: 1920, height: 1080 }, { width: 800, height: 600 })).toBe(800);
  });
  it('50/100/200 = skala dari ukuran asli proyek', () => {
    expect(stageWidth('50', portrait, { width: 1, height: 1 })).toBe(540);
    expect(stageWidth('100', portrait, { width: 1, height: 1 })).toBe(1080);
    expect(stageWidth('200', portrait, { width: 1, height: 1 })).toBe(2160);
  });
  it('area nol tidak menghasilkan lebar 0', () => {
    expect(stageWidth('fit', portrait, { width: 0, height: 0 })).toBe(1);
  });
});
