// @vitest-environment jsdom
import '../testSetup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it } from 'vitest';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../i18n';
import { emitEvent, installBridge } from '../onboarding/testBridge';
import { announcedStep, RenderQueuePanel } from './RenderQueuePanel';
import { renderQueue } from './renderQueue';

const i18n = await createI18n('id');
let n = 0;
const newJob = () => `q${(n += 1)}`;

function setup(entry: Partial<Parameters<typeof renderQueue.add>[0]> = {}) {
  const calls: { channel: string; input: unknown }[] = [];
  installBridge({
    'render:cancel': (i) => void calls.push({ channel: 'cancel', input: i }),
    'render:openFile': (i) => void calls.push({ channel: 'open', input: i }),
    'render:start': (i) => {
      calls.push({ channel: 'start', input: i });
      return { jobId: `retry${n}` };
    },
  });
  const jobId = newJob();
  act(() => renderQueue.add({ jobId, projectId: 'p1', title: 'Kerajaan Sriwijaya', preset: 'standard', ...entry }));
  render(
    <I18nextProvider i18n={i18n}>
      <RenderQueuePanel />
    </I18nextProvider>,
  );
  return { jobId, calls };
}
const progress = (jobId: string, pct: number, eta?: number) =>
  act(() => {
    emitEvent('job:progress', { jobId, stage: 'render', pct });
    emitEvent('job:delta', { jobId, kind: 'render', payload: { framesDone: pct, framesTotal: 100, chunksDone: 0, chunksTotal: 2, ...(eta !== undefined ? { etaSeconds: eta } : {}) } });
  });
const live = () => within(screen.getByRole('status')).getByText(/./);

beforeEach(() => renderQueue.clear());

describe('announcedStep', () => {
  it('kelipatan 10, maksimum 100', () => {
    expect([0, 9, 10, 19, 42, 99, 100, 130].map(announcedStep)).toEqual([0, 0, 10, 10, 40, 90, 100, 100]);
  });
});

describe('RenderQueuePanel', () => {
  it('tanpa ekspor tidak merender apa pun', () => {
    render(
      <I18nextProvider i18n={i18n}>
        <RenderQueuePanel />
      </I18nextProvider>,
    );
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('berjalan: progress bar berlabel teks "42% sisa ±…", Batalkan memanggil render:cancel', async () => {
    const user = userEvent.setup();
    const { jobId, calls } = setup();
    progress(jobId, 42, 60);
    const bar = await screen.findByRole('progressbar', { name: 'Merender' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuetext', '42% sisa ±60 dtk');
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    expect(calls).toEqual([{ channel: 'cancel', input: { jobId } }]);
  });

  it('sisa waktu > 90 dtk dinyatakan dalam menit', async () => {
    const { jobId } = setup();
    progress(jobId, 10, 240);
    expect(await screen.findByRole('progressbar')).toHaveAttribute('aria-valuetext', '10% sisa ±4 menit');
  });

  it('AC: live region mengumumkan kemajuan per 10% (bukan tiap frame) dan saat selesai', async () => {
    const { jobId } = setup();
    progress(jobId, 3);
    expect(live()).toHaveTextContent('Mengekspor Kerajaan Sriwijaya: 0 persen');
    progress(jobId, 14);
    expect(live()).toHaveTextContent('10 persen');
    const text = live().textContent;
    progress(jobId, 17);
    progress(jobId, 19);
    expect(live().textContent).toBe(text); // tak berubah di dalam rentang 10%
    progress(jobId, 21);
    expect(live()).toHaveTextContent('20 persen');
    act(() => emitEvent('job:done', { jobId, result: { kind: 'render', path: '/p/video.mp4', frames: 100, elapsedMs: 1, resumed: 0 } }));
    await waitFor(() => expect(live()).toHaveTextContent('Video siap: Kerajaan Sriwijaya'));
  });

  it('selesai: nama berkas, Putar dan Tampilkan di folder memanggil render:openFile dengan path hasil; Singkirkan menghapus entri', async () => {
    const user = userEvent.setup();
    const { jobId, calls } = setup();
    act(() => emitEvent('job:done', { jobId, result: { kind: 'render', path: '/Users/aku/video-uji.mp4', frames: 100, elapsedMs: 5, resumed: 0 } }));
    expect(await screen.findByText('Video siap')).toBeInTheDocument();
    expect(screen.getByText('video-uji.mp4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Putar' }));
    await user.click(screen.getByRole('button', { name: 'Tampilkan di folder' }));
    expect(calls).toEqual([
      { channel: 'open', input: { path: '/Users/aku/video-uji.mp4', action: 'open' } },
      { channel: 'open', input: { path: '/Users/aku/video-uji.mp4', action: 'reveal' } },
    ]);
    await user.click(screen.getByRole('button', { name: 'Singkirkan' }));
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
  });

  it('AC (T-093): gagal → pesan (role=alert) dan Coba lagi melanjutkan (resume + lokasi yang sama); entri diganti job baru', async () => {
    const user = userEvent.setup();
    const { jobId, calls } = setup({ outputToken: 'tok9' });
    act(() => emitEvent('job:error', { jobId, error: { code: 'RENDER_FAILED', userMessage: 'error.render.failed', retryable: true } }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ekspor gagal');
    await user.click(screen.getByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => expect(calls).toEqual([{ channel: 'start', input: { projectId: 'p1', preset: 'standard', resume: true, outputToken: 'tok9' } }]));
    await waitFor(() => expect(renderQueue.getSnapshot().map((e) => e.jobId)).toEqual([`retry${n}`]));
    expect(await screen.findByRole('progressbar')).toBeInTheDocument();
  });

  it('Coba lagi mempertahankan pilihan "tanpa elemen kode"', async () => {
    const user = userEvent.setup();
    const { jobId, calls } = setup({ stripCode: true });
    act(() => emitEvent('job:error', { jobId, error: { code: 'RENDER_FAILED', userMessage: 'error.render.failed', retryable: true } }));
    await user.click(await screen.findByRole('button', { name: 'Coba lagi' }));
    await waitFor(() => expect(calls).toEqual([{ channel: 'start', input: { projectId: 'p1', preset: 'standard', resume: true, stripCode: true } }]));
  });

  it('dibatalkan pengguna: pesan netral (bukan galat) dan tombol "Ekspor lagi"', async () => {
    const { jobId } = setup();
    act(() => emitEvent('job:error', { jobId, error: { code: 'CANCELLED', userMessage: 'error.render.cancelled', retryable: false } }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ekspor dibatalkan.');
    expect(screen.getByRole('button', { name: 'Ekspor lagi' })).toBeInTheDocument();
  });

  it('beberapa ekspor: entri terbaru di atas, masing-masing punya kendali sendiri', () => {
    setup({ title: 'Pertama' });
    act(() => renderQueue.add({ jobId: newJob(), projectId: 'p2', title: 'Kedua', preset: 'draft' }));
    const items = within(screen.getByRole('region', { name: 'Antrean ekspor' })).getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent('Kedua');
    expect(items[1]).toHaveTextContent('Pertama');
  });

  it('lolos axe (struktur/ARIA)', async () => {
    const { jobId } = setup();
    progress(jobId, 30, 20);
    await screen.findByRole('progressbar');
    expect(await axe(screen.getByRole('region', { name: 'Antrean ekspor' }))).toHaveNoViolations();
  });
});
