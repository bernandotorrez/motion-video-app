import type { CSSProperties, ReactNode } from 'react';
import { mixHex } from '../ambient/color';
import { useStage, type StageContext } from '../stage/context';
import { r4 } from '../stage/css';
import { hash01, hashInts } from '../time/noise';
import { CubeError, grayAxisCurves, parseCube } from './cube';
import type { ResolvedLook } from './params';

const FILL: CSSProperties = { position: 'absolute', inset: 0, pointerEvents: 'none' };
const TAU = Math.PI * 2;

// ---------- Filter pada konten (colorGrade → bloom → chromatic) ----------

type Curves = { r: number[]; g: number[]; b: number[] } | undefined;
const lutCache = new Map<string, Curves | CubeError>();

/** Kurva LUT dari teks `.cube` (di-cache per nama+panjang); undefined + peringatan bila hilang/rusak. */
function lutCurves(name: string, ctx: StageContext): Curves {
  const text = ctx.lutSource?.(name);
  if (text === undefined) {
    ctx.reportWarning?.(`LUT "${name}" tidak ditemukan`);
    return undefined;
  }
  const key = `${name}:${text.length}:${text.slice(0, 64)}`;
  let hit = lutCache.get(key);
  if (!hit) {
    try {
      hit = grayAxisCurves(parseCube(text));
    } catch (e) {
      hit = e instanceof CubeError ? e : new CubeError(String(e));
    }
    lutCache.set(key, hit);
  }
  if (hit instanceof CubeError) {
    ctx.reportWarning?.(`LUT "${name}" tidak valid: ${hit.message}`);
    return undefined;
  }
  return hit;
}

const isNeutral = (g: NonNullable<ResolvedLook['colorGrade']>) =>
  g.lift.every((v) => Math.abs(v) < 1e-6) && g.gamma.every((v) => Math.abs(v - 1) < 1e-6) && g.gain.every((v) => Math.abs(v - 1) < 1e-6) && Math.abs(g.saturation - 1) < 1e-6;

export interface ContentFilter {
  /** Nilai properti `filter` untuk pembungkus konten; undefined = tanpa filter. */
  filter: string | undefined;
  defs: ReactNode;
}

