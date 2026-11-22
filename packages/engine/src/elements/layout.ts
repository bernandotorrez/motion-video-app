import type { SceneElementData } from '@gerak/scene-spec';

export interface Offset {
  x: number;
  y: number;
}

type Group = Extract<SceneElementData, { type: 'group' }>;

const sizeOf = (el: SceneElementData, axis: 'width' | 'height'): number => el.transform[axis] ?? 0;

/**
 * Posisi tiap anak grup relatif terhadap titik asal grup (unit kanvas). `free` = semua di (0,0): anak
 * memakai x/y mereka sendiri. `row`/`column`/`grid` menata anak berdasarkan width/height masing-masing
 * dan `gap`, dipusatkan pada titik asal; x/y anak ditambahkan sebagai pergeseran.
 */
export function layoutOffsets(group: Pick<Group, 'layout' | 'gap' | 'children'>): Offset[] {
  const kids = group.children;
  const gap = group.gap ?? 0;
  const n = kids.length;
  switch (group.layout ?? 'free') {
    case 'free':
      return kids.map(() => ({ x: 0, y: 0 }));
    case 'row': {
      const widths = kids.map((k) => sizeOf(k, 'width'));
      const total = widths.reduce((a, b) => a + b, 0) + gap * Math.max(0, n - 1);
      let at = -total / 2;
      return widths.map((w) => {
        const x = at + w / 2;
        at += w + gap;
        return { x, y: 0 };
      });
    }
    case 'column': {
      const heights = kids.map((k) => sizeOf(k, 'height'));
      const total = heights.reduce((a, b) => a + b, 0) + gap * Math.max(0, n - 1);
      let at = -total / 2;
      return heights.map((h) => {
        const y = at + h / 2;
        at += h + gap;
        return { x: 0, y };
      });
    }
    case 'grid': {
      const cols = Math.max(1, Math.ceil(Math.sqrt(n)));
      const rows = Math.ceil(n / cols);
      const cellW = Math.max(0, ...kids.map((k) => sizeOf(k, 'width')));
      const cellH = Math.max(0, ...kids.map((k) => sizeOf(k, 'height')));
      const totalW = cols * cellW + (cols - 1) * gap;
      const totalH = rows * cellH + (rows - 1) * gap;
      return kids.map((_, i) => ({
        x: -totalW / 2 + (i % cols) * (cellW + gap) + cellW / 2,
        y: -totalH / 2 + Math.floor(i / cols) * (cellH + gap) + cellH / 2,
      }));
    }
  }
}
