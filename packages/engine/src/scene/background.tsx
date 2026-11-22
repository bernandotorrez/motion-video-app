import type { CSSProperties } from 'react';
import type { BackgroundData } from '@gerak/scene-spec';
import { useTrackedImage } from '../readiness/react';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';

/** Pola latar sebagai gambar CSS (tanpa aset); `unit` = ukuran sel dalam piksel. */
function patternImage(kind: 'dots' | 'grid' | 'stripes' | 'waves' | 'confetti', fg: string, cell: number): { image: string; size: string } {
  const c = r4(cell);
  switch (kind) {
    case 'dots':
      return { image: `radial-gradient(circle at 50% 50%, ${fg} ${r4(cell * 0.12)}px, transparent ${r4(cell * 0.13)}px)`, size: `${c}px ${c}px` };
    case 'grid':
      return { image: `linear-gradient(${fg} 1.5px, transparent 1.5px), linear-gradient(90deg, ${fg} 1.5px, transparent 1.5px)`, size: `${c}px ${c}px` };
    case 'stripes':
      return { image: `repeating-linear-gradient(45deg, ${fg} 0, ${fg} ${r4(cell * 0.25)}px, transparent ${r4(cell * 0.25)}px, transparent ${c}px)`, size: 'auto' };
    case 'waves':
      return { image: `radial-gradient(circle at 50% 0%, transparent ${r4(cell * 0.35)}px, ${fg} ${r4(cell * 0.37)}px, ${fg} ${r4(cell * 0.43)}px, transparent ${r4(cell * 0.45)}px)`, size: `${c}px ${r4(cell * 0.5)}px` };
    case 'confetti':
      return {
        image: `radial-gradient(circle at 20% 30%, ${fg} ${r4(cell * 0.06)}px, transparent ${r4(cell * 0.07)}px), radial-gradient(circle at 70% 60%, ${fg} ${r4(cell * 0.05)}px, transparent ${r4(cell * 0.06)}px), radial-gradient(circle at 45% 85%, ${fg} ${r4(cell * 0.04)}px, transparent ${r4(cell * 0.05)}px)`,
        size: `${c}px ${c}px`,
      };
  }
}

/** Tekstur prosedural lewat SVG feTurbulence dengan seed tetap (statis, deterministik). */
const TEXTURES: Record<'paper' | 'chalkboard' | 'parchment' | 'noise', { base: string; freq: string; octaves: number; alpha: number; tint: string }> = {
  paper: { base: '#F2EBDD', freq: '0.8', octaves: 3, alpha: 0.12, tint: '#7A5A30' },
  parchment: { base: '#E3CFA3', freq: '0.012 0.03', octaves: 4, alpha: 0.35, tint: '#5A3418' },
  chalkboard: { base: '#26382F', freq: '0.7', octaves: 2, alpha: 0.18, tint: '#FFFFFF' },
  noise: { base: '#808080', freq: '0.9', octaves: 2, alpha: 0.3, tint: '#000000' },
};

export function BackgroundView({ background, frame }: { background: BackgroundData; frame: number }) {
  const ctx = useStage();
  const fill: CSSProperties = { position: 'absolute', inset: 0 };
  const color = (c: string) => ctx.resolveColor(c);

  switch (background.kind) {
    case 'solid':
      return <div data-gk-bg="solid" style={{ ...fill, backgroundColor: color(background.color) }} />;

    case 'gradient': {
      const stops = background.stops.map((s) => `${color(s.color)} ${r4(s.pos * 100)}%`).join(', ');
      // `shift`: gradien bergeser pelan (dua kali tinggi, posisi berpindah dari frame, siklus ±20 detik).
      const shift = background.animate === 'shift';
      const style: CSSProperties = shift
        ? { backgroundImage: `linear-gradient(${r4(background.angle)}deg, ${stops})`, backgroundSize: '100% 200%', backgroundPosition: `0% ${r4((Math.sin((frame / ctx.fps / 20) * Math.PI * 2) * 0.5 + 0.5) * 100)}%` }
        : { backgroundImage: `linear-gradient(${r4(background.angle)}deg, ${stops})` };
      return <div data-gk-bg="gradient" style={{ ...fill, ...style }} />;
    }

    case 'pattern': {
      const cell = background.scale * 60 * ctx.unit;
      const { image, size } = patternImage(background.pattern, color(background.color), cell);
      const drift = (background.drift ?? 0) * ctx.unit * (frame / ctx.fps) * 10;
      return (
        <div
          data-gk-bg="pattern"
          style={{ ...fill, backgroundColor: color(background.bg), backgroundImage: image, backgroundSize: size, backgroundPosition: `${r4(drift)}px ${r4(drift)}px` }}
        />
      );
    }

    case 'texture': {
      const t = TEXTURES[background.texture];
      const base = background.tint ? color(background.tint) : t.base;
      const filterId = `gk-tex-${background.texture}`;
      return (
        <div data-gk-bg={`texture-${background.texture}`} style={{ ...fill, backgroundColor: base }}>
          <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, mixBlendMode: 'multiply' }}>
            <filter id={filterId} x="0" y="0" width="100%" height="100%">
              <feTurbulence type="fractalNoise" baseFrequency={t.freq} numOctaves={t.octaves} seed={7} />
              <feColorMatrix type="matrix" values={`0 0 0 0 ${hexChannel(t.tint, 0)}  0 0 0 0 ${hexChannel(t.tint, 1)}  0 0 0 0 ${hexChannel(t.tint, 2)}  0 0 0 ${-1.5} ${1 + t.alpha}`} />
            </filter>
            <rect width="100%" height="100%" filter={`url(#${filterId})`} opacity={t.alpha * 3} />
          </svg>
        </div>
      );
    }

    case 'image': {
      return <ImageBackground background={background} />;
    }
  }
}

function ImageBackground({ background }: { background: Extract<BackgroundData, { kind: 'image' }> }) {
  const ctx = useStage();
  const fill: CSSProperties = { position: 'absolute', inset: 0 };
  const url = ctx.assetUrl(background.assetId);
  const track = useTrackedImage(url, (u) => ctx.reportWarning?.(`Gambar latar gagal dimuat: ${u}`));
  if (!url) {
    ctx.reportWarning?.(`Aset latar ${background.assetId} tidak ditemukan`);
    return <div data-gk-bg="image-missing" style={{ ...fill, backgroundColor: '#000000' }} />;
  }
  const img: CSSProperties = { width: '100%', height: '100%', objectFit: 'cover' };
  if (background.blur) img.filter = `blur(${r4(background.blur * ctx.unit)}px)`;
  return (
    <div data-gk-bg="image" style={fill}>
      <img data-gk-img src={url} alt="" style={img} {...track} />
      {background.dim ? <div style={{ ...fill, backgroundColor: '#000000', opacity: r4(background.dim) }} /> : null}
    </div>
  );
}

function hexChannel(hex: string, index: 0 | 1 | 2): string {
  const n = parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16);
  return (n / 255).toFixed(3);
}
