// @vitest-environment jsdom
import '../../testSetup';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import { describe, expect, it, vi } from 'vitest';
import { useStore } from 'zustand';
import { buildTimeline } from '@gerak/engine';
import { createEmptyProject, type ProjectDocumentData, type SceneElementData } from '@gerak/scene-spec';
import { axe } from '../../../../../../../../packages/ui/src/test-utils';
import { createI18n } from '../../../i18n';
import { PlayerController } from '../../../studio/player';
import { emitEvent, installBridge } from '../../onboarding/testBridge';
import { createProjectStore, type ProjectStore } from '../projectStore';
import { locate } from '../canvas/elementOps';
import { ChatPanel, type ChatSelection } from './ChatPanel';

const i18n = await createI18n('id');

function makeDoc(): ProjectDocumentData {
  const d = createEmptyProject({ title: 'T', aspect: '16:9', themeId: 'flat-2d', id: 'p1', seed: 1 });
  d.storyboard = [{ id: 'sb1', order: 0, title: 'K', narration: 'n', onScreenText: 't', visualIntent: 'v', targetDurationSec: 5, status: 'ready' }];
  d.scenes = [
    {
      id: 's1', storyboardId: 'sb1', name: 'Pembuka', recipe: 'object-spotlight', durationInFrames: 150, durationLocked: false, background: { kind: 'solid', color: '$bg' }, ambient: [],
      elements: [{ id: 'judul', name: 'Judul', type: 'text', from: 0, transform: { x: 0, y: 0 }, text: 'Halo', style: { font: '$display', size: 110, weight: 800, color: '$ink', align: 'center' } } as SceneElementData],
    },
  ];
  return d;
}

const sizeOf = (d: ProjectDocumentData) => (locate(d, 's1', 'judul')!.element as unknown as { style: { size: number } }).style.size;
const SIZE_PATCH = [{ op: 'replace', path: '/scenes/@s1/elements/@judul/style/size', value: 140 }];

let jobCounter = 0;

function setup(initial?: ChatSelection) {
  const store: ProjectStore = createProjectStore({ save: () => Promise.resolve() });
  store.load(makeDoc());
  const idx = buildTimeline(store.store.getState().doc!);
  const controller = new PlayerController({ fps: 30, starts: idx.starts, total: idx.total });
  const requests: Record<string, unknown>[] = [];
  const generateCalls: unknown[] = [];
  const cancelled: string[] = [];
  const bridge = installBridge({
    'ai:chatEdit': (input) => {
      requests.push(input as Record<string, unknown>);
      return { jobId: `chat${(jobCounter += 1)}` };
    },
    'ai:generateScenes': (input) => {
      generateCalls.push(input);
      return { jobId: `gen${(jobCounter += 1)}` };
    },
    'ai:cancel': (input) => void cancelled.push((input as { jobId: string }).jobId),
    'project:open': () => structuredClone(store.store.getState().doc),
    'project:save': () => ({ savedAt: 'x' }),
  });
  const revealed: unknown[] = [];
  function Host() {
    const doc = useStore(store.store, (s) => s.doc!);
    const [selection] = useState<ChatSelection | undefined>(initial);
    return (
      <I18nextProvider i18n={i18n}>
        <ChatPanel doc={doc} projectId="p1" controller={controller} selection={selection} session={store} onReveal={(t) => void revealed.push(t)} />
      </I18nextProvider>
    );
  }
  const utils = render(<Host />);
  const doc = () => store.store.getState().doc!;
  const history = () => store.store.getState().past.length;
  const lastJob = () => `chat${jobCounter}`;
  const done = (jobId: string, result: unknown) => act(() => emitEvent('job:done', { jobId, result }));
  const send = async (user: ReturnType<typeof userEvent.setup>, text: string) => {
    await user.type(screen.getByRole('textbox', { name: 'Pesan untuk AI' }), text);
    await user.click(screen.getByRole('button', { name: 'Kirim' }));
    await waitFor(() => expect(requests.length).toBeGreaterThan(0));
  };
  return { store, doc, history, requests, generateCalls, cancelled, revealed, lastJob, done, send, bridge, ...utils };
}

const editResult = (over: Record<string, unknown> = {}) => ({ kind: 'edit', reply: 'Judulnya sudah saya perbesar.', scope: 'element', patch: SIZE_PATCH, repaired: false, ...over });
const SELECTED: ChatSelection = { sceneId: 's1', elementId: 'judul' };

