import { useEffectEvent, useLayoutEffect, useRef } from 'react';
import type { AnimationItem } from 'lottie-web';
import { useReadiness } from '../readiness/react';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';
import { Missing, type ViewProps } from '../elements/views';

/** Normalisasi nilai warna atribut SVG (`rgb(255, 0, 0)`, `#F00`, `#ff0000`) menjadi `#rrggbb` huruf kecil. */
export function normalizeColor(value: string): string | undefined {
  const v = value.trim().toLowerCase();
  const rgb = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})/.exec(v);
  if (rgb) return '#' + [rgb[1], rgb[2], rgb[3]].map((n) => Math.min(255, Number(n)).toString(16).padStart(2, '0')).join('');
  if (/^#[0-9a-f]{6}$/.test(v)) return v;
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(v);
  return short ? `#${short[1]}${short[1]}${short[2]}${short[2]}${short[3]}${short[3]}` : undefined;
}

/**
 * Mengganti warna pada SVG hasil lottie-web sesuai peta {hex asli → warna baru}. Idempoten, sehingga aman
 * dijalankan setelah setiap seek (lottie menulis ulang atribut warna yang beranimasi).
 */
export function applyColorMap(container: ParentNode, map: ReadonlyMap<string, string>): void {
  if (map.size === 0) return;
  for (const node of container.querySelectorAll('*')) {
    for (const attr of ['fill', 'stroke'] as const) {
      const current = node.getAttribute(attr);
      const replacement = current ? map.get(normalizeColor(current) ?? '') : undefined;
      if (replacement && replacement !== current) node.setAttribute(attr, replacement);
    }
  }
}

/** Frame lottie untuk frame lokal adegan: mengikuti kecepatan, fps lottie vs fps proyek, dan loop. */
export function lottieFrame(localFrame: number, from: number, speed: number, stageFps: number, lottieFps: number, total: number, loop: boolean): number {
  const raw = Math.max(0, localFrame - from) * speed * (lottieFps / stageFps);
  if (total <= 1) return 0;
  return loop ? raw % total : Math.min(raw, total - 1);
}

const jsonCache = new Map<string, Promise<unknown>>();
const loadJson = (url: string): Promise<unknown> => {
  let hit = jsonCache.get(url);
  if (!hit) {
    hit = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json() as Promise<unknown>;
    });
    jsonCache.set(url, hit);
    hit.catch(() => jsonCache.delete(url)); // jangan menyimpan kegagalan
  }
  return hit;
};

/** Lottie dimuat malas (lottie-web menyentuh `navigator` saat diimpor, jadi tidak boleh ikut SSR/tes node). */
const loadPlayer = async () => (await import('lottie-web/build/player/lottie_light')).default;

/**
 * Animasi Lottie yang di-seek per frame (`goToAndStop(frame, true)`): hasilnya fungsi murni dari frame,
 * bukan diputar oleh waktu dinding. Terdaftar di registry kesiapan sampai animasi termuat.
 */
export function LottieView({ el, s, style, frame }: ViewProps<'lottie'> & { frame: number }) {
  const ctx = useStage();
  const registry = useReadiness();
  const id = el.assetId ?? el.libraryId;
  const url = id ? ctx.assetUrl(id) : undefined;
  const container = useRef<HTMLDivElement>(null);
  const animation = useRef<AnimationItem | undefined>(undefined);

  // Efek-event: selalu membaca props terbaru tanpa menyimpannya ke ref saat render.
  const seek = useEffectEvent(() => {
    const anim = animation.current;
    const node = container.current;
    if (!anim || !node) return;
    anim.goToAndStop(lottieFrame(frame, el.from, el.speed ?? 1, ctx.fps, anim.frameRate, anim.totalFrames, el.loop ?? false), true);
    if (el.colorMap?.length) {
      applyColorMap(node, new Map(el.colorMap.map((m) => [m.from.toLowerCase(), ctx.resolveColor(m.to)])));
    }
  });
  const warn = useEffectEvent((message: string) => ctx.reportWarning?.(message));

  useLayoutEffect(() => {
    if (!url) return;
    let cancelled = false;
    const done = registry?.register(`lottie:${url}`);
    void (async () => {
      try {
        const [player, data] = await Promise.all([loadPlayer(), loadJson(url)]);
        if (cancelled || !container.current) return;
        animation.current = player.loadAnimation({
          container: container.current,
          renderer: 'svg',
          loop: false,
          autoplay: false,
          animationData: structuredClone(data), // lottie-web memutasi datanya
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' },
        });
        seek();
      } catch (error) {
        warn(`Lottie gagal dimuat (${url}): ${error instanceof Error ? error.message : String(error)}`);
      } finally {
        done?.();
      }
    })();
    return () => {
      cancelled = true;
      animation.current?.destroy();
      animation.current = undefined;
      done?.();
    };
  }, [url, registry]);

  useLayoutEffect(() => seek()); // setiap render: seek ke frame terbaru

  if (!url) return <Missing id={el.id} style={style} what={`Lottie ${id ?? '(kosong)'}`} ctx={ctx} />;
  const size = ctx.unit * 300;
  return (
    <div
      ref={container}
      data-gk-el={el.id}
      data-gk-lottie
      style={{ ...style, ...(s.width === undefined ? { width: r4(size) } : {}), ...(s.height === undefined ? { height: r4(size) } : {}) }}
    />
  );
}