/** Rantai filter SVG satu tahap (grade → bloom → chromatic). Id berisi `id` agar unik per komposisi. */
export function contentFilter(look: ResolvedLook, ctx: StageContext, id: string): ContentFilter {
  const prims: ReactNode[] = [];
  let last = 'SourceGraphic';
  let n = 0;
  const next = () => `p${n++}`;
  const u = ctx.unit;

  const g = look.colorGrade;
  if (g) {
    const curves = g.lut ? lutCurves(g.lut, ctx) : undefined;
    if (curves) {
      const out = next();
      prims.push(
        <feComponentTransfer key={out} in={last} result={out}>
          <feFuncR type="table" tableValues={curves.r.join(' ')} />
          <feFuncG type="table" tableValues={curves.g.join(' ')} />
          <feFuncB type="table" tableValues={curves.b.join(' ')} />
        </feComponentTransfer>,
      );
      last = out;
    }
    if (!isNeutral(g)) {
      // lift/gamma/gain per kanal: keluaran = gain · masukan^(1/gamma) + lift (bentuk `gamma` feComponentTransfer).
      const out = next();
      const fn = (i: 0 | 1 | 2) => ({ type: 'gamma' as const, amplitude: r4(g.gain[i]), exponent: r4(1 / g.gamma[i]), offset: r4(g.lift[i]) });
      prims.push(
        <feComponentTransfer key={out} in={last} result={out}>
          <feFuncR {...fn(0)} />
          <feFuncG {...fn(1)} />
          <feFuncB {...fn(2)} />
        </feComponentTransfer>,
      );
      last = out;
      if (Math.abs(g.saturation - 1) > 1e-6) {
        const sat = next();
        prims.push(<feColorMatrix key={sat} in={last} type="saturate" values={String(r4(Math.max(0, g.saturation)))} result={sat} />);
        last = sat;
      }
    } else if (Math.abs(g.saturation - 1) > 1e-6) {
      const sat = next();
      prims.push(<feColorMatrix key={sat} in={last} type="saturate" values={String(r4(Math.max(0, g.saturation)))} result={sat} />);
      last = sat;
    }
  }

  if (look.bloom && look.bloom.intensity > 0) {
    const { threshold, intensity } = look.bloom;
    const slope = 1 / Math.max(0.05, 1 - threshold);
    const bright = next();
    const blur = next();
    const glow = next();
    const out = next();
    prims.push(
      // Bagian terang saja: (nilai − ambang)/(1 − ambang), dipotong ke 0.
      <feComponentTransfer key={bright} in={last} result={bright}>
        <feFuncR type="linear" slope={r4(slope)} intercept={r4(-threshold * slope)} />
        <feFuncG type="linear" slope={r4(slope)} intercept={r4(-threshold * slope)} />
        <feFuncB type="linear" slope={r4(slope)} intercept={r4(-threshold * slope)} />
      </feComponentTransfer>,
      <feGaussianBlur key={blur} in={bright} stdDeviation={r4(14 * u)} result={blur} />,
      <feComponentTransfer key={glow} in={blur} result={glow}>
        <feFuncR type="linear" slope={r4(intensity)} />
        <feFuncG type="linear" slope={r4(intensity)} />
        <feFuncB type="linear" slope={r4(intensity)} />
      </feComponentTransfer>,
      <feBlend key={out} in={last} in2={glow} mode="screen" result={out} />,
    );
    last = out;
  }

  if (look.chromatic && look.chromatic.amount > 0) {
    const shift = r4(look.chromatic.amount * 6 * u);
    const [cr, cg, cb, cro, cbo, rg, out] = [next(), next(), next(), next(), next(), next(), next()];
    const only = (row: 0 | 1 | 2) => {
      const m = Array.from({ length: 4 }, (_, r) => Array.from({ length: 5 }, (_, c) => (r === 3 && c === 3 ? 1 : r === row && c === row ? 1 : 0)));
      return m.map((r) => r.join(' ')).join(' ');
    };
    prims.push(
      <feColorMatrix key={cr} in={last} type="matrix" values={only(0)} result={cr} />,
      <feOffset key={cro} in={cr} dx={shift} dy="0" result={cro} />,
      <feColorMatrix key={cg} in={last} type="matrix" values={only(1)} result={cg} />,
      <feColorMatrix key={cb} in={last} type="matrix" values={only(2)} result={cb} />,
      <feOffset key={cbo} in={cb} dx={-shift} dy="0" result={cbo} />,
      <feBlend key={rg} in={cro} in2={cg} mode="screen" result={rg} />,
      <feBlend key={out} in={rg} in2={cbo} mode="screen" result={out} />,
    );
    last = out;
  }

  if (prims.length === 0) return { filter: undefined, defs: null };
  const fid = `gk-look-${id}`;
  return {
    filter: `url(#${fid})`,
    defs: (
      <svg aria-hidden="true" focusable="false" width="0" height="0" style={{ position: 'absolute', pointerEvents: 'none' }} data-gk-look-defs="">
        <defs>
          <filter id={fid} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            {prims}
          </filter>
        </defs>
      </svg>
    ),
  };
}

// ---------- Overlay (tekstur, grain, vignette, kebocoran cahaya, debu) ----------

const TEXTURES = {
  paper: { freq: '0.045', octaves: 4, tint: ['#FFFFFF', '#F1E6CC', '#D9C9A3'], extra: undefined },
  parchment: { freq: '0.03', octaves: 5, tint: ['#FFFFFF', '#EBD3A0', '#C79A55'], extra: 'burn' },
  canvas: { freq: '0.9 0.06', octaves: 2, tint: ['#FFFFFF', '#F4EFE6', '#DCD3C0'], extra: 'weave' },
  concrete: { freq: '0.02', octaves: 3, tint: ['#FFFFFF', '#D6D6D6', '#9A9A9A'], extra: 'speckle' },
} as const;

