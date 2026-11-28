import type { CSSProperties } from 'react';
import { useStage } from '../stage/context';
import type { ViewProps } from '../elements/views';
import { getEasing } from '../time/easing';
import { r4 } from '../stage/css';
import { barGeometry, CHART_PALETTE, describeChart, formatChartNumber, linePoints, sliceGeometry } from './chart';

const grow = getEasing('easeOutCubic');
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Grafik beranimasi. Pertumbuhan otomatis selama `enter.duration` (default 30 frame) sejak elemen mulai.
 * Keyframe `value`: untuk `counter` = angka absolut yang ditampilkan; untuk grafik lain = kemajuan tumbuh 0..1.
 */
export function ChartView({ el, s, style, frame }: ViewProps<'chart'> & { frame: number }) {
  const ctx = useStage();
  const u = ctx.unit;
  const w = (s.width ?? 400) * u;
  const h = (s.height ?? 300) * u;
  const fontSize = Math.max(10, Math.min(w, h) * 0.07);
  const labelSpace = fontSize * 2;
  const auto = grow(clamp01((frame - el.from) / (el.enter?.duration ?? 30)));
  const growth = el.chartType === 'counter' || s.value === undefined ? auto : clamp01(s.value);
  const data = el.data.map((d, i) => ({ ...d, color: ctx.resolveColor(d.color ?? CHART_PALETTE[i % CHART_PALETTE.length]!) }));
  const ink = ctx.resolveColor('$ink');
  const text: CSSProperties = { fontFamily: ctx.resolveFont('$body'), fontSize: r4(fontSize), fill: ink };
  const unit = el.unit ?? '';
  const label = el.a11yLabel ?? describeChart(el.chartType, el.data, el.unit);

  let body: React.ReactNode;
  const chartUid = `gk-ch-${el.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  switch (el.chartType) {
    case 'bar': {
      const bars = barGeometry(data, w, h, growth, labelSpace);
      const baseY = h - labelSpace;
      body = (
        <>
          <line x1={0} y1={r4(baseY)} x2={r4(w)} y2={r4(baseY)} stroke={ink} strokeOpacity={0.22} strokeWidth={r4(Math.max(1.5, fontSize * 0.08))} strokeLinecap="round" />
          {bars.map((b, i) => (
            <g key={i}>
              <rect x={r4(b.x)} y={r4(b.y)} width={r4(b.width)} height={r4(b.height)} fill={b.datum.color} rx={r4(fontSize * 0.24)} />
              {b.height > 4 ? (
                <path
                  d={`M${r4(b.x + b.width * 0.14)} ${r4(b.y + Math.min(b.height * 0.25, fontSize * 0.32))} H${r4(b.x + b.width * 0.86)}`}
                  stroke="#FFFFFF"
                  strokeOpacity={0.35}
                  strokeWidth={r4(Math.max(1.5, fontSize * 0.14))}
                  strokeLinecap="round"
                />
              ) : null}
              <text x={r4(b.labelX)} y={r4(h - fontSize * 0.6)} textAnchor="middle" style={text}>{b.datum.label}</text>
              {el.showValues ? (
                <text x={r4(b.labelX)} y={r4(b.labelY - fontSize * 0.4)} textAnchor="middle" style={{ ...text, fontWeight: 700 }}>
                  {formatChartNumber(b.datum.value * growth, b.datum.value)}{unit}
                </text>
              ) : null}
            </g>
          ))}
        </>
      );
      break;
    }
    case 'line': {
      const pts = linePoints(data, w, h, labelSpace);
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${r4(p.x)},${r4(p.y)}`).join(' ');
      const line = data[0]?.color ?? ink;
      const baseY = h - labelSpace;
      const areaPts =
        pts.length >= 2
          ? `${pts.map((p) => `${r4(p.x)},${r4(p.y)}`).join(' ')} ${r4(pts[pts.length - 1]!.x)},${r4(baseY)} ${r4(pts[0]!.x)},${r4(baseY)}`
          : '';
      body = (
        <>
          <defs>
            <linearGradient id={`${chartUid}-area`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={line} stopOpacity="0.34" />
              <stop offset="100%" stopColor={line} stopOpacity="0" />
            </linearGradient>
            <clipPath id={`${chartUid}-clip`}>
              <rect x={0} y={0} width={r4(w * growth)} height={r4(h)} />
            </clipPath>
          </defs>
          <line x1={0} y1={r4(baseY)} x2={r4(w)} y2={r4(baseY)} stroke={ink} strokeOpacity={0.2} strokeWidth={r4(Math.max(1.5, fontSize * 0.08))} />
          {areaPts ? <polygon points={areaPts} fill={`url(#${chartUid}-area)`} clipPath={`url(#${chartUid}-clip)`} /> : null}
          <path d={d} pathLength={1} fill="none" stroke={line} strokeWidth={r4(Math.max(4, fontSize * 0.55))} strokeOpacity={0.22} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={r4(1 - growth)} />
          <path d={d} pathLength={1} fill="none" stroke={line} strokeWidth={r4(Math.max(2.5, fontSize * 0.25))} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={r4(1 - growth)} />
          {pts.map((p, i) => {
            const shown = growth >= (pts.length === 1 ? 1 : i / (pts.length - 1)) - 1e-9;
            return (
              <g key={i} opacity={shown ? 1 : 0}>
                <circle cx={r4(p.x)} cy={r4(p.y)} r={r4(fontSize * 0.6)} fill={line} opacity={0.24} />
                <circle cx={r4(p.x)} cy={r4(p.y)} r={r4(fontSize * 0.35)} fill={line} stroke="#FFFFFF" strokeWidth={r4(fontSize * 0.12)} />
                <text x={r4(p.x)} y={r4(h - fontSize * 0.6)} textAnchor="middle" style={text}>{p.datum.label}</text>
                {el.showValues ? <text x={r4(p.x)} y={r4(p.y - fontSize * 0.85)} textAnchor="middle" style={{ ...text, fontWeight: 700 }}>{formatChartNumber(p.datum.value)}{unit}</text> : null}
              </g>
            );
          })}
        </>
      );
      break;
    }
    case 'pie':
    case 'donut': {
      const size = Math.min(w, h);
      const slices = sliceGeometry(data, size, el.chartType === 'donut', growth);
      body = (
        <g transform={`translate(${r4((w - size) / 2)} ${r4((h - size) / 2)})`} style={{ filter: `drop-shadow(0 ${r4(fontSize * 0.25)}px ${r4(fontSize * 0.5)}px rgba(0,0,0,0.22))` }}>
          {/* d3-shape menggambar busur di sekitar (0,0); label dihitung dari pusat (radius, radius). */}
          <g transform={`translate(${r4(size / 2)} ${r4(size / 2)})`}>
            {slices.map((sl, i) => <path key={i} d={sl.path} fill={sl.datum.color} stroke="#FFFFFF" strokeWidth={r4(fontSize * 0.1)} />)}
          </g>
          {el.showValues && growth >= 1
            ? slices.map((sl, i) => (
                <text key={`t${i}`} x={r4(sl.labelX)} y={r4(sl.labelY)} textAnchor="middle" dominantBaseline="middle" style={{ ...text, fill: '#000000', fontWeight: 700 }}>
                  {Math.round(sl.share * 100)}%
                </text>
              ))
            : null}
        </g>
      );
      break;
    }
    case 'counter': {
      const target = el.data[0]?.value ?? 0;
      const shown = s.value !== undefined ? s.value : target * growth;
      // Ukuran dihitung dari teks akhir (bukan angka berjalan) agar tidak berubah-ubah saat menghitung naik.
      const chars = Math.max(1, formatChartNumber(target, target).length + unit.length);
      const counterSize = Math.min(h * 0.6, (w * 0.95) / (chars * 0.62));
      const fillCol = data[0]?.color ?? ink;
      body = (
        <text
          x={r4(w / 2)}
          y={r4(h / 2)}
          textAnchor="middle"
          dominantBaseline="middle"
          style={{
            ...text,
            fontSize: r4(counterSize),
            fontWeight: 800,
            fill: fillCol,
            filter: `drop-shadow(0 ${r4(counterSize * 0.05)}px ${r4(counterSize * 0.12)}px rgba(0,0,0,0.25))`,
          }}
        >
          {formatChartNumber(shown, target)}{unit}
        </text>
      );
      break;
    }
    case 'progress': {
      const pct = clamp01(((el.data[0]?.value ?? 0) / 100) * growth);
      const barH = Math.max(8, h * 0.3);
      const barColor = data[0]?.color ?? ink;
      body = (
        <g>
          <rect x={0} y={r4((h - barH) / 2)} width={r4(w)} height={r4(barH)} rx={r4(barH / 2)} fill={ink} opacity={0.15} />
          <rect
            x={0}
            y={r4((h - barH) / 2)}
            width={r4(w * pct)}
            height={r4(barH)}
            rx={r4(barH / 2)}
            fill={barColor}
            style={{ filter: `drop-shadow(0 0 ${r4(barH * 0.35)}px ${barColor}88)` }}
          />
          {el.showValues ? <text x={r4(w / 2)} y={r4(h / 2 + barH / 2 + fontSize * 1.4)} textAnchor="middle" style={{ ...text, fontWeight: 700 }}>{Math.round(pct * 100)}%</text> : null}
        </g>
      );
      break;
    }
  }

  return (
    <div data-gk-el={el.id} data-gk-chart={el.chartType} style={{ ...style, width: r4(w), height: r4(h) }}>
      <svg width={r4(w)} height={r4(h)} viewBox={`0 0 ${r4(w)} ${r4(h)}`} role="img" aria-label={label} style={{ display: 'block', overflow: 'visible' }}>
        {body}
      </svg>
    </div>
  );
}
