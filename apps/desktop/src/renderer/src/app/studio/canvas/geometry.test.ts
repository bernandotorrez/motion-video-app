import { describe, expect, it } from 'vitest';
import { angleDelta, center, elementKeyAction, pickElement, pxToUnits, scaleFactor } from './geometry';

const key = (k: string, mods: Partial<{ shiftKey: boolean; altKey: boolean; ctrlKey: boolean; metaKey: boolean }> = {}) => ({ key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, ...mods });

describe('pickElement', () => {
  const cands = [
    { id: 'belakang', box: { left: 0, top: 0, width: 100, height: 100 } },
    { id: 'depan', box: { left: 50, top: 50, width: 100, height: 100 } },
  ];
  it('mengambil yang paling depan; di luar semua → undefined', () => {
    expect(pickElement(cands, 75, 75)).toBe('depan');
    expect(pickElement(cands, 10, 10)).toBe('belakang');
    expect(pickElement(cands, 500, 500)).toBeUndefined();
    expect(pickElement([], 1, 1)).toBeUndefined();
  });
  it('tepi dihitung masuk', () => {
    expect(pickElement(cands, 150, 150)).toBe('depan');
  });
});

describe('matematika seret', () => {
  it('pxToUnits', () => {
    expect(pxToUnits(50, 0.5)).toBe(100);
    expect(pxToUnits(50, 0)).toBe(0);
  });
  it('scaleFactor: menjauh memperbesar, mendekat memperkecil, pusat berimpit = 1', () => {
    const c = { x: 0, y: 0 };
    expect(scaleFactor(c, { x: 10, y: 0 }, { x: 20, y: 0 })).toBe(2);
    expect(scaleFactor(c, { x: 10, y: 0 }, { x: 5, y: 0 })).toBe(0.5);
    expect(scaleFactor(c, { x: 0, y: 0 }, { x: 5, y: 0 })).toBe(1);
  });
  it('angleDelta: searah jarum jam positif, dinormalkan', () => {
    const c = { x: 0, y: 0 };
    expect(angleDelta(c, { x: 10, y: 0 }, { x: 0, y: 10 })).toBeCloseTo(90);
    expect(angleDelta(c, { x: 10, y: 0 }, { x: 0, y: -10 })).toBeCloseTo(-90);
    expect(angleDelta(c, { x: -10, y: 1 }, { x: -10, y: -1 })).toBeCloseTo(11.42, 1);
  });
  it('center', () => {
    expect(center({ left: 10, top: 20, width: 30, height: 40 })).toEqual({ x: 25, y: 40 });
  });
});

describe('elementKeyAction', () => {
  it.each([
    [key('ArrowRight'), { type: 'move', dx: 1, dy: 0 }],
    [key('ArrowLeft', { shiftKey: true }), { type: 'move', dx: -10, dy: 0 }],
    [key('ArrowUp'), { type: 'move', dx: 0, dy: -1 }],
    [key('ArrowDown', { shiftKey: true }), { type: 'move', dx: 0, dy: 10 }],
    [key('+', { shiftKey: true }), { type: 'scale', factor: 1.05 }],
    [key('='), { type: 'scale', factor: 1.05 }],
    [key('-'), { type: 'scale', factor: 1 / 1.05 }],
    [key('.'), { type: 'rotate', deg: 1 }],
    [key('>', { shiftKey: true }), { type: 'rotate', deg: 15 }],
    [key(','), { type: 'rotate', deg: -1 }],
    [key('<', { shiftKey: true }), { type: 'rotate', deg: -15 }],
    [key('Enter'), { type: 'edit' }],
    [key('Escape'), { type: 'deselect' }],
  ])('%j → %j', (e, expected) => expect(elementKeyAction(e)).toEqual(expected));

  it('⌘/Ctrl/Alt tidak diambil (undo, adegan Alt+panah tetap milik yang lain)', () => {
    expect(elementKeyAction(key('ArrowRight', { altKey: true }))).toBeUndefined();
    expect(elementKeyAction(key('z', { metaKey: true }))).toBeUndefined();
    expect(elementKeyAction(key('-', { ctrlKey: true }))).toBeUndefined();
    expect(elementKeyAction(key('a'))).toBeUndefined();
  });
});
