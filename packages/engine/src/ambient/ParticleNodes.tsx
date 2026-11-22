import type { ReactNode } from 'react';
import { starPoints } from '../elements/shapes';
import { r4 } from '../stage/css';
import { particle, type ParticleKind } from './particles';

/** Node SVG (dalam unit kotak) untuk `count` partikel pada `frame`. Dipakai elemen `particles` dan preset ambient. */
export function particleNodes(kind: ParticleKind, count: number, box: { w: number; h: number }, frame: number, fps: number, seed: number, colors: readonly string[]): ReactNode[] {
  return Array.from({ length: count }, (_, i) => {
    const p = particle(kind, i, box, frame, fps, seed, colors.length);
    const color = colors[p.colorIndex] ?? '#FFFFFF';
    const common = { opacity: r4(Math.min(1, Math.max(0, p.opacity))) };
    switch (p.shape) {
      case 'rect':
        return <rect key={i} {...common} x={r4(-p.size / 2)} y={r4(-p.height / 2)} width={r4(p.size)} height={r4(p.height)} fill={color} transform={`translate(${r4(p.x)} ${r4(p.y)}) rotate(${r4(p.rotation)})`} />;
      case 'petal':
        return <ellipse key={i} {...common} rx={r4(p.size / 2)} ry={r4(p.height / 2)} fill={color} transform={`translate(${r4(p.x)} ${r4(p.y)}) rotate(${r4(p.rotation)})`} />;
      case 'line':
        return <line key={i} {...common} x1="0" y1={r4(-p.height / 2)} x2="0" y2={r4(p.height / 2)} stroke={color} strokeWidth={r4(p.size)} strokeLinecap="round" transform={`translate(${r4(p.x)} ${r4(p.y)}) rotate(${r4(p.rotation)})`} />;
      case 'star':
        return <polygon key={i} {...common} points={starPoints(p.size * 2, p.size * 2)} fill={color} transform={`translate(${r4(p.x - p.size)} ${r4(p.y - p.size)})`} />;
      case 'ring':
        return <circle key={i} {...common} cx={r4(p.x)} cy={r4(p.y)} r={r4(p.size / 2)} fill="none" stroke={color} strokeWidth={1.5} />;
      case 'circle':
        return <circle key={i} {...common} cx={r4(p.x)} cy={r4(p.y)} r={r4(p.size / 2)} fill={color} />;
    }
  });
}
