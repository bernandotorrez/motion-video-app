// @vitest-environment jsdom
import '../testSetup';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it } from 'vitest';
import { createEmptyProject, type ProjectDocumentData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../i18n';
import { installBridge, ipcError } from '../onboarding/testBridge';
import { ExportDialog } from './ExportDialog';
import { renderQueue } from './renderQueue';

const i18n = await createI18n('id');

function makeDoc(over: { scenes?: number; warnings?: boolean } = {}): ProjectDocumentData {
  const d = createEmptyProject({ title: 'Kerajaan Sriwijaya', aspect: '9:16', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.scenes = Array.from({ length: over.scenes ?? 2 }, (_, i) => ({
    id: `s${i + 1}`, storyboardId: `sb${i + 1}`, name: `Adegan ${i + 1}`, recipe: 'object-spotlight' as const, durationInFrames: 150, durationLocked: false,
    background: { kind: 'solid' as const, color: '#000000' }, ambient: [], elements: [],
    ...(over.warnings && i === 1 ? { validation: { warnings: ['Teks terlalu panjang', 'Kontras rendah'] } } : {}),
  }));
  return d;
}

const estimateFor = (preset: string, extra: object = {}) => ({ preset, width: preset === 'draft' ? 720 : 1080, height: preset === 'draft' ? 1280 : 1920, fps: 30, frames: 300, durationSec: 10, approxMB: preset === 'high' ? 24.2 : 11.5, approxSeconds: 40, ...extra });

function setup(over: { doc?: ProjectDocumentData; handlers?: Record<string, (i: unknown) => unknown> } = {}) {
  const calls: Record<string, unknown[]> = {};
  const rec = (name: string, fn: (i: unknown) => unknown) => (i: unknown) => {
    (calls[name] ??= []).push(i);
    return fn(i);
  };
  installBridge({
    'render:estimate': rec('estimate', (i) => estimateFor((i as { preset?: string }).preset ?? 'standard')),
    'render:start': rec('start', () => ({ jobId: 'job-uji' })),
    'render:pickOutput': rec('pick', () => ({ token: 'tok1', fileName: 'Hasilku.mp4', folder: '/Users/aku/Video' })),
    ...(over.handlers ?? {}),
  });
  const closed: boolean[] = [];
  const doc = over.doc ?? makeDoc();
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <ExportDialog doc={doc} projectId="p1" isOpen onOpenChange={(o) => void closed.push(o)} />
    </I18nextProvider>,
  );
  return { calls, closed, ...utils };
}

beforeEach(() => renderQueue.clear());

describe('ExportDialog', () => {
  it('dialog bernama dengan tiga preset kualitas; ringkasan ukuran, durasi, MB, dan waktu perkiraan', async () => {
    setup();
    const dialog = await screen.findByRole('dialog', { name: 'Ekspor video' });
    expect(within(dialog).getAllByRole('radio').map((r) => (r as HTMLInputElement).value)).toEqual(['draft', 'standard', 'high']);
    expect(within(dialog).getByRole('radio', { name: /Standar/ })).toBeChecked();
    expect(await within(dialog).findByText('1080 × 1920 · 30 fps · 0:10 · ±11,5 MB · ±40 dtk')).toBeInTheDocument();
    expect(within(dialog).getByText(/Semua angka perkiraan/)).toBeInTheDocument();
  });

  it('mengganti preset memperbarui perkiraan (ukuran ⅔ untuk Draf)', async () => {
    const user = userEvent.setup();
    const t = setup();
    await screen.findByText(/1080 × 1920/);
    await user.click(screen.getByRole('radio', { name: /Draf/ }));
    expect(await screen.findByText(/720 × 1280/)).toBeInTheDocument();
    expect(t.calls['estimate']!.at(-1)).toEqual({ projectId: 'p1', preset: 'draft' });
  });

  it('peringatan adegan ditampilkan (teks, bukan hanya warna) tanpa memblokir ekspor', async () => {
    setup({ doc: makeDoc({ warnings: true }) });
    const group = await screen.findByRole('group', { name: 'Beberapa adegan punya peringatan' });
    expect(within(group).getByText('Adegan 2 (Adegan 2): 2 peringatan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mulai ekspor' })).toBeEnabled();
  });

  it('tanpa adegan: pesan jelas dan Mulai ekspor nonaktif; tak ada permintaan perkiraan', async () => {
    const t = setup({ doc: makeDoc({ scenes: 0 }) });
    expect(await screen.findByText('Proyek ini belum punya adegan untuk diekspor.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mulai ekspor' })).toBeDisabled();
    expect(t.calls['estimate']).toBeUndefined();
  });

  it('AC: Mulai ekspor → render:start (preset, tanpa lokasi = folder proyek), masuk antrean, dialog menutup', async () => {
    const user = userEvent.setup();
    const t = setup();
    await screen.findByText(/1080 × 1920/);
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    await waitFor(() => expect(t.calls['start']).toHaveLength(1));
    expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard' });
    expect(renderQueue.getSnapshot()).toEqual([{ jobId: 'job-uji', projectId: 'p1', title: 'Kerajaan Sriwijaya', preset: 'standard', outputToken: undefined }]);
    await waitFor(() => expect(t.closed).toContain(false));
  });

  it('pilih lokasi lewat dialog OS: nama berkas tampil dan token dikirim (bukan path)', async () => {
    const user = userEvent.setup();
    const t = setup();
    expect(screen.getByTestId('export-location')).toHaveTextContent('Folder "renders" di dalam proyek ini.');
    await user.click(screen.getByRole('button', { name: 'Pilih lokasi…' }));
    await waitFor(() => expect(screen.getByTestId('export-location')).toHaveTextContent('Hasilku.mp4 di /Users/aku/Video'));
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    await waitFor(() => expect(t.calls['start']).toHaveLength(1));
    expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard', outputToken: 'tok1' });
  });

  it('dialog simpan dibatalkan → lokasi tetap bawaan', async () => {
    const user = userEvent.setup();
    setup({ handlers: { 'render:pickOutput': () => null } });
    await user.click(screen.getByRole('button', { name: 'Pilih lokasi…' }));
    expect(screen.getByTestId('export-location')).toHaveTextContent('Folder "renders"');
  });

  it('AC (T-093): ekspor yang terhenti ditawarkan lanjut (default nyala) dan dikirim sebagai resume; bisa dimatikan', async () => {
    const user = userEvent.setup();
    const t = setup({ handlers: { 'render:estimate': () => estimateFor('standard', { resumable: { chunksDone: 3, chunksTotal: 6 } }) } });
    const toggle = await screen.findByRole('switch', { name: /Lanjutkan ekspor sebelumnya \(3 dari 6 potongan sudah selesai\)/ });
    expect(toggle).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    await waitFor(() => expect(t.calls['start']).toHaveLength(1));
    expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard', resume: true });
  });

  it('resume dimatikan → ekspor baru tanpa flag resume', async () => {
    const user = userEvent.setup();
    const t = setup({ handlers: { 'render:estimate': () => estimateFor('standard', { resumable: { chunksDone: 1, chunksTotal: 2 } }) } });
    await user.click(await screen.findByRole('switch', { name: /Lanjutkan ekspor sebelumnya/ }));
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    await waitFor(() => expect(t.calls['start']).toHaveLength(1));
    expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard' });
  });

  it('galat dari main (mis. ffmpeg hilang) ditampilkan sebagai pesan; dialog tetap terbuka dan antrean kosong', async () => {
    const user = userEvent.setup();
    const t = setup({ handlers: { 'render:start': () => { throw ipcError('FFMPEG_MISSING', 'error.render.ffmpegMissing'); } } });
    await screen.findByText(/1080 × 1920/);
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Komponen ffmpeg tidak ditemukan');
    expect(renderQueue.getSnapshot()).toEqual([]);
    expect(t.closed).not.toContain(false);
  });

  it('perkiraan gagal: pesan netral, ekspor tetap bisa', async () => {
    setup({ handlers: { 'render:estimate': () => { throw ipcError('UNKNOWN', 'error.unknown'); } } });
    expect(await screen.findByText('Perkiraan belum tersedia, tetapi ekspor tetap bisa dijalankan.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Mulai ekspor' })).toBeEnabled();
  });

  it('M6 Wave 2: memilih multi-rasio, percepatan GPU, ekspor SRT/VTT & sampul PNG bekerja bersih', async () => {
    const user = userEvent.setup();
    const t = setup({
      handlers: {
        'render:exportCaptions': () => ({ path: '/tmp/sub.srt', content: '1\n', count: 1 }),
        'thumbs:generateCovers': () => ({ landscapePath: '/tmp/cover-landscape.png', portraitPath: '/tmp/cover-portrait.png' }),
      },
    });
    await screen.findByText(/1080 × 1920/);

    await user.click(screen.getByRole('button', { name: 'Unduh SRT' }));
    expect(await screen.findByRole('status')).toHaveTextContent('/tmp/sub.srt');

    await user.click(screen.getByRole('button', { name: 'Buat Cover PNG' }));
    expect(await screen.findByRole('status')).toHaveTextContent('/tmp/cover-landscape.png');

    await user.click(screen.getByRole('checkbox', { name: '16:9' }));
    await user.click(screen.getByRole('switch', { name: /Percepat dengan GPU/ }));
    await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
    await waitFor(() => expect(t.calls['start']).toHaveLength(1));
    expect(t.calls['start']![0]).toEqual({
      projectId: 'p1',
      preset: 'standard',
      aspects: ['9:16', '16:9'],
      hardwareAccel: true,
    });
  });

  it('lolos axe (struktur/ARIA)', async () => {
    setup({ doc: makeDoc({ warnings: true }) });
    await screen.findByText(/1080 × 1920/);
    expect(await axe(screen.getByRole('dialog'))).toHaveNoViolations();
  });

  describe('elemen kode animasi (Pro)', () => {
    const withCode = () => {
      const d = makeDoc();
      d.scenes[0]!.elements.push({ id: 'kode', name: 'Kode', type: 'code', from: 0, mode: 'svg', source: 'return "";', a11yLabel: 'x', transform: { x: 0, y: 0, width: 10, height: 10 } } as never);
      return d;
    };

    it('proyek tanpa elemen kode: sakelar "tanpa elemen kode" tidak ada', async () => {
      setup();
      await screen.findByText(/1080 × 1920/);
      expect(screen.queryByRole('switch', { name: /tanpa elemen kode/i })).toBeNull();
    });

    it('proyek berisi elemen kode: sakelar tersedia; bila dinyalakan render:start membawa stripCode, dan antrean mengingatnya', async () => {
      const user = userEvent.setup();
      const t = setup({ doc: withCode() });
      await screen.findByText(/1080 × 1920/);
      await user.click(screen.getByRole('switch', { name: /tanpa elemen kode/i }));
      await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
      await waitFor(() => expect(t.calls['start']).toHaveLength(1));
      expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard', stripCode: true });
      expect(renderQueue.getSnapshot()[0]).toMatchObject({ stripCode: true });
    });

    it('tanpa menyalakan sakelar, stripCode tidak dikirim (main yang memutuskan Pro/persetujuan)', async () => {
      const user = userEvent.setup();
      const t = setup({ doc: withCode() });
      await screen.findByText(/1080 × 1920/);
      await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
      await waitFor(() => expect(t.calls['start']).toHaveLength(1));
      expect(t.calls['start']![0]).toEqual({ projectId: 'p1', preset: 'standard' });
    });

    it('ditolak Pro/persetujuan (PRO_REQUIRED): pesan tampil dan sakelar sudah ada untuk memilih jalan kedua', async () => {
      const user = userEvent.setup();
      setup({ doc: withCode(), handlers: { 'render:start': () => { throw ipcError('PRO_REQUIRED', 'error.render.codeScenePro'); } } });
      await screen.findByText(/1080 × 1920/);
      await user.click(screen.getByRole('button', { name: 'Mulai ekspor' }));
      expect(await screen.findByRole('alert')).toHaveTextContent('Tingkatkan ke Pro');
      expect(screen.getByRole('switch', { name: /tanpa elemen kode/i })).toBeInTheDocument();
    });
  });
});