function Texture({ kind, opacity, seed, w, h, u }: { kind: keyof typeof TEXTURES; opacity: number; seed: number; w: number; h: number; u: number }) {
  const t = TEXTURES[kind];
  const id = `gk-tex-${kind}`;
  const [, mid, low] = t.tint;
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
  return (
    <div data-gk-look={`texture-${kind}`} aria-hidden="true" style={{ ...FILL, mixBlendMode: 'multiply', opacity: r4(opacity) }}>
      <svg width={r4(w)} height={r4(h)} style={{ display: 'block' }}>
        <filter id={id} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={t.freq} numOctaves={t.octaves} seed={(seed % 997) + 1} />
          {/* abu-abu terang bervariasi (0,8–1,0), lalu diberi rona bahan */}
          <feColorMatrix type="matrix" values="0.33 0.33 0.33 0 0.5  0.33 0.33 0.33 0 0.5  0.33 0.33 0.33 0 0.5  0 0 0 0 1" />
          <feComponentTransfer>
            <feFuncR type="linear" slope={r4(channel(mid, 0))} intercept={r4(channel(low, 0) - channel(mid, 0) + 0.02)} />
            <feFuncG type="linear" slope={r4(channel(mid, 1))} intercept={r4(channel(low, 1) - channel(mid, 1) + 0.02)} />
            <feFuncB type="linear" slope={r4(channel(mid, 2))} intercept={r4(channel(low, 2) - channel(mid, 2) + 0.02)} />
          </feComponentTransfer>
        </filter>
        <rect width="100%" height="100%" filter={`url(#${id})`} />
        {t.extra === 'burn' ? <rect width="100%" height="100%" fill="url(#gk-burn)" /> : null}
        {t.extra === 'burn' ? (
          <defs>
            <radialGradient id="gk-burn" cx="50%" cy="50%" r="75%">
              <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0" />
              <stop offset="100%" stopColor="#8A5A22" stopOpacity="0.55" />
            </radialGradient>
          </defs>
        ) : null}
        {t.extra === 'weave' ? <rect width="100%" height="100%" fill="url(#gk-weave)" opacity="0.35" /> : null}
        {t.extra === 'weave' ? (
          <defs>
            <pattern id="gk-weave" width={r4(6 * u)} height={r4(6 * u)} patternUnits="userSpaceOnUse">
              <path d={`M0 ${r4(3 * u)} H${r4(6 * u)} M${r4(3 * u)} 0 V${r4(6 * u)}`} stroke="#B8AE98" strokeWidth={r4(0.8 * u)} />
            </pattern>
          </defs>
        ) : null}
      </svg>
    </div>
  );
}

function Grain({ amount, size, animated, frame, seed, w, h }: { amount: number; size: number; animated: boolean; frame: number; seed: number; w: number; h: number }) {
  // seed = nomor frame (animated) → butiran berganti tiap frame tetapi tetap deterministik; statis memakai seed proyek.
  const s = animated ? (Math.floor(frame) % 997) + 1 : (seed % 997) + 1;
  return (
    <div data-gk-look="grain" aria-hidden="true" style={{ ...FILL, mixBlendMode: 'overlay', opacity: r4(Math.min(1, amount * 0.7)) }}>
      <svg width={r4(w)} height={r4(h)} style={{ display: 'block' }}>
        <filter id="gk-grain" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={r4(0.9 / size)} numOctaves="1" seed={s} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#gk-grain)" />
      </svg>
    </div>
  );
}

function Vignette({ strength, softness, color }: { strength: number; softness: number; color: string }) {
  // softness 0 → tepi tegas (mulai gelap di 80% jari-jari); softness 1 → mulai di 35% dan sangat halus.
  const inner = 35 + 45 * (1 - softness);
  return <div data-gk-look="vignette" aria-hidden="true" style={{ ...FILL, background: `radial-gradient(ellipse at center, ${color}00 ${r4(inner)}%, ${color} 118%)`, opacity: r4(strength) }} />;
}

