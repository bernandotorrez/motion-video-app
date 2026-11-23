import type { CSSProperties } from 'react';
import type { CaptionCue, ProjectDocumentData } from '@gerak/scene-spec';
import { useStage } from '../stage/context';
import { r4 } from '../stage/css';

type CaptionStyleData = ProjectDocumentData['captions']['style'];

export interface CaptionViewProps {
  cues: readonly CaptionCue[];
  style: CaptionStyleData;
  /** Frame global di timeline. */
  frame: number;
  containerStyle?: CSSProperties | undefined;
}

/** Merender cue takarir aktif beserta sorotan kata-demi-kata untuk 5 preset (T-103). */
export function CaptionView({ cues, style: captionStyle, frame, containerStyle }: CaptionViewProps) {
  const stage = useStage();
  const cue = cues.find((c) => frame >= c.startFrame && frame <= c.endFrame);
  if (!cue) return null;

  const u = stage.unit;
  const fg = stage.resolveColor(captionStyle.color);
  const hl = stage.resolveColor(captionStyle.highlightColor);
  const bg = captionStyle.bg ? stage.resolveColor(captionStyle.bg) : undefined;
  const fontFamily = stage.resolveFont(captionStyle.font);
  const preset = captionStyle.preset;

  const posCss: CSSProperties =
    containerStyle ?? {
      position: 'absolute',
      left: r4(stage.width * 0.08),
      right: r4(stage.width * 0.08),
      display: 'flex',
      justifyContent: 'center',
      pointerEvents: 'none',
      zIndex: 40,
      ...(captionStyle.position === 'top'
        ? { top: r4(64 * u) }
        : captionStyle.position === 'center'
          ? { top: '50%', transform: 'translateY(-50%)' }
          : { bottom: r4(76 * u) }),
    };

  const boxBase: CSSProperties = {
    fontFamily,
    fontSize: r4((preset === 'bold-pop' ? 48 : preset === 'kids' ? 46 : 40) * u),
    fontWeight: preset === 'clean' ? 600 : 800,
    lineHeight: 1.3,
    textAlign: 'center',
    color: fg,
    maxWidth: '100%',
    display: 'inline-flex',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: `0 ${r4(10 * u)}`,
  };

  let boxPreset: CSSProperties = {};
  if (preset === 'clean') {
    boxPreset = {
      backgroundColor: bg ?? 'rgba(15, 23, 42, 0.72)',
      padding: `${r4(10 * u)} ${r4(22 * u)}`,
      borderRadius: r4(12 * u),
      textShadow: `0 ${r4(2 * u)} ${r4(6 * u)} rgba(0,0,0,0.45)`,
    };
  } else if (preset === 'bold-pop') {
    boxPreset = {
      textTransform: 'uppercase',
      letterSpacing: '0.02em',
      WebkitTextStroke: `${r4(3 * u)} #000000`,
      paintOrder: 'stroke fill',
      textShadow: `0 ${r4(4 * u)} 0 #000000`,
    };
  } else if (preset === 'karaoke') {
    boxPreset = {
      backgroundColor: bg ?? 'rgba(15, 23, 42, 0.82)',
      padding: `${r4(12 * u)} ${r4(24 * u)}`,
      borderRadius: r4(16 * u),
    };
  } else if (preset === 'boxed') {
    boxPreset = {
      backgroundColor: bg ?? '#0F172A',
      padding: `${r4(12 * u)} ${r4(22 * u)}`,
      borderRadius: r4(4 * u),
      border: `${r4(2 * u)} solid ${hl}`,
      boxShadow: `${r4(4 * u)} ${r4(4 * u)} 0 rgba(0,0,0,0.6)`,
    };
  } else if (preset === 'kids') {
    boxPreset = {
      backgroundColor: bg ?? '#FFFDF5',
      padding: `${r4(14 * u)} ${r4(26 * u)}`,
      borderRadius: r4(28 * u),
      border: `${r4(4 * u)} solid #0F172A`,
      boxShadow: `0 ${r4(6 * u)} 0 #0F172A`,
    };
  }

  return (
    <div data-gk-captions data-preset={preset} style={posCss}>
      <div style={{ ...boxBase, ...boxPreset }}>
        {cue.words.map((w, idx) => {
          const active = frame >= w.startFrame && frame <= w.endFrame;
          const spoken = frame > w.endFrame;
          const wordStyle: CSSProperties = {
            display: 'inline-block',
            transition: 'none',
            ...(preset === 'bold-pop'
              ? {
                  color: active ? hl : fg,
                  transform: active ? 'scale(1.14)' : 'scale(1)',
                }
              : preset === 'karaoke'
                ? {
                    color: active ? hl : spoken ? fg : 'rgba(255,255,255,0.68)',
                    backgroundColor: active ? 'rgba(255,255,255,0.14)' : 'transparent',
                    borderRadius: r4(6 * u),
                    padding: active ? `0 ${r4(6 * u)}` : undefined,
                  }
                : preset === 'kids'
                  ? {
                      color: active ? hl : fg,
                      transform: active ? 'scale(1.1) translateY(-2px)' : 'none',
                    }
                  : {
                      color: active ? hl : fg,
                    }),
          };
          return (
            <span key={`${w.startFrame}-${idx}`} data-active={active || undefined} style={wordStyle}>
              {w.text}
            </span>
          );
        })}
      </div>
    </div>
  );
}
