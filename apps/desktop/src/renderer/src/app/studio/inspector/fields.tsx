import { getEasing } from '@gerak/engine';
import { NumberField, TextField } from '@gerak/ui';
import type { ProjectDocumentData } from '@gerak/scene-spec';
import type { Draft } from 'immer';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Perubahan beruntun pada satu bidang (panah ↑/↓, tombol ±) dalam jeda ini menjadi satu langkah undo; berhenti sejenak
 * memulai langkah baru. Kunci gesture memisahkan bidang yang berbeda.
 */
const GESTURE_IDLE_MS = 600;

export type Recipe = (draft: Draft<ProjectDocumentData>) => void;

export function useGestureEdit(onEdit: (label: string, recipe: Recipe, gesture?: string) => void, onEndGesture: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (label: string, key: string, recipe: Recipe) => {
    onEdit(label, recipe, `inspector-${key}`);
    clearTimeout(timer.current);
    timer.current = setTimeout(onEndGesture, GESTURE_IDLE_MS);
  };
}

export interface NumFieldProps {
  label: string;
  value: number | undefined;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  disabled?: boolean;
  /** Nilai di kotak = `toDisplay(nilaiDokumen)`; nilai dokumen = `fromDisplay(kotak)`. Bawaan: identik. */
  toDisplay?: (v: number) => number;
  fromDisplay?: (v: number) => number;
  /** Dipanggil hanya dengan nilai yang valid (dalam satuan dokumen). */
  onCommit: (value: number) => void;
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Isian angka Inspector. Nilai di luar rentang atau bukan angka DITOLAK dengan pesan di bawah kolom (tidak dijepit
 * diam-diam, tidak mengubah dokumen); pesan hilang saat nilai valid diterima.
 */
export function NumField({ label, value, min, max, step = 1, suffix, disabled, toDisplay = (v) => v, fromDisplay = (v) => v, onCommit }: NumFieldProps) {
  const { t, i18n } = useTranslation();
  const fmt = (n: number) => new Intl.NumberFormat(i18n.language, { useGrouping: false, maximumFractionDigits: 3 }).format(n);
  const [error, setError] = useState<string | undefined>();
  const shown = value === undefined ? undefined : round(toDisplay(value));
  const lo = round(toDisplay(min));
  const hi = round(toDisplay(max));
  return (
    <NumberField
      label={label}
      {...(shown !== undefined ? { value: shown } : {})}
      step={step}
      isDisabled={disabled === true}
      {...(suffix ? { suffix } : {})}
      {...(error ? { errorMessage: error } : {})}
      onChange={(v) => {
        if (Number.isNaN(v)) {
          setError(t('studio.inspector.errors.number'));
          return;
        }
        if (v < lo || v > hi) {
          setError(t('studio.inspector.errors.range', { min: fmt(lo), max: fmt(hi) }));
          return;
        }
        setError(undefined);
        onCommit(fromDisplay(v));
      }}
    />
  );
}

export interface TextFieldCommitProps {
  label: string;
  value: string;
  maxLength: number;
  disabled?: boolean;
  onCommit: (value: string) => void;
}

/** Teks tunggal: disimpan saat Enter atau fokus keluar; kosong ditolak dengan pesan dan nilai lama dipulihkan. */
export function CommitTextField({ label, value, maxLength, disabled, onCommit }: TextFieldCommitProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();
  const commit = () => {
    if (draft === undefined) return;
    const next = draft.trim();
    setDraft(undefined);
    if (next.length === 0) {
      setError(t('studio.inspector.errors.empty'));
      return;
    }
    setError(undefined);
    if (next !== value) onCommit(next);
  };
  return (
    <TextField
      label={label}
      value={draft ?? value}
      maxLength={maxLength}
      isDisabled={disabled === true}
      {...(error ? { errorMessage: error } : {})}
      onChange={setDraft}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        }
      }}
    />
  );
}

/** Pratinjau kurva easing: sumbu x = waktu 0–1, y = kemajuan (boleh melampaui 0–1 untuk back/elastic). */
export function EasingCurve({ easing, label }: { easing: string; label: string }) {
  let points: [number, number][] = [];
  try {
    const fn = getEasing(easing as never);
    points = Array.from({ length: 41 }, (_, i) => [i / 40, fn(i / 40)] as [number, number]);
  } catch {
    points = [];
  }
  const ys = points.map((p) => p[1]);
  const lo = Math.min(0, ...ys);
  const hi = Math.max(1, ...ys);
  const x = (v: number) => 4 + v * 112;
  const y = (v: number) => 4 + (1 - (v - lo) / (hi - lo)) * 52;
  const d = points.map(([px, py], i) => `${i === 0 ? 'M' : 'L'}${x(px).toFixed(1)} ${y(py).toFixed(1)}`).join(' ');
  return (
    <svg role="img" aria-label={label} viewBox="0 0 120 60" className="h-16 w-full rounded-sm border-2 border-ui-line bg-ui-surface">
      <line x1={x(0)} x2={x(1)} y1={y(0)} y2={y(0)} className="stroke-ui-line" strokeDasharray="2 2" />
      <line x1={x(0)} x2={x(1)} y1={y(1)} y2={y(1)} className="stroke-ui-line" strokeDasharray="2 2" />
      {d ? <path d={d} fill="none" className="stroke-ui-accent" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  );
}