describe('ChatPanel — alur edit', () => {
  it('AC: "perbesar judul" → balasan mengalir, patch diterapkan sebagai SATU langkah undo yang hanya mengubah style.size', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    const before = structuredClone(t.doc());
    await t.send(user, 'perbesar judul');
    expect(t.requests[0]).toMatchObject({ projectId: 'p1', message: 'perbesar judul', focus: { sceneId: 's1', elementId: 'judul' }, uiLanguage: 'id', history: [] });
    // Teks yang mengalir tampil di luar live region.
    act(() => emitEvent('job:delta', { jobId: t.lastJob(), kind: 'reply', payload: { text: 'Judulnya sudah' } }));
    expect(await screen.findByText('Judulnya sudah')).toBeInTheDocument();
    expect(within(screen.getByRole('log')).queryByText('Judulnya sudah')).not.toBeInTheDocument();
    t.done(t.lastJob(), editResult());
    await within(screen.getByRole('log')).findByText('Judulnya sudah saya perbesar.');
    expect(sizeOf(t.doc())).toBe(140);
    expect(t.history()).toBe(1);
    expect(t.store.store.getState().past[0]!.label).toBe('Chat: perbesar judul');
    // Hanya style.size yang berbeda.
    const after = structuredClone(t.doc());
    (locate(after, 's1', 'judul')!.element as unknown as { style: { size: number } }).style.size = 110;
    after.meta.updatedAt = before.meta.updatedAt;
    expect(after).toEqual(before);
    expect(screen.getByText('Diterapkan: 1 perubahan pada Judul')).toBeInTheDocument();
  });

  it('AC: Batalkan mengembalikan nilai (langkah undo baru), chip menandai Dibatalkan dan tombolnya nonaktif', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    t.done(t.lastJob(), editResult());
    await screen.findByText('Diterapkan: 1 perubahan pada Judul');
    await user.click(screen.getByRole('button', { name: 'Batalkan' }));
    expect(sizeOf(t.doc())).toBe(110);
    expect(t.history()).toBe(2);
    expect(screen.getByText('Dibatalkan')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeDisabled();
  });

  it('Lihat memanggil onReveal dengan adegan dan elemen yang diubah', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    t.done(t.lastJob(), editResult());
    await user.click(await screen.findByRole('button', { name: 'Lihat' }));
    expect(t.revealed).toEqual([{ sceneId: 's1', elementId: 'judul' }]);
  });

  it('balasan tanpa patch (pertanyaan) tidak mengubah dokumen dan tanpa chip', async () => {
    const user = userEvent.setup();
    const t = setup();
    await t.send(user, 'apakah judulnya besar?');
    t.done(t.lastJob(), editResult({ patch: [], reply: 'Sudah cukup besar.' }));
    await screen.findByText('Sudah cukup besar.');
    expect(t.history()).toBe(0);
    expect(screen.queryByRole('button', { name: 'Batalkan' })).not.toBeInTheDocument();
  });

  it('riwayat percakapan ikut terkirim pada pesan berikutnya', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    t.done(t.lastJob(), editResult({ patch: [], reply: 'Sudah.' }));
    await screen.findByText('Sudah.');
    await user.type(screen.getByRole('textbox', { name: 'Pesan untuk AI' }), 'lagi');
    await user.click(screen.getByRole('button', { name: 'Kirim' }));
    await waitFor(() => expect(t.requests).toHaveLength(2));
    expect(t.requests[1]!['history']).toEqual([{ role: 'user', text: 'perbesar judul' }, { role: 'assistant', text: 'Sudah.' }]);
  });
});

describe('ChatPanel — kegagalan dan kendali', () => {
  it('job gagal → pesan galat (role=alert) dengan kunci i18n; dokumen utuh', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    act(() => emitEvent('job:error', { jobId: t.lastJob(), error: { code: 'RATE_LIMITED', userMessage: 'error.ai.rateLimited', retryable: true } }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(sizeOf(t.doc())).toBe(110);
  });

  it('patch tak bisa diterapkan lagi (elemen dihapus saat AI bekerja) → galat jelas, dokumen tak berubah', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    act(() => void t.store.apply('Hapus elemen', (d) => void (d.scenes[0]!.elements = [])));
    t.done(t.lastJob(), editResult());
    expect(await screen.findByText(/tidak bisa diterapkan ke adegan sekarang/)).toBeInTheDocument();
    expect(t.doc().scenes[0]!.elements).toEqual([]);
  });

  it('Hentikan membatalkan job yang berjalan; kotak pesan terkunci selama bekerja', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'perbesar judul');
    expect(await screen.findByRole('button', { name: 'Hentikan' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Pesan untuk AI' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Hentikan' }));
    expect(t.cancelled).toEqual([t.lastJob()]);
    act(() => emitEvent('job:error', { jobId: t.lastJob(), error: { code: 'CANCELLED', userMessage: 'error.ai.cancelled', retryable: false } }));
    expect(await screen.findByText('Dihentikan.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Hentikan' })).not.toBeInTheDocument();
  });

  it('Ctrl+Enter mengirim; pesan kosong tidak bisa dikirim', async () => {
    const user = userEvent.setup();
    const t = setup();
    expect(screen.getByRole('button', { name: 'Kirim' })).toBeDisabled();
    await user.type(screen.getByRole('textbox', { name: 'Pesan untuk AI' }), 'ganti warna{Control>}{Enter}{/Control}');
    await waitFor(() => expect(t.requests).toHaveLength(1));
  });
});

