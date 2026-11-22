import { useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { Label, Slider as RACSlider, SliderOutput, SliderThumb, SliderTrack, type SliderProps as RACSliderProps } from 'react-aria-components';
import { focusRing } from '../styles';

export interface SliderProps<T extends number | number[]> extends Omit<RACSliderProps<T>, 'className' | 'style' | 'children'> {
  /** Label terlihat dan nama aksesibel (WAJIB). */
  label: ReactNode;
  /** Nama tiap pegangan pada slider rentang, mis. ['Mulai', 'Selesai'] (WAJIB untuk rentang). */
  thumbLabels?: readonly string[];
  /**
   * Teks nilai untuk slider tunggal yang angkanya kurang bermakna (mis. posisi pemutaran: "Adegan 2, 00:04.12 dari 00:30.00").
   * Dipakai untuk `aria-valuetext` pegangan dan teks nilai yang terlihat.
   */
  valueText?: (value: number) => string;
}

/**
 * react-aria menurunkan `aria-valuetext` hanya dari format angka dan tidak menerima teks kustom, jadi teks diterapkan
 * langsung ke input setelah tiap render (react-aria menulis ulang atributnya saat nilai berubah).
 */
function useValueText(text: string | undefined): RefObject<HTMLInputElement | null> {
  const ref = useRef<HTMLInputElement | null>(null);
  useLayoutEffect(() => {
    if (text !== undefined) ref.current?.setAttribute('aria-valuetext', text);
  });
  return ref;
}

function Thumb({ index, label, text }: { index: number; label?: string; text: string | undefined }) {
  const inputRef = useValueText(text);
  return (
    <SliderThumb
      index={index}
      inputRef={inputRef}
      {...(label ? { 'aria-label': label } : {})}
      className={`top-1/2 size-6 rounded-full border-2 border-ui-shadow-hard bg-ui-ink data-[dragging]:bg-ui-accent ${focusRing}`}
    />
  );
}

/** Slider tunggal atau rentang. Nonaktif hanya meredupkan trek/pegangan: teks label dan nilai tetap terbaca (kontras ≥ 4,5:1). ←/→/↑/↓ ±step, PageUp/PageDown ±10%, Home/End ke ujung. Nilai terlihat dan dibacakan. */
export function Slider<T extends number | number[]>({ label, thumbLabels, valueText, ...rest }: SliderProps<T>) {
  return (
    <RACSlider {...rest} className="group flex w-full flex-col gap-2">
      <div className="flex items-center justify-between text-label">
        <Label className="font-semibold text-ui-ink">{label}</Label>
        <SliderOutput className="text-ui-ink-2 tabular-nums">
          {valueText ? ({ state }) => valueText(state.values[0] ?? 0) : undefined}
        </SliderOutput>
      </div>
      <SliderTrack className="relative flex h-6 w-full items-center group-data-[disabled]:opacity-50">
        {({ state }) => (
          <>
            <div className="absolute h-2 w-full rounded-full border-2 border-ui-line-strong bg-ui-surface" />
            <div
              className="absolute h-2 rounded-full bg-ui-accent"
              style={{
                left: `${state.values.length > 1 ? state.getThumbPercent(0) * 100 : 0}%`,
                width: `${(state.getThumbPercent(state.values.length - 1) - (state.values.length > 1 ? state.getThumbPercent(0) : 0)) * 100}%`,
              }}
            />
            {state.values.map((_, i) => (
              <Thumb key={i} index={i} {...(thumbLabels?.[i] ? { label: thumbLabels[i] } : {})} text={valueText ? valueText(state.values[i] ?? 0) : undefined} />
            ))}
          </>
        )}
      </SliderTrack>
    </RACSlider>
  );
}
