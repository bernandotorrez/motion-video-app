import { useEffect, useState } from 'react';
import type { ChannelInput, CostEstimateDataType } from '@gerak/ipc-contract';
import { invoke } from './api';

export type CostEstimateState =
  | { status: 'loading'; estimate?: CostEstimateDataType }
  | { status: 'ready'; estimate: CostEstimateDataType }
  | { status: 'error'; estimate?: CostEstimateDataType };

const DEBOUNCE_MS = 400;

type Settled = { key: string; estimate?: CostEstimateDataType; failed: boolean };

/**
 * Perkiraan biaya & waktu untuk brief/opsi saat ini. Dihitung di main (renderer tidak punya tabel harga);
 * diketik cepat tidak membanjiri IPC (debounce) dan jawaban yang terlambat tidak menimpa yang lebih baru.
 * Status "memuat" diturunkan dari kunci masukan (bukan setState di dalam efek); hasil lama tetap ditampilkan
 * selama menghitung ulang agar angka tidak berkedip hilang.
 */
export function useCostEstimate(input: ChannelInput<'ai:estimateCost'>): CostEstimateState {
  const [settled, setSettled] = useState<Settled | undefined>();
  const key = JSON.stringify(input);

  useEffect(() => {
    let alive = true;
    const timer = setTimeout(() => {
      invoke('ai:estimateCost', JSON.parse(key) as ChannelInput<'ai:estimateCost'>).then(
        (estimate) => alive && setSettled({ key, estimate, failed: false }),
        () => alive && setSettled((prev) => ({ key, ...(prev?.estimate ? { estimate: prev.estimate } : {}), failed: true })),
      );
    }, DEBOUNCE_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [key]);

  if (!settled) return { status: 'loading' };
  const stale = settled.estimate ? { estimate: settled.estimate } : {};
  if (settled.key !== key) return { status: 'loading', ...stale };
  if (settled.failed) return { status: 'error', ...stale };
  return settled.estimate ? { status: 'ready', estimate: settled.estimate } : { status: 'loading' };
}
