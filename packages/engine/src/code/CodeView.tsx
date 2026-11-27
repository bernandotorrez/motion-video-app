import { CODE_CANVAS_MAX_PX, codePropsRecord, isUnsafeSvgMarkup, type CodeElementData } from '@gerak/scene-spec';
import { useCallback, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import type { ElementVisualState } from '../animate/state';
import { Missing } from '../elements/views';
import { useReadiness } from '../readiness/react';
import { useStage } from '../stage/context';
import { hashInts, hashString } from '../time/noise';
import { codeSourceHash, type CodeDrawRequest, type CodeDrawResult, type CodeRunner } from './types';

const NO_RUNNER: CodeRunner = { draw: () => undefined, peek: () => undefined, last: () => undefined, subscribe: () => () => undefined };
const clampPx = (v: number) => Math.min(CODE_CANVAS_MAX_PX, Math.max(1, Math.round(v)));

/**
 * Elemen `code`: meminta hasil frame ke `codeRunner` (sandbox di luar engine) lalu menggambar svg tersanitasi atau
 * ImageBitmap di DOM utama. Mode render menunggu lewat registry kesiapan; preview menampilkan hasil terakhir selama
 * menunggu sehingga pemutaran tidak pernah tertahan.
 */
export function CodeView({ el, s, style, frame, sceneDuration }: { el: CodeElementData; s: ElementVisualState; style: CSSProperties; frame: number; sceneDuration: number }) {
  const ctx = useStage();
  const registry = useReadiness();
  const runner = ctx.codeRunner ?? NO_RUNNER;
  const active = s.visible && !el.hidden && ctx.codeRunner !== undefined;
  const w = clampPx((s.width ?? el.transform.width ?? 1) * ctx.unit);
  const h = clampPx((s.height ?? el.transform.height ?? 1) * ctx.unit);
  const sourceHash = useMemo(() => codeSourceHash(el.source), [el.source]);
  const props = useMemo(() => codePropsRecord(el, ctx.resolveColor), [el, ctx.resolveColor]);
  const local = Math.max(0, frame - el.from);
  const life = Math.max(1, el.duration ?? sceneDuration - el.from);
  const req: CodeDrawRequest = {
    elementId: el.id, mode: el.mode, source: el.source, sourceHash, frame: local, t: local / ctx.fps,
    p: Math.min(1, local / life), fps: ctx.fps, w, h, u: ctx.unit,
    seed: hashInts(ctx.seed, hashString(el.id)), props,
  };
  // Dibungkus agar runner berbasis kelas (field privat) tidak kehilangan `this`.
  const subscribe = useCallback((l: () => void) => runner.subscribe(l), [runner]);
  const exact = useSyncExternalStore(subscribe, () => (active ? runner.peek(req) : undefined), () => undefined);

  useLayoutEffect(() => {
    if (!active) return;
    const done = registry?.register(`code:${el.id}:${local}`);
    const hit = runner.draw(req, () => done?.());
    if (hit) done?.();
    return () => done?.();
    // Permintaan ditentukan oleh nilai-nilai di bawah (objek `req` dibuat ulang tiap render).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, runner, registry, el.id, el.mode, el.source, sourceHash, local, w, h, ctx.unit, ctx.fps, props]);

  const result: CodeDrawResult | undefined = exact ?? (active && ctx.mode === 'preview' ? runner.last(el.id, sourceHash) : undefined);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || result?.kind !== 'bitmap') return;
    const c2d = canvas.getContext('2d');
    c2d?.clearRect(0, 0, canvas.width, canvas.height);
    c2d?.drawImage(result.bitmap, 0, 0, canvas.width, canvas.height);
    // Mengubah width/height kanvas menghapus isinya: gambar ulang juga saat ukuran berubah.
  }, [result, w, h]);

  if (!ctx.codeRunner) return <Missing id={el.id} style={style} what={`Runtime elemen code (${el.name})`} ctx={ctx} />;
  const label = { role: 'img' as const, 'aria-label': el.a11yLabel ?? el.name };
  if (!result) return <div data-gk-el={el.id} data-gk-code="" {...label} style={style} />;
  if (result.kind === 'error') {
    ctx.reportWarning?.(`Elemen code "${el.name}" gagal (${result.phase}): ${result.message}`);
    return <div data-gk-el={el.id} data-gk-code="" data-gk-code-error={result.phase} {...label} style={style} />;
  }
  if (result.kind === 'bitmap') {
    return (
      <div data-gk-el={el.id} data-gk-code="" {...label} style={style}>
        <canvas ref={canvasRef} width={w} height={h} style={{ display: 'block', width: '100%', height: '100%' }} />
      </div>
    );
  }
  const full = `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${result.markup}</svg>`;
  const clean = ctx.sanitizeSvg ? ctx.sanitizeSvg(full) : isUnsafeSvgMarkup(full) ? '' : full;
  return <div data-gk-el={el.id} data-gk-code="" {...label} style={style} dangerouslySetInnerHTML={{ __html: clean }} />;
}