describe('ChatPanel — needsRegenerate', () => {
  const regen = () => editResult({ patch: [], reply: 'Ini perlu desain ulang.', needsRegenerate: { sceneIds: ['s1'], reason: 'Perubahan tema total' } });

  it('meminta konfirmasi; "Jangan" tidak membuat ulang apa pun', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'ubah total jadi 3D');
    t.done(t.lastJob(), regen());
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Perubahan tema total')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Jangan' }));
    expect(t.generateCalls).toEqual([]);
    expect(await screen.findByText('Tidak jadi dibuat ulang.')).toBeInTheDocument();
  });

  it('konfirmasi → adegan dibuat ulang lewat ai:generateScenes (storyboard terkait), dokumen dimuat ulang, penyuntingan dikunci selama itu', async () => {
    const user = userEvent.setup();
    const t = setup(SELECTED);
    await t.send(user, 'ubah total jadi 3D');
    t.done(t.lastJob(), regen());
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Buat ulang' }));
    await waitFor(() => expect(t.generateCalls).toEqual([{ projectId: 'p1', storyboardIds: ['sb1'], quality: 'balanced' }]));
    expect(await screen.findByText('Membuat ulang adegan…')).toBeInTheDocument();
    expect(t.store.apply('coba edit', (d) => void (d.meta.title = 'X'))).toBe(false); // terkunci
    t.done(`gen${jobCounter}`, { kind: 'generate' });
    expect(await screen.findByText('Adegan sudah dibuat ulang.')).toBeInTheDocument();
    expect(t.store.apply('edit lagi', (d) => void (d.meta.title = 'Y'))).toBe(true); // terbuka
  });
});

describe('ChatPanel — konteks dan saran', () => {
  it('header konteks menyebut adegan dan elemen terpilih', () => {
    setup(SELECTED);
    expect(screen.getByText('Mengedit: Adegan 1 · Judul')).toBeInTheDocument();
  });
  it('saran tanpa seleksi vs dengan elemen terpilih (docs/05 §7.3); mengkliknya langsung mengirim kalimatnya', async () => {
    const user = userEvent.setup();
    const { unmount } = setup();
    expect(within(screen.getByRole('group', { name: 'Saran cepat' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Percepat tempo', 'Ganti warna latar', 'Tambah subtitle']);
    unmount();
    const t = setup(SELECTED);
    expect(within(screen.getByRole('group', { name: 'Saran cepat' })).getAllByRole('button').map((b) => b.textContent)).toEqual(['Perbesar', 'Animasi lebih memantul', 'Ganti ikon']);
    await user.click(screen.getByRole('button', { name: 'Perbesar' }));
    await waitFor(() => expect(t.requests).toHaveLength(1));
    expect(t.requests[0]).toMatchObject({ message: 'Perbesar elemen yang dipilih' });
  });
  it('lolos axe (struktur/ARIA)', async () => {
    const { container } = setup(SELECTED);
    expect(await axe(container)).toHaveNoViolations();
  });
});

vi.setConfig({ testTimeout: 15_000 });

describe('ChatPanel — isi otomatis dari inspector', () => {
  it('event gerak:chat-prefill mengisi kotak pesan', async () => {
    setup();
    act(() => void window.dispatchEvent(new CustomEvent('gerak:chat-prefill', { detail: 'Perbaiki kode animasi "Gelombang"' })));
    expect((screen.getByRole('textbox', { name: 'Pesan untuk AI' }) as HTMLTextAreaElement).value).toBe('Perbaiki kode animasi "Gelombang"');
  });
});

