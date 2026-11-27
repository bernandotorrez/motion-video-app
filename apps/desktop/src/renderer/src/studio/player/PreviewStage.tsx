import { Composition, type CompositionProps, resolveFrame } from '@gerak/engine';
import { resolveThemeLut, resolveThemeSvg, toRenderTheme } from '@gerak/themes';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { docHasCode, useCodeHost } from '../../../../sandbox-host/useCodeHost';
import type { PlayerController } from './PlayerController';
import { usePlayer } from './usePlayer';

const PREVIEW_MODE = 'preview' as const;

export interface PreviewStageProps extends Omit<CompositionProps, 'frame' | 'mode' | 'outputWidth'> {
  controller: PlayerController;
  /** Lebar awal (px) sebelum pengukuran, juga dipakai saat render di server/test. */
  initialWidth?: number;
  /** false = elemen code tidak dijalankan (belum disetujui/dimatikan): tampil sebagai kotak kosong. */
  codeEnabled?: boolean;
}

/**
 * Menampilkan frame pemutar. Komposisi digambar pada resolusi `lebar × kualitas` lalu diperbesar dengan CSS,
 * sehingga penurunan kualitas adaptif mengurangi beban render tanpa mengubah ukuran tampilan.
 */
export function PreviewStage({ controller, initialWidth = 640, doc, codeEnabled = true, ...rest }: PreviewStageProps) {
  const { t } = useTranslation();
  const { frame, quality } = usePlayer(controller);
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(initialWidth);
  const codeHost = useCodeHost('preview', codeEnabled && rest.codeRunner === undefined && docHasCode(doc));

  useEffect(() => {
    const node = host.current;
    if (!node) return;
    const measure = () => {
      const w = Math.floor(node.getBoundingClientRect().width);
      if (w > 0) setWidth(w);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const { width: docW, height: docH } = doc.settings;
  const renderWidth = Math.max(160, Math.round(width * quality));
  const scale = width / renderWidth;
  const resolved = resolveFrame(doc, frame);

  if (!resolved) {
    return (
      <div ref={host} role="region" aria-label={t('player.region', { index: 0, total: 0, name: '' })}>
        <p>{t('player.empty')}</p>
      </div>
    );
  }

  const label = t('player.region', {
    index: resolved.sceneIndex + 1,
    total: doc.scenes.length,
    name: resolved.scene.name,
  });

  return (
    <div
      ref={host}
      role="region"
      aria-label={label}
      data-gk-player
      style={{ width: '100%', aspectRatio: `${docW} / ${docH}`, position: 'relative', overflow: 'hidden' }}
    >
      <div style={{ width: renderWidth, transformOrigin: 'top left', transform: scale === 1 ? undefined : `scale(${scale})` }}>
        <Composition
          {...rest}
          doc={doc}
          frame={frame}
          mode={PREVIEW_MODE}
          outputWidth={renderWidth}
          theme={rest.theme ?? toRenderTheme(doc.settings.themeId)}
          svgSource={rest.svgSource ?? resolveThemeSvg}
          lutSource={rest.lutSource ?? resolveThemeLut}
          {...(rest.codeRunner ?? codeHost ? { codeRunner: rest.codeRunner ?? codeHost } : {})}
        />
      </div>
    </div>
  );
}