function LightLeak({ leak, t, ctx }: { leak: NonNullable<ResolvedLook['lightLeak']>; t: number; ctx: StageContext }) {
  const u = ctx.unit;
  // Melayang pelan (±2% kanvas, 0,04 Hz) dan "bernapas" ±15% pada 0,1 Hz: jauh di bawah batas kedip aman.
  const cx = ctx.width / 2 + leak.position[0] * u + Math.sin(TAU * 0.04 * t) * ctx.width * 0.02;
  const cy = ctx.height / 2 + leak.position[1] * u + Math.cos(TAU * 0.04 * t) * ctx.height * 0.02;
  const reach = Math.max(ctx.width, ctx.height) * 0.7;
  const color = ctx.resolveColor(leak.color);
  return (
    <div
      data-gk-look="lightLeak"
      aria-hidden="true"
      style={{ ...FILL, mixBlendMode: 'screen', opacity: r4(leak.intensity * (1 + 0.15 * Math.sin(TAU * 0.1 * t))), background: `radial-gradient(circle ${r4(reach)}px at ${r4(cx)}px ${r4(cy)}px, ${color} 0%, ${color}00 100%)` }}
    />
  );
}

/** Debu & goresan film: berganti tiap 3 frame (±10 Hz) tetapi area kecil dan transparan; deterministik per frame. */
function Dust({ density, frame, seed, w, h, u }: { density: number; frame: number; seed: number; w: number; h: number; u: number }) {
  const slot = Math.floor(frame / 3);
  const s = hashInts(seed, slot);
  const specks = Math.round(40 * density);
  const scratches = Math.round(5 * density);
  return (
    <div data-gk-look="dust" aria-hidden="true" style={{ ...FILL, opacity: 0.7 }}>
      <svg width={r4(w)} height={r4(h)} style={{ display: 'block' }}>
        {Array.from({ length: specks }, (_, i) => (
          <circle key={`d${i}`} cx={r4(hash01(s, i, 1) * w)} cy={r4(hash01(s, i, 2) * h)} r={r4((0.6 + hash01(s, i, 3) * 1.8) * u)} fill="#F5EFE0" opacity={r4(0.25 + hash01(s, i, 4) * 0.45)} />
        ))}
        {Array.from({ length: scratches }, (_, i) => {
          const x = hash01(s, i, 5) * w;
          const y = hash01(s, i, 6) * h * 0.6;
          return <line key={`s${i}`} x1={r4(x)} y1={r4(y)} x2={r4(x + (hash01(s, i, 7) - 0.5) * 6 * u)} y2={r4(y + (0.15 + hash01(s, i, 8) * 0.35) * h)} stroke="#F5EFE0" strokeWidth={r4(0.7 * u)} opacity={r4(0.2 + hash01(s, i, 9) * 0.25)} />;
        })}
      </svg>
    </div>
  );
}

export interface LookOverlayProps {
  look: ResolvedLook;
  /** Frame global (grain beranimasi dan debu bergantung padanya). */
  frame: number;
}

/** Overlay look di atas seluruh komposisi (urutan: tekstur → kebocoran cahaya → debu → grain → vignette). */
export function LookOverlays({ look, frame }: LookOverlayProps) {
  const ctx = useStage();
  const w = ctx.width;
  const h = ctx.height;
  const t = frame / ctx.fps;
  return (
    <>
      {look.texture ? <Texture kind={look.texture.kind} opacity={look.texture.opacity} seed={ctx.seed} w={w} h={h} u={ctx.unit} /> : null}
      {look.lightLeak && look.lightLeak.intensity > 0 ? <LightLeak leak={look.lightLeak} t={t} ctx={ctx} /> : null}
      {look.dustScratches && look.dustScratches.density > 0 ? <Dust density={look.dustScratches.density} frame={frame} seed={ctx.seed} w={w} h={h} u={ctx.unit} /> : null}
      {look.grain && look.grain.amount > 0 ? <Grain amount={look.grain.amount} size={look.grain.size} animated={look.grain.animated} frame={frame} seed={ctx.seed} w={w} h={h} /> : null}
      {look.vignette && look.vignette.strength > 0 ? <Vignette strength={look.vignette.strength} softness={look.vignette.softness} color={mixHex(look.vignette.color, look.vignette.color, 0)} /> : null}
    </>
  );
}
