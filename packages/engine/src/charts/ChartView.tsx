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
  switch (el.chartType) {
    case 'bar': {
      const bars = barGeometry(data, w, h, growth, labelSpace);
      body = bars.map((b, i) => (
        <g key={i}>
          <rect x={r4(b.x)} y={r4(b.y)} width={r4(b.width)} height={r4(b.height)} fill={b.datum.color} rx={r4(fontSize * 0.2)} />
          <text x={r4(b.labelX)} y={r4(h - fontSize * 0.6)} textAnchor="middle" style={text}>{b.datum.label}</text>
          {el.showValues ? (
            <text x={r4(b.labelX)} y={r4(b.labelY - fontSize * 0.4)} textAnchor="middle" style={{ ...text, fontWeight: 700 }}>
              {formatChartNumber(b.datum.value * growth, b.datum.value)}{unit}
            </text>
          ) : null}
        </g>
      ));
      break;
    }
    case 'line': {
      const pts = linePoints(data, w, h, labelSpace);
      const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${r4(p.x)},${r4(p.y)}`).join(' ');
      const line = data[0]?.color ?? ink;
      body = (
        <>
          <path d={d} pathLength={1} fill="none" stroke={line} strokeWidth={r4(Math.max(2, fontSize * 0.25))} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1" strokeDashoffset={r4(1 - growth)} />
          {pts.map((p, i) => {
            const shown = growth >= (pts.length === 1 ? 1 : i / (pts.length - 1)) - 1e-9;
            return (
              <g key={i} opacity={shown ? 1 : 0}>
                <circle cx={r4(p.x)} cy={r4(p.y)} r={r4(fontSize * 0.35)} fill={line} />
                <text x={r4(p.x)} y={r4(h - fontSize * 0.6)} textAnchor="middle" style={text}>{p.datum.label}</text>
                {el.showValues ? <text x={r4(p.x)} y={r4(p.y - fontSize * 0.8)} textAnchor="middle" style={{ ...text, fontWeight: 700 }}>{formatChartNumber(p.datum.value)}{unit}</text> : null}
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
        <g transform={`translate(${r4((w - size) / 2)} ${r4((h - size) / 2)})`}>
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
      body = (
        <text x={r4(w / 2)} y={r4(h / 2)} textAnchor="middle" dominantBaseline="middle" style={{ ...text, fontSize: r4(counterSize), fontWeight: 800, fill: data[0]?.color ?? ink }}>
          {formatChartNumber(shown, target)}{unit}
        </text>
      );
      break;
    }
    case 'progress': {
      const pct = clamp01(((el.data[0]?.value ?? 0) / 100) * growth);
      const barH = Math.max(8, h * 0.3);
      body = (
        <g>
          <rect x={0} y={r4((h - barH) / 2)} width={r4(w)} height={r4(barH)} rx={r4(barH / 2)} fill={ink} opacity={0.15} />
          <rect x={0} y={r4((h - barH) / 2)} width={r4(w * pct)} height={r4(barH)} rx={r4(barH / 2)} fill={data[0]?.color ?? ink} />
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
